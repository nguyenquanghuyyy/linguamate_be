import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const GEMINI_LIVE_PROVIDER = 'GEMINI_LIVE_PROVIDER';

export interface ConversationHistoryTurn {
  role: 'USER' | 'ASSISTANT';
  transcript: string;
}

export interface OpenLiveSessionInput {
  sessionId: string;
  systemInstruction: string;
  history?: ConversationHistoryTurn[];
}

export interface SendLiveAudioTurnInput {
  sessionId: string;
  systemInstruction: string;
  pcm16kBuffer: Buffer;
  history?: ConversationHistoryTurn[];
}

export interface LiveVoiceTurnResult {
  userTranscript: string;
  assistantTranscript: string;
  assistantWavBuffer: Buffer;
  latencyMs: number;
}

export interface IGeminiLiveProvider {
  assertConfigured(): void;
  openSession(input: OpenLiveSessionInput): Promise<void>;
  sendAudioTurn(input: SendLiveAudioTurnInput): Promise<LiveVoiceTurnResult>;
  closeSession(sessionId: string): void;
}

/**
 * Đóng gói dữ liệu PCM 16-bit Mono (ví dụ 24000 Hz từ Gemini Live API) thành tệp WAV chuẩn 44-byte header
 * để trình duyệt phát trực tiếp qua thẻ <audio> mà không cần lưu tệp lâu dài trên ổ đĩa.
 */
export function wrapPcm16ToWav(pcmBuffer: Buffer, sampleRate = 24000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

export function extractSampleRateFromMime(
  mimeType: string | undefined,
  defaultRate = 24000,
): number {
  if (!mimeType) return defaultRate;
  const match = /rate=(\d+)/i.exec(mimeType);
  if (!match) return defaultRate;
  const parsed = Number(match[1]);
  return Number.isInteger(parsed) && parsed >= 8000 && parsed <= 96000
    ? parsed
    : defaultRate;
}

interface GeminiLiveBidiMessage {
  setupComplete?: Record<string, unknown>;
  serverContent?: {
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    modelTurn?: {
      parts?: Array<{
        text?: string;
        thought?: boolean;
        inlineData?: {
          mimeType?: string;
          data?: string;
        };
      }>;
    };
    turnComplete?: boolean;
  };
  error?: {
    code?: number;
    message?: string;
  };
}

interface ActiveTurnCollector {
  inTranscript: string;
  outTranscript: string;
  fallbackText: string;
  audioChunks: Buffer[];
  audioBytesTotal: number;
  sampleRate: number;
  startMs: number;
  timer: NodeJS.Timeout;
  resolve: (val: LiveVoiceTurnResult) => void;
  reject: (err: Error) => void;
}

interface LiveConnectionEntry {
  ws: WebSocket;
  idleTimer: NodeJS.Timeout;
  activeTurn: ActiveTurnCollector | null;
}

const IDLE_SESSION_TTL_MS = 10 * 60 * 1000;
const MAX_ACTIVE_LIVE_SESSIONS = 100;
const MAX_OUTPUT_PCM_BYTES = 5 * 1024 * 1024;

@Injectable()
export class GeminiLiveWsProvider
  implements IGeminiLiveProvider, OnModuleDestroy
{
  private readonly logger = new Logger(GeminiLiveWsProvider.name);
  private readonly apiKey: string;
  private readonly liveModel: string;
  private readonly timeoutMs: number;
  private readonly sessions = new Map<string, LiveConnectionEntry>();
  private readonly pendingSetups = new Map<
    string,
    Promise<LiveConnectionEntry>
  >();

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('GEMINI_API_KEY', '').trim();
    const rawModel =
      configService
        .get<string>('GEMINI_LIVE_MODEL', 'models/gemini-3.8-live')
        .trim() || 'models/gemini-3.8-live';
    this.liveModel = rawModel.startsWith('models/')
      ? rawModel
      : `models/${rawModel}`;
    this.timeoutMs = configService.get<number>('GEMINI_LIVE_TIMEOUT_MS', 20000);
  }

  onModuleDestroy(): void {
    for (const sessionId of this.sessions.keys()) {
      this.closeSession(sessionId);
    }
  }

  assertConfigured(): void {
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        'Dịch vụ hội thoại giọng nói Gemini Live API chưa được cấu hình khóa API trên máy chủ.',
      );
    }
  }

  private buildWsUrl(): string {
    return `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(this.apiKey)}`;
  }

  private refreshIdleTimer(sessionId: string, entry: LiveConnectionEntry): void {
    clearTimeout(entry.idleTimer);
    entry.idleTimer = setTimeout(() => {
      this.closeSession(sessionId);
    }, IDLE_SESSION_TTL_MS);
    entry.idleTimer.unref?.();
  }

  closeSession(sessionId: string): void {
    const entry = this.sessions.get(sessionId);
    if (!entry) return;
    this.sessions.delete(sessionId);
    clearTimeout(entry.idleTimer);
    if (entry.activeTurn) {
      clearTimeout(entry.activeTurn.timer);
      entry.activeTurn.reject(
        new BadGatewayException('Phiên hội thoại giọng nói đã kết thúc.'),
      );
      entry.activeTurn = null;
    }
    try {
      if (
        entry.ws.readyState === WebSocket.OPEN ||
        entry.ws.readyState === WebSocket.CONNECTING
      ) {
        entry.ws.close();
      }
    } catch {
      // ignore close errors
    }
  }

  async openSession(input: OpenLiveSessionInput): Promise<void> {
    this.assertConfigured();
    await this.ensureOpenEntry(input);
  }

  private async ensureOpenEntry(
    input: OpenLiveSessionInput,
  ): Promise<LiveConnectionEntry> {
    const existing = this.sessions.get(input.sessionId);
    if (existing && existing.ws.readyState === WebSocket.OPEN) {
      this.refreshIdleTimer(input.sessionId, existing);
      return existing;
    }
    if (existing) {
      this.closeSession(input.sessionId);
    }

    // Chống race condition mở trùng 2 WebSocket khi 2 request cùng khởi tạo 1 sessionId
    const inflight = this.pendingSetups.get(input.sessionId);
    if (inflight) {
      return inflight;
    }

    const setupPromise = this.createAndSetupSocket(input).finally(() => {
      this.pendingSetups.delete(input.sessionId);
    });
    this.pendingSetups.set(input.sessionId, setupPromise);
    return setupPromise;
  }

  private evictOldestIdleSessionIfNeeded(): void {
    if (this.sessions.size < MAX_ACTIVE_LIVE_SESSIONS) {
      return;
    }
    for (const [sid, entry] of this.sessions.entries()) {
      if (!entry.activeTurn) {
        this.closeSession(sid);
        return;
      }
    }
    throw new ServiceUnavailableException(
      'Máy chủ hội thoại giọng nói đang đạt giới hạn kết nối đồng thời. Vui lòng thử lại sau ít phút.',
    );
  }

  private createAndSetupSocket(
    input: OpenLiveSessionInput,
  ): Promise<LiveConnectionEntry> {
    this.evictOldestIdleSessionIfNeeded();

    return new Promise<LiveConnectionEntry>((resolve, reject) => {
      const ws = new WebSocket(this.buildWsUrl());
      let setupDone = false;

      const setupTimer = setTimeout(() => {
        if (!setupDone) {
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(
            new GatewayTimeoutException(
              'Kết nối Gemini Live API quá thời gian phản hồi khi khởi tạo phiên.',
            ),
          );
        }
      }, this.timeoutMs);
      setupTimer.unref?.();

      const idleTimer = setTimeout(() => {
        this.closeSession(input.sessionId);
      }, IDLE_SESSION_TTL_MS);
      idleTimer.unref?.();

      const entry: LiveConnectionEntry = {
        ws,
        idleTimer,
        activeTurn: null,
      };

      ws.addEventListener('open', () => {
        ws.send(
          JSON.stringify({
            setup: {
              model: this.liveModel,
              generationConfig: {
                responseModalities: ['AUDIO'],
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction: {
                parts: [{ text: input.systemInstruction }],
              },
            },
          }),
        );
      });

      ws.addEventListener('message', async (ev: MessageEvent) => {
        try {
          let rawText: string;
          if (typeof ev.data === 'string') {
            rawText = ev.data;
          } else if (ev.data instanceof Blob) {
            rawText = await ev.data.text();
          } else if (ev.data instanceof ArrayBuffer) {
            rawText = Buffer.from(ev.data).toString('utf8');
          } else {
            rawText = String(ev.data);
          }

          const msg = JSON.parse(rawText) as GeminiLiveBidiMessage;

          if (msg.error) {
            const errMsg =
              msg.error.message || 'Gemini Live API trả về lỗi phiên.';
            this.logger.warn(`Gemini Live error: ${errMsg}`);
            if (!setupDone) {
              clearTimeout(setupTimer);
              reject(new BadGatewayException(errMsg));
              return;
            }
            if (entry.activeTurn) {
              const turn = entry.activeTurn;
              entry.activeTurn = null;
              clearTimeout(turn.timer);
              turn.reject(new BadGatewayException(errMsg));
            }
            return;
          }

          if (msg.setupComplete !== undefined && !setupDone) {
            setupDone = true;
            clearTimeout(setupTimer);
            this.sessions.set(input.sessionId, entry);

            // Nếu kết nối lại giữa chừng, nạp lại lịch sử hội thoại trước đó vào phiên Live
            if (input.history && input.history.length > 0) {
              ws.send(
                JSON.stringify({
                  clientContent: {
                    turns: input.history.map((h) => ({
                      role: h.role === 'USER' ? 'user' : 'model',
                      parts: [{ text: h.transcript }],
                    })),
                    turnComplete: false,
                  },
                }),
              );
            }

            resolve(entry);
            return;
          }

          if (msg.serverContent && entry.activeTurn) {
            const turn = entry.activeTurn;
            const sc = msg.serverContent;

            if (sc.inputTranscription?.text) {
              turn.inTranscript += sc.inputTranscription.text;
            }
            if (sc.outputTranscription?.text) {
              turn.outTranscript += sc.outputTranscription.text;
            }
            if (sc.modelTurn?.parts) {
              for (const part of sc.modelTurn.parts) {
                if (part.text && !part.thought) {
                  turn.fallbackText += part.text;
                }
                if (part.inlineData?.data) {
                  turn.sampleRate = extractSampleRateFromMime(
                    part.inlineData.mimeType,
                    turn.sampleRate,
                  );
                  const chunk = Buffer.from(part.inlineData.data, 'base64');
                  if (turn.audioBytesTotal + chunk.length <= MAX_OUTPUT_PCM_BYTES) {
                    turn.audioChunks.push(chunk);
                    turn.audioBytesTotal += chunk.length;
                  }
                }
              }
            }

            if (sc.turnComplete) {
              entry.activeTurn = null;
              clearTimeout(turn.timer);

              const pcmCombined = Buffer.concat(turn.audioChunks);
              const wavBuffer = wrapPcm16ToWav(pcmCombined, turn.sampleRate);
              const assistantTranscript = (
                turn.outTranscript.trim() || turn.fallbackText.trim()
              ).trim();

              turn.resolve({
                userTranscript: turn.inTranscript.trim(),
                assistantTranscript:
                  assistantTranscript || '(Phản hồi bằng giọng nói từ AI)',
                assistantWavBuffer: wavBuffer,
                latencyMs: Date.now() - turn.startMs,
              });
            }
          }
        } catch (parseErr) {
          this.logger.error(
            `Failed to parse Gemini Live frame: ${String(parseErr)}`,
          );
        }
      });

      ws.addEventListener('close', (ev: CloseEvent) => {
        clearTimeout(setupTimer);
        clearTimeout(entry.idleTimer);
        this.sessions.delete(input.sessionId);

        if (!setupDone) {
          reject(
            new BadGatewayException(
              `Không thể thiết lập phiên Gemini Live API (mã đóng ${ev.code}).`,
            ),
          );
          return;
        }

        if (entry.activeTurn) {
          const turn = entry.activeTurn;
          entry.activeTurn = null;
          clearTimeout(turn.timer);
          turn.reject(
            new BadGatewayException(
              'Kết nối giọng nói Gemini Live API bị ngắt giữa lượt nói. Vui lòng bấm nói lại.',
            ),
          );
        }
      });

      ws.addEventListener('error', () => {
        if (!setupDone) {
          clearTimeout(setupTimer);
          reject(
            new BadGatewayException(
              'Không thể kết nối tới máy chủ Gemini Live API.',
            ),
          );
        }
      });
    });
  }

  async sendAudioTurn(
    input: SendLiveAudioTurnInput,
  ): Promise<LiveVoiceTurnResult> {
    this.assertConfigured();

    const entry = await this.ensureOpenEntry({
      sessionId: input.sessionId,
      systemInstruction: input.systemInstruction,
      history: input.history,
    });

    if (entry.activeTurn) {
      throw new BadGatewayException(
        'Hệ thống đang xử lý lượt nói trước đó, vui lòng chờ phản hồi xong.',
      );
    }

    this.refreshIdleTimer(input.sessionId, entry);

    return new Promise<LiveVoiceTurnResult>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (entry && entry.activeTurn) {
          entry.activeTurn = null;
        }
        this.closeSession(input.sessionId);
        reject(
          new GatewayTimeoutException(
            'Gemini Live API phản hồi quá thời gian cho phép. Vui lòng thử nói lại.',
          ),
        );
      }, this.timeoutMs);
      timer.unref?.();

      entry.activeTurn = {
        inTranscript: '',
        outTranscript: '',
        fallbackText: '',
        audioChunks: [],
        audioBytesTotal: 0,
        sampleRate: 24000,
        startMs: Date.now(),
        timer,
        resolve,
        reject,
      };

      entry.ws.send(
        JSON.stringify({
          realtimeInput: {
            audio: {
              mimeType: 'audio/pcm;rate=16000',
              data: input.pcm16kBuffer.toString('base64'),
            },
          },
        }),
      );
      entry.ws.send(
        JSON.stringify({
          realtimeInput: {
            audioStreamEnd: true,
          },
        }),
      );
    });
  }
}

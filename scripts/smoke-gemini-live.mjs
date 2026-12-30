/**
 * Mã chạy thử độc lập dịch vụ Google Gemini Live API (BidiGenerateContent WebSocket).
 *
 * Yêu cầu: Node.js >= 22 (hỗ trợ WebSocket native).
 * Cách chạy (không cần bật NestJS):
 *   1. Điền GEMINI_API_KEY (và tùy chọn GEMINI_LIVE_MODEL) vào apps/api/.env.
 *   2. Chạy: node scripts/smoke-gemini-live.mjs
 *
 * Lưu ý bảo mật: Script tuyệt đối KHÔNG hardcode và KHÔNG in khóa API hay URL chứa key ra màn hình.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, '..');

function loadEnvIfNeeded() {
  const envPath = path.join(apiRoot, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const idx = trimmed.indexOf('=');
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim().replace(/^"|"$/g, '');
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvIfNeeded();

const apiKey = (process.env.GEMINI_API_KEY || '').trim();
const rawModel = (
  process.env.GEMINI_LIVE_MODEL || 'models/gemini-3.8-live'
).trim();
const liveModel = rawModel.startsWith('models/')
  ? rawModel
  : `models/${rawModel}`;
const audioPath = process.argv[2] || path.join(__dirname, 'sample-en-us.wav');

if (!apiKey) {
  console.error(
    '[ERROR] Thiếu biến môi trường GEMINI_API_KEY. Vui lòng cấu hình trong apps/api/.env rồi chạy lại.',
  );
  process.exit(1);
}

if (!fs.existsSync(audioPath)) {
  console.error(`[ERROR] Không tìm thấy tệp âm thanh mẫu: ${audioPath}`);
  process.exit(1);
}

function extractWavPcm16(wav) {
  if (
    wav.length >= 44 &&
    wav.subarray(0, 4).toString('ascii') === 'RIFF' &&
    wav.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    let offset = 12;
    while (offset + 8 <= wav.length) {
      const id = wav.subarray(offset, offset + 4).toString('ascii');
      const size = wav.readUInt32LE(offset + 4);
      const dataStart = offset + 8;
      if (id === 'data') {
        const end = Math.min(wav.length, dataStart + size);
        return wav.subarray(dataStart, end);
      }
      offset = dataStart + size + (size % 2);
    }
  }
  return wav.subarray(44);
}

const wavBuffer = fs.readFileSync(audioPath);
// Trích xuất chính xác chunk 'data' PCM 16-bit 16 kHz Mono (bỏ qua header & chunk LIST/INFO nếu có)
const pcm16kBuffer = extractWavPcm16(wavBuffer);
const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(apiKey)}`;

console.log(`=== Google Gemini Live API (WebSocket) Smoke Test ===`);
console.log(`Model         : ${liveModel}`);
console.log(`Input PCM16k  : ${path.basename(audioPath)} (${pcm16kBuffer.length} bytes)`);

const startedAt = Date.now();
const ws = new WebSocket(wsUrl);

let inTranscript = '';
let outTranscript = '';
let audioBytes = 0;
let audioMime = 'audio/pcm;rate=24000';

const timeout = setTimeout(() => {
  console.error('[FAIL] Quá thời gian chờ phản hồi từ Gemini Live API (20s).');
  ws.close();
  process.exit(1);
}, 20000);

ws.addEventListener('open', () => {
  ws.send(
    JSON.stringify({
      setup: {
        model: liveModel,
        generationConfig: {
          responseModalities: ['AUDIO'],
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [
            {
              text: 'You are a friendly en-US English conversation partner. Reply naturally in 1-2 short sentences.',
            },
          ],
        },
      },
    }),
  );
});

ws.addEventListener('message', async (ev) => {
  const raw =
    typeof ev.data === 'string'
      ? ev.data
      : ev.data instanceof Blob
        ? await ev.data.text()
        : Buffer.from(ev.data).toString('utf8');
  const msg = JSON.parse(raw);

  if (msg.error) {
    clearTimeout(timeout);
    console.error(`[FAIL] Gemini Live lỗi: ${msg.error.message || 'unknown'}`);
    ws.close();
    process.exit(1);
  }

  if (msg.setupComplete !== undefined) {
    ws.send(
      JSON.stringify({
        realtimeInput: {
          audio: {
            mimeType: 'audio/pcm;rate=16000',
            data: pcm16kBuffer.toString('base64'),
          },
        },
      }),
    );
    ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
    return;
  }

  const sc = msg.serverContent;
  if (!sc) return;

  if (sc.inputTranscription?.text) inTranscript += sc.inputTranscription.text;
  if (sc.outputTranscription?.text) outTranscript += sc.outputTranscription.text;
  for (const part of sc.modelTurn?.parts || []) {
    if (part.inlineData?.data) {
      if (part.inlineData.mimeType) audioMime = part.inlineData.mimeType;
      audioBytes += Buffer.from(part.inlineData.data, 'base64').length;
    }
  }

  if (sc.turnComplete) {
    clearTimeout(timeout);
    const latencyMs = Date.now() - startedAt;
    console.log(`[PASS] BidiGenerateContent thành công · Latency: ${latencyMs} ms`);
    console.log(
      JSON.stringify(
        {
          model: liveModel,
          latencyMs,
          inputTranscription: inTranscript.trim(),
          outputTranscription: outTranscript.trim(),
          outputAudioMime: audioMime,
          outputAudioBytes: audioBytes,
        },
        null,
        2,
      ),
    );
    ws.close();
    process.exit(0);
  }
});

ws.addEventListener('error', () => {
  clearTimeout(timeout);
  console.error('[FAIL] Không thể kết nối tới WebSocket Gemini Live API.');
  process.exit(1);
});

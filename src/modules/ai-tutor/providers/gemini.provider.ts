import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const GEMINI_PROVIDER = 'GEMINI_PROVIDER';

export interface GenerateTextInput {
  systemInstruction: string;
  userPrompt: string;
}

export interface GenerateTextResult {
  text: string;
  model: string;
  latencyMs: number;
}

export interface IGeminiProvider {
  assertConfigured(): void;
  generateText(input: GenerateTextInput): Promise<GenerateTextResult>;
}

interface GeminiCandidatePart {
  text?: string;
}

interface GeminiGenerateContentResponse {
  candidates?: Array<{
    content?: {
      parts?: GeminiCandidatePart[];
    };
    finishReason?: string;
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

@Injectable()
export class GeminiRestProvider implements IGeminiProvider {
  private readonly logger = new Logger(GeminiRestProvider.name);
  private readonly apiKey: string;
  private readonly model: string;
  private readonly customEndpoint: string;
  private readonly timeoutMs: number;

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('GEMINI_API_KEY', '').trim();
    this.model =
      configService.get<string>('GEMINI_MODEL', 'gemini-3.5-flash-lite').trim() ||
      'gemini-3.5-flash-lite';
    this.customEndpoint = configService
      .get<string>('GEMINI_ENDPOINT', '')
      .trim();
    this.timeoutMs = configService.get<number>('GEMINI_TIMEOUT_MS', 15000);
  }

  assertConfigured(): void {
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        'Phần giải thích AI tạm thời không khả dụng vì máy chủ chưa cấu hình khóa Google Gemini API.',
      );
    }
  }

  private buildEndpointUrl(): string {
    if (this.customEndpoint) {
      return this.customEndpoint;
    }
    return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
  }

  async generateText(input: GenerateTextInput): Promise<GenerateTextResult> {
    this.assertConfigured();

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const startMs = Date.now();

    let response: Response;
    try {
      response = await fetch(this.buildEndpointUrl(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Gửi API key qua header (không đưa lên URL) để tránh lộ key trong access log
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: input.systemInstruction }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: input.userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 1024,
          },
        }),
        signal: controller.signal,
      });
    } catch (error) {
      const errName =
        typeof error === 'object' && error !== null && 'name' in error
          ? String((error as { name?: unknown }).name)
          : '';
      const errMsg =
        typeof error === 'object' && error !== null && 'message' in error
          ? String((error as { message?: unknown }).message)
          : 'network error';

      if (errName === 'AbortError' || controller.signal.aborted) {
        this.logger.error(
          `Gemini API request timed out after ${this.timeoutMs}ms`,
        );
        throw new GatewayTimeoutException(
          'Phần giải thích AI tạm thời không khả dụng do Gemini phản hồi quá thời gian cho phép. Bạn có thể bấm Thử lại.',
        );
      }
      this.logger.error(`Gemini API network failure: ${errMsg}`);
      throw new BadGatewayException(
        'Phần giải thích AI tạm thời không khả dụng do không thể kết nối tới Gemini. Bạn có thể bấm Thử lại.',
      );
    } finally {
      clearTimeout(timer);
    }

    const latencyMs = Date.now() - startMs;

    if (!response.ok) {
      this.logger.warn(
        `Gemini API returned HTTP ${response.status} in ${latencyMs}ms`,
      );
      if (response.status === 429) {
        throw new HttpException(
          'Phần giải thích AI tạm thời không khả dụng do dịch vụ Gemini đã hết hạn mức (quota). Điểm phát âm Azure của bạn vẫn được giữ nguyên, vui lòng thử lại sau.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new BadGatewayException(
          'Phần giải thích AI tạm thời không khả dụng do lỗi xác thực khóa Google Gemini API.',
        );
      }
      throw new BadGatewayException(
        'Phần giải thích AI tạm thời không khả dụng do dịch vụ Gemini gặp sự cố. Bạn có thể bấm Thử lại.',
      );
    }

    let payload: GeminiGenerateContentResponse;
    try {
      payload = (await response.json()) as GeminiGenerateContentResponse;
    } catch {
      throw new BadGatewayException(
        'Phản hồi từ dịch vụ Gemini không đúng định dạng JSON.',
      );
    }

    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .map((part) => part.text ?? '')
      .join('')
      .trim();

    if (!text) {
      throw new BadGatewayException(
        'Dịch vụ Gemini không trả về nội dung giải thích hợp lệ. Bạn có thể bấm Thử lại.',
      );
    }

    return {
      text,
      model: this.model,
      latencyMs,
    };
  }
}

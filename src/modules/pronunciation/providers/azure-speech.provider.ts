import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const AZURE_SPEECH_PROVIDER = 'AZURE_SPEECH_PROVIDER';

export interface PhonemeAssessmentItem {
  phoneme: string;
  accuracyScore: number;
  isProblem: boolean;
}

export interface WordAssessmentItem {
  word: string;
  accuracyScore: number;
  errorType: string;
  isProblem: boolean;
  phonemes: PhonemeAssessmentItem[];
}

export interface AzurePronunciationResult {
  recognizedText: string;
  accuracyScore: number;
  fluencyScore: number;
  completenessScore: number;
  pronunciationScore: number;
  words: WordAssessmentItem[];
  azureLatencyMs: number;
}

export interface AssessPronunciationInput {
  wavBuffer: Buffer;
  referenceText: string;
  language?: 'en-US';
}

export interface IAzureSpeechProvider {
  assertConfigured(): void;
  assessPronunciation(
    input: AssessPronunciationInput,
  ): Promise<AzurePronunciationResult>;
}

interface AzureRawPhoneme {
  Phoneme?: string;
  AccuracyScore?: number;
  PronunciationAssessment?: {
    AccuracyScore?: number;
  };
}

interface AzureRawWord {
  Word?: string;
  AccuracyScore?: number;
  ErrorType?: string;
  PronunciationAssessment?: {
    AccuracyScore?: number;
    ErrorType?: string;
  };
  Phonemes?: AzureRawPhoneme[];
}

interface AzureRawNBest {
  Display?: string;
  Lexical?: string;
  AccuracyScore?: number;
  FluencyScore?: number;
  CompletenessScore?: number;
  PronScore?: number;
  PronunciationAssessment?: {
    AccuracyScore?: number;
    FluencyScore?: number;
    CompletenessScore?: number;
    PronScore?: number;
  };
  Words?: AzureRawWord[];
}

interface AzureRawResponse {
  RecognitionStatus?: string;
  DisplayText?: string;
  NBest?: AzureRawNBest[];
}

@Injectable()
export class AzureSpeechRestProvider implements IAzureSpeechProvider {
  private readonly logger = new Logger(AzureSpeechRestProvider.name);
  private readonly apiKey: string;
  private readonly region: string;
  private readonly customEndpoint: string;
  private readonly timeoutMs: number;
  private readonly problemThreshold: number;

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('AZURE_SPEECH_KEY', '').trim();
    this.region = configService.get<string>('AZURE_SPEECH_REGION', '').trim();
    this.customEndpoint = configService
      .get<string>('AZURE_SPEECH_ENDPOINT', '')
      .trim();
    this.timeoutMs = configService.get<number>('AZURE_SPEECH_TIMEOUT_MS', 8000);
    this.problemThreshold = configService.get<number>(
      'PRONUNCIATION_PROBLEM_THRESHOLD',
      90,
    );
  }

  assertConfigured(): void {
    if (!this.apiKey || (!this.region && !this.customEndpoint)) {
      throw new ServiceUnavailableException(
        'Dịch vụ đánh giá phát âm Azure AI Speech chưa được cấu hình khóa API trên máy chủ.',
      );
    }
  }

  private buildEndpointUrl(language: string): string {
    if (this.customEndpoint) {
      return this.customEndpoint;
    }
    return `https://${this.region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${encodeURIComponent(language)}&format=detailed`;
  }

  private extractFiniteScore(
    directValue: number | undefined,
    nestedValue: number | undefined,
    scoreName: string,
  ): number {
    const val = directValue ?? nestedValue;
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100) {
      throw new BadGatewayException(
        `Azure AI Speech không trả về chỉ số ${scoreName} hợp lệ.`,
      );
    }
    return Number(val.toFixed(1));
  }

  async assessPronunciation(
    input: AssessPronunciationInput,
  ): Promise<AzurePronunciationResult> {
    this.assertConfigured();

    const language = input.language ?? 'en-US';
    const assessmentParams = {
      ReferenceText: input.referenceText,
      GradingSystem: 'HundredMark',
      Granularity: 'Phoneme',
      Dimension: 'Comprehensive',
      EnableMiscue: true,
      EnableProsodyAssessment: true,
      PhonemeAlphabet: 'IPA',
    };

    const pronHeaderBase64 = Buffer.from(
      JSON.stringify(assessmentParams),
      'utf8',
    ).toString('base64');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const startMs = Date.now();

    let response: Response;
    try {
      response = await fetch(this.buildEndpointUrl(language), {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': this.apiKey,
          'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
          Accept: 'application/json',
          'Pronunciation-Assessment': pronHeaderBase64,
        },
        body: new Uint8Array(input.wavBuffer),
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
          `Azure AI Speech request timed out after ${this.timeoutMs}ms`,
        );
        throw new GatewayTimeoutException(
          'Dịch vụ chấm phát âm Azure không phản hồi kịp thời. Vui lòng thử lại.',
        );
      }
      this.logger.error(`Azure AI Speech network failure: ${errMsg}`);
      throw new BadGatewayException(
        'Không thể kết nối tới dịch vụ Azure AI Speech. Vui lòng thử lại sau.',
      );
    } finally {
      clearTimeout(timer);
    }

    const azureLatencyMs = Date.now() - startMs;

    if (!response.ok) {
      this.logger.warn(
        `Azure AI Speech returned HTTP ${response.status} in ${azureLatencyMs}ms`,
      );
      if (response.status === 400) {
        throw new BadRequestException(
          'Azure AI Speech từ chối bản ghi âm do âm thanh không hợp lệ. Vui lòng ghi âm lại.',
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new BadGatewayException(
          'Xác thực với dịch vụ Azure AI Speech thất bại. Vui lòng kiểm tra cấu hình khóa API.',
        );
      }
      if (response.status === 429) {
        throw new HttpException(
          'Dịch vụ chấm phát âm Azure tạm thời quá tải hạn mức. Vui lòng thử lại sau ít phút.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new BadGatewayException(
        'Dịch vụ chấm phát âm Azure tạm thời gặp sự cố. Vui lòng thử lại sau.',
      );
    }

    let payload: AzureRawResponse;
    try {
      payload = (await response.json()) as AzureRawResponse;
    } catch {
      throw new BadGatewayException(
        'Phản hồi từ Azure AI Speech không đúng định dạng JSON.',
      );
    }

    const best = payload.NBest?.[0];
    if (payload.RecognitionStatus !== 'Success' || !best) {
      throw new BadRequestException(
        'Không nhận diện được giọng đọc rõ ràng trong bản ghi âm. Vui lòng đọc to, rõ câu mẫu ở nơi yên tĩnh và thử lại.',
      );
    }

    // Tuyệt đối KHÔNG tự tạo điểm nếu Azure không trả chỉ số hợp lệ
    const accuracyScore = this.extractFiniteScore(
      best.AccuracyScore,
      best.PronunciationAssessment?.AccuracyScore,
      'AccuracyScore',
    );
    const fluencyScore = this.extractFiniteScore(
      best.FluencyScore,
      best.PronunciationAssessment?.FluencyScore,
      'FluencyScore',
    );
    const completenessScore = this.extractFiniteScore(
      best.CompletenessScore,
      best.PronunciationAssessment?.CompletenessScore,
      'CompletenessScore',
    );
    const pronunciationScore = this.extractFiniteScore(
      best.PronScore,
      best.PronunciationAssessment?.PronScore,
      'PronScore',
    );

    const words: WordAssessmentItem[] = (best.Words ?? []).map((rawWord) => {
      const wordAccRaw =
        rawWord.AccuracyScore ??
        rawWord.PronunciationAssessment?.AccuracyScore ??
        0;
      const wordAcc = Number(Number(wordAccRaw).toFixed(1));
      const errorType =
        rawWord.ErrorType ??
        rawWord.PronunciationAssessment?.ErrorType ??
        'None';

      const phonemes: PhonemeAssessmentItem[] = (rawWord.Phonemes ?? []).map(
        (p) => {
          const pAccRaw =
            p.AccuracyScore ?? p.PronunciationAssessment?.AccuracyScore ?? 0;
          const pAcc = Number(Number(pAccRaw).toFixed(1));
          return {
            phoneme: String(p.Phoneme ?? ''),
            accuracyScore: pAcc,
            isProblem: pAcc < this.problemThreshold,
          };
        },
      );

      const hasWeakPhoneme = phonemes.some((p) => p.isProblem);

      return {
        word: String(rawWord.Word ?? ''),
        accuracyScore: wordAcc,
        errorType,
        isProblem:
          errorType !== 'None' ||
          wordAcc < this.problemThreshold ||
          hasWeakPhoneme,
        phonemes,
      };
    });

    return {
      recognizedText: String(
        best.Display ?? payload.DisplayText ?? best.Lexical ?? '',
      ).trim(),
      accuracyScore,
      fluencyScore,
      completenessScore,
      pronunciationScore,
      words,
      azureLatencyMs,
    };
  }
}

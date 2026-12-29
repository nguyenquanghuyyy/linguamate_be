import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AzureSpeechRestProvider } from './azure-speech.provider';

describe('AzureSpeechRestProvider', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  function createProvider(overrides: Record<string, unknown> = {}) {
    const map: Record<string, unknown> = {
      AZURE_SPEECH_KEY: 'test-azure-key',
      AZURE_SPEECH_REGION: 'southeastasia',
      AZURE_SPEECH_ENDPOINT: '',
      AZURE_SPEECH_TIMEOUT_MS: 200,
      ...overrides,
    };
    const configService = {
      get: jest.fn((key: string, def: unknown) => map[key] ?? def),
    } as unknown as ConfigService;

    return new AzureSpeechRestProvider(configService);
  }

  it('throws ServiceUnavailableException when AZURE_SPEECH_KEY is empty (never invents scores)', async () => {
    const provider = createProvider({ AZURE_SPEECH_KEY: '' });
    await expect(
      provider.assessPronunciation({
        wavBuffer: Buffer.from('RIFF'),
        referenceText: 'Hello world.',
      }),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends valid Pronunciation-Assessment header and parses word & phoneme scores', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        RecognitionStatus: 'Success',
        NBest: [
          {
            Display: 'Nice to meet you this morning.',
            AccuracyScore: 88,
            FluencyScore: 91,
            CompletenessScore: 100,
            PronScore: 90.4,
            Words: [
              {
                Word: 'Nice',
                AccuracyScore: 95,
                ErrorType: 'None',
                Phonemes: [{ Phoneme: 'n', AccuracyScore: 96 }],
              },
              {
                Word: 'this',
                AccuracyScore: 62,
                ErrorType: 'Mispronunciation',
                Phonemes: [{ Phoneme: 'ð', AccuracyScore: 45 }],
              },
            ],
          },
        ],
      }),
    } as unknown as Response);

    const provider = createProvider();
    const result = await provider.assessPronunciation({
      wavBuffer: Buffer.alloc(100),
      referenceText: 'Nice to meet you this morning.',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toContain(
      'https://southeastasia.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1',
    );
    const headers = calledInit.headers as Record<string, string>;
    expect(headers['Ocp-Apim-Subscription-Key']).toBe('test-azure-key');
    expect(headers['Content-Type']).toBe(
      'audio/wav; codecs=audio/pcm; samplerate=16000',
    );

    const decodedAssessment = JSON.parse(
      Buffer.from(headers['Pronunciation-Assessment'], 'base64').toString(
        'utf8',
      ),
    );
    expect(decodedAssessment.ReferenceText).toBe(
      'Nice to meet you this morning.',
    );
    expect(decodedAssessment.Granularity).toBe('Phoneme');
    expect(decodedAssessment.EnableProsodyAssessment).toBe(true);
    expect(decodedAssessment.PhonemeAlphabet).toBe('IPA');

    expect(result.pronunciationScore).toBe(90.4);
    expect(result.accuracyScore).toBe(88);
    expect(result.words).toHaveLength(2);
    expect(result.words[0].isProblem).toBe(false);
    expect(result.words[1].isProblem).toBe(true);
    expect(result.words[1].phonemes[0].isProblem).toBe(true);
  });

  it('strict mode (threshold 90): flags a word as problem even when word score >= 90 if any phoneme is below 90', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        RecognitionStatus: 'Success',
        NBest: [
          {
            Display: 'to',
            AccuracyScore: 91,
            FluencyScore: 90,
            CompletenessScore: 100,
            PronScore: 91,
            Words: [
              {
                Word: 'to',
                AccuracyScore: 91,
                ErrorType: 'None',
                Phonemes: [
                  { Phoneme: 't', AccuracyScore: 40 },
                  { Phoneme: 'ə', AccuracyScore: 76 },
                ],
              },
            ],
          },
        ],
      }),
    } as unknown as Response);

    const provider = createProvider({ PRONUNCIATION_PROBLEM_THRESHOLD: 90 });
    const result = await provider.assessPronunciation({
      wavBuffer: Buffer.alloc(100),
      referenceText: 'to',
    });

    expect(result.words[0].accuracyScore).toBe(91);
    expect(result.words[0].isProblem).toBe(true);
    expect(result.words[0].phonemes[0].isProblem).toBe(true);
    expect(result.words[0].phonemes[1].isProblem).toBe(true);
  });

  it('ERR-05: throws GatewayTimeoutException when Azure does not respond within timeout', async () => {
    fetchSpy.mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('The operation was aborted.');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        }),
    );

    const provider = createProvider({ AZURE_SPEECH_TIMEOUT_MS: 100 });
    await expect(
      provider.assessPronunciation({
        wavBuffer: Buffer.alloc(100),
        referenceText: 'Test timeout.',
      }),
    ).rejects.toThrow(GatewayTimeoutException);
  });

  it('ERR-06: throws BadRequestException when Azure returns NoMatch or HTTP 400', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ RecognitionStatus: 'NoMatch' }),
    } as unknown as Response);

    const provider = createProvider();
    await expect(
      provider.assessPronunciation({
        wavBuffer: Buffer.alloc(100),
        referenceText: 'Silent audio.',
      }),
    ).rejects.toThrow(BadRequestException);

    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 400,
      json: async () => ({}),
    } as unknown as Response);

    await expect(
      provider.assessPronunciation({
        wavBuffer: Buffer.alloc(100),
        referenceText: 'Invalid audio.',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws BadGatewayException if Azure omits numeric scores (never fabricates fallback scores)', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        RecognitionStatus: 'Success',
        NBest: [{ Display: 'Hello' }],
      }),
    } as unknown as Response);

    const provider = createProvider();
    await expect(
      provider.assessPronunciation({
        wavBuffer: Buffer.alloc(100),
        referenceText: 'Hello',
      }),
    ).rejects.toThrow(BadGatewayException);
  });
});

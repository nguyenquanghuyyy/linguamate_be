import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GeminiRestProvider } from './gemini.provider';

describe('GeminiRestProvider', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  function createProvider(overrides: Record<string, unknown> = {}) {
    const map: Record<string, unknown> = {
      GEMINI_API_KEY: 'test-gemini-key',
      GEMINI_MODEL: 'gemini-2.5-flash',
      GEMINI_ENDPOINT: '',
      GEMINI_TIMEOUT_MS: 200,
      ...overrides,
    };
    const configService = {
      get: jest.fn((key: string, def: unknown) => map[key] ?? def),
    } as unknown as ConfigService;

    return new GeminiRestProvider(configService);
  }

  it('throws ServiceUnavailableException when GEMINI_API_KEY is missing', async () => {
    const provider = createProvider({ GEMINI_API_KEY: '' });
    await expect(
      provider.generateText({
        systemInstruction: 'sys',
        userPrompt: 'hello',
      }),
    ).rejects.toThrow(ServiceUnavailableException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends API key via x-goog-api-key header (not URL) and returns Vietnamese explanation', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: 'Có thể bạn đang bỏ nhẹ âm cuối /s/ ở từ "nice". Hãy thử kéo nhẹ luồng hơi ở cuối từ.',
                },
              ],
            },
          },
        ],
      }),
    } as unknown as Response);

    const provider = createProvider();
    const res = await provider.generateText({
      systemInstruction: 'sys instruction',
      userPrompt: 'prompt body',
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('gemini-2.5-flash:generateContent');
    expect(url).not.toContain('test-gemini-key');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('test-gemini-key');
    expect(res.text).toContain('Có thể bạn đang');
  });

  it('ERR-08: throws GatewayTimeoutException when Gemini does not respond in time', async () => {
    fetchSpy.mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        }),
    );

    const provider = createProvider({ GEMINI_TIMEOUT_MS: 100 });
    await expect(
      provider.generateText({
        systemInstruction: 'sys',
        userPrompt: 'prompt',
      }),
    ).rejects.toThrow(GatewayTimeoutException);
  });

  it('ERR-09: throws 429 HttpException when Gemini quota is exhausted', async () => {
    fetchSpy.mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: { status: 'RESOURCE_EXHAUSTED' } }),
    } as unknown as Response);

    const provider = createProvider();
    await expect(
      provider.generateText({
        systemInstruction: 'sys',
        userPrompt: 'prompt',
      }),
    ).rejects.toThrow(HttpException);
  });

  it('throws BadGatewayException when Gemini returns empty text', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [] } }] }),
    } as unknown as Response);

    const provider = createProvider();
    await expect(
      provider.generateText({
        systemInstruction: 'sys',
        userPrompt: 'prompt',
      }),
    ).rejects.toThrow(BadGatewayException);
  });
});

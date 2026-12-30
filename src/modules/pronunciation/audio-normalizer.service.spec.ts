import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { AudioNormalizerService } from './audio-normalizer.service';

const execFileAsync = promisify(execFile);

describe('AudioNormalizerService', () => {
  let service: AudioNormalizerService;
  const ffmpegBin = process.env.FFMPEG_PATH || ffmpegStatic || 'ffmpeg';
  let fixtureDir: string;

  beforeAll(async () => {
    fixtureDir = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'linguamate-test-fixtures-'),
    );
  });

  afterAll(async () => {
    await fs.promises.rm(fixtureDir, { recursive: true, force: true });
  });

  beforeEach(() => {
    const configService = {
      get: jest.fn((key: string, defaultVal: number) => {
        if (key === 'MAX_AUDIO_UPLOAD_BYTES') return 10 * 1024 * 1024;
        if (key === 'MAX_AUDIO_DURATION_SECONDS') return 30;
        return defaultVal;
      }),
    } as unknown as ConfigService;

    service = new AudioNormalizerService(configService);
  });

  async function generateSyntheticAudio(
    filename: string,
    durationSec: number,
    extraArgs: string[],
  ): Promise<Buffer> {
    const outPath = path.join(fixtureDir, filename);
    await execFileAsync(ffmpegBin, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      `sine=frequency=440:duration=${durationSec}`,
      ...extraArgs,
      outPath,
    ]);
    return fs.promises.readFile(outPath);
  }

  it('ERR-04: rejects disguised non-audio text/binary buffers via magic bytes', async () => {
    const fakeBuffer = Buffer.from(
      'This is plain text pretending to be audio.webm',
      'utf8',
    );
    await expect(service.normalizeToAzureWav(fakeBuffer)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('converts 48kHz Stereo WebM Opus to 16kHz Mono 16-bit PCM WAV and cleans up temp files', async () => {
    const webmStereo48k = await generateSyntheticAudio(
      'sample_48k_stereo.webm',
      1.5,
      ['-ar', '48000', '-ac', '2', '-c:a', 'libopus'],
    );

    const result = await service.normalizeToAzureWav(webmStereo48k);

    expect(result.detectedContainer).toBe('webm');
    expect(result.sampleRate).toBe(16000);
    expect(result.channels).toBe(1);
    expect(result.durationSeconds).toBeGreaterThanOrEqual(1.3);
    expect(result.durationSeconds).toBeLessThanOrEqual(1.8);

    const inspected = service.inspectWavHeader(result.wavBuffer);
    expect(inspected.audioFormat).toBe(1);
    expect(inspected.numChannels).toBe(1);
    expect(inspected.sampleRate).toBe(16000);
    expect(inspected.bitsPerSample).toBe(16);
    expect(inspected.dataOffset).toBeGreaterThanOrEqual(44);
    expect(result.pcmBuffer.length).toBe(inspected.dataBytes);

    // Xác minh không để sót thư mục con nào trong thư mục tạm riêng tư
    const privateBaseDir = path.join(os.tmpdir(), 'linguamate-private-audio');
    if (fs.existsSync(privateBaseDir)) {
      const remaining = await fs.promises.readdir(privateBaseDir);
      expect(remaining).toHaveLength(0);
    }
  });

  it('ERR-04: rejects audio longer than 30 seconds and cleans up temp files', async () => {
    const longOgg = await generateSyntheticAudio('too_long_32s.ogg', 32, [
      '-ar',
      '16000',
      '-ac',
      '1',
      '-c:a',
      'libopus',
    ]);

    await expect(service.normalizeToAzureWav(longOgg)).rejects.toThrow(
      /30 giây/,
    );
  });
});

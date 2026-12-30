import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile } from 'child_process';
import { randomUUID } from 'crypto';
import ffmpegStatic from 'ffmpeg-static';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export interface NormalizedAudioResult {
  wavBuffer: Buffer;
  pcmBuffer: Buffer;
  durationSeconds: number;
  sampleRate: 16000;
  channels: 1;
  detectedContainer: string;
}

export interface WavHeaderMetadata {
  audioFormat: number;
  numChannels: number;
  sampleRate: number;
  bitsPerSample: number;
  dataOffset: number;
  dataBytes: number;
  durationSeconds: number;
}

const MIN_DURATION_SECONDS = 0.3;

@Injectable()
export class AudioNormalizerService {
  private readonly logger = new Logger(AudioNormalizerService.name);
  private readonly maxUploadBytes: number;
  private readonly maxDurationSeconds: number;
  private readonly ffmpegBinary: string;

  constructor(configService: ConfigService) {
    this.maxUploadBytes = configService.get<number>(
      'MAX_AUDIO_UPLOAD_BYTES',
      10 * 1024 * 1024,
    );
    this.maxDurationSeconds = configService.get<number>(
      'MAX_AUDIO_DURATION_SECONDS',
      30,
    );
    this.ffmpegBinary = process.env.FFMPEG_PATH || ffmpegStatic || 'ffmpeg';
  }

  /**
   * Kiểm tra magic bytes thực tế để chống tệp giả mạo định dạng audio (SYS-02).
   */
  detectAudioContainer(buffer: Buffer): string | null {
    if (buffer.length < 12) {
      return null;
    }

    // WAV: "RIFF" .... "WAVE"
    if (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WAVE'
    ) {
      return 'wav';
    }

    // OGG (Opus / Vorbis): "OggS"
    if (buffer.subarray(0, 4).toString('ascii') === 'OggS') {
      return 'ogg';
    }

    // WebM / Matroska EBML header: 1A 45 DF A3
    if (
      buffer[0] === 0x1a &&
      buffer[1] === 0x45 &&
      buffer[2] === 0xdf &&
      buffer[3] === 0xa3
    ) {
      return 'webm';
    }

    // MP4 / M4A ISO Base Media File Format: "ftyp" at bytes 4..8
    if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
      return 'mp4';
    }

    // FLAC: "fLaC"
    if (buffer.subarray(0, 4).toString('ascii') === 'fLaC') {
      return 'flac';
    }

    // MP3 ID3v2 ("ID3") or MPEG/ADTS frame sync (0xFF + top 3 bits of byte 1 = 111)
    if (
      buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
      (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
    ) {
      return 'mp3';
    }

    return null;
  }

  /**
   * Đọc trực tiếp RIFF/WAVE header để xác minh PCM 16-bit, 16 kHz, Mono và tính thời lượng thật.
   */
  inspectWavHeader(wavBuffer: Buffer): WavHeaderMetadata {
    if (
      wavBuffer.length < 44 ||
      wavBuffer.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      wavBuffer.subarray(8, 12).toString('ascii') !== 'WAVE'
    ) {
      throw new BadRequestException(
        'Dữ liệu âm thanh sau chuẩn hóa không đúng chuẩn WAV.',
      );
    }

    let offset = 12;
    let audioFormat = 0;
    let numChannels = 0;
    let sampleRate = 0;
    let bitsPerSample = 0;
    let fmtFound = false;
    let dataOffset = 0;
    let dataBytes = 0;
    let dataFound = false;

    while (offset + 8 <= wavBuffer.length) {
      const chunkId = wavBuffer.subarray(offset, offset + 4).toString('ascii');
      const chunkSize = wavBuffer.readUInt32LE(offset + 4);
      const chunkDataStart = offset + 8;

      if (chunkId === 'fmt ') {
        if (chunkSize < 16 || chunkDataStart + 16 > wavBuffer.length) {
          throw new BadRequestException('Chunk fmt trong tệp WAV không hợp lệ.');
        }
        audioFormat = wavBuffer.readUInt16LE(chunkDataStart);
        numChannels = wavBuffer.readUInt16LE(chunkDataStart + 2);
        sampleRate = wavBuffer.readUInt32LE(chunkDataStart + 4);
        bitsPerSample = wavBuffer.readUInt16LE(chunkDataStart + 14);
        fmtFound = true;
      } else if (chunkId === 'data') {
        const available = wavBuffer.length - chunkDataStart;
        dataOffset = chunkDataStart;
        dataBytes = Math.min(chunkSize, Math.max(0, available));
        dataFound = true;
        break;
      }

      // Chunks in RIFF are word-aligned (padded to even byte boundary)
      offset = chunkDataStart + chunkSize + (chunkSize % 2);
    }

    if (!fmtFound || !dataFound) {
      throw new BadRequestException('Tệp WAV thiếu thông tin định dạng hoặc dữ liệu âm thanh.');
    }

    const bytesPerSecond = sampleRate * numChannels * (bitsPerSample / 8);
    if (bytesPerSecond <= 0) {
      throw new BadRequestException('Thông số sample rate/channel của audio không hợp lệ.');
    }

    const durationSeconds = Number((dataBytes / bytesPerSecond).toFixed(2));

    return {
      audioFormat,
      numChannels,
      sampleRate,
      bitsPerSample,
      dataOffset,
      dataBytes,
      durationSeconds,
    };
  }

  /**
   * Cắt chính xác vùng PCM thô từ chunk 'data' của tệp WAV (bỏ qua các chunk phụ như LIST/INFO của FFmpeg).
   */
  extractPcmData(wavBuffer: Buffer): Buffer {
    const meta = this.inspectWavHeader(wavBuffer);
    return wavBuffer.subarray(meta.dataOffset, meta.dataOffset + meta.dataBytes);
  }

  /**
   * Kiểm tra, chuẩn hóa audio sang WAV PCM 16 kHz Mono (<= 30s) và xóa sạch file tạm ngay trong finally.
   */
  async normalizeToAzureWav(inputBuffer: Buffer): Promise<NormalizedAudioResult> {
    if (!inputBuffer || inputBuffer.length === 0) {
      throw new BadRequestException(
        'Không nhận được dữ liệu âm thanh. Vui lòng ghi âm lại.',
      );
    }

    if (inputBuffer.length > this.maxUploadBytes) {
      throw new BadRequestException(
        `Kích thước tệp âm thanh vượt quá giới hạn cho phép (${Math.round(this.maxUploadBytes / (1024 * 1024))} MB).`,
      );
    }

    const detectedContainer = this.detectAudioContainer(inputBuffer);
    if (!detectedContainer) {
      throw new BadRequestException(
        'Định dạng tệp âm thanh không hợp lệ hoặc bị hỏng. Vui lòng ghi âm lại trên trình duyệt.',
      );
    }

    // Tạo thư mục tạm riêng biệt ngoài vùng truy cập công khai (mode 0700)
    const privateBaseDir = path.join(os.tmpdir(), 'linguamate-private-audio');
    await fs.promises.mkdir(privateBaseDir, { recursive: true, mode: 0o700 });
    const jobDir = path.join(privateBaseDir, randomUUID());
    await fs.promises.mkdir(jobDir, { mode: 0o700 });

    const inputPath = path.join(jobDir, `input.${detectedContainer}`);
    const outputPath = path.join(jobDir, 'normalized_16k_mono.wav');

    try {
      await fs.promises.writeFile(inputPath, inputBuffer, { mode: 0o600 });

      // Giới hạn giải mã ở maxDuration + 5s để chống tràn đĩa nhưng vẫn phát hiện chính xác audio > 30s
      const decodeCapSeconds = String(this.maxDurationSeconds + 5);

      try {
        await execFileAsync(
          this.ffmpegBinary,
          [
            '-hide_banner',
            '-loglevel',
            'error',
            '-nostdin',
            '-y',
            '-i',
            inputPath,
            '-t',
            decodeCapSeconds,
            '-vn',
            '-acodec',
            'pcm_s16le',
            '-ar',
            '16000',
            '-ac',
            '1',
            outputPath,
          ],
          { timeout: 6000 },
        );
      } catch (err) {
        // Tuyệt đối không ghi nội dung audio vào log (PHẦN VI.5)
        this.logger.warn(
          `FFmpeg audio normalization rejected input (container=${detectedContainer}, size=${inputBuffer.length}B): ${err instanceof Error ? err.message.slice(0, 160) : 'FFmpeg error'}`,
        );
        throw new BadRequestException(
          'Không thể đọc hoặc chuẩn hóa bản ghi âm. Vui lòng ghi âm lại.',
        );
      }

      const wavBuffer = await fs.promises.readFile(outputPath);
      const meta = this.inspectWavHeader(wavBuffer);

      if (
        meta.audioFormat !== 1 ||
        meta.numChannels !== 1 ||
        meta.sampleRate !== 16000 ||
        meta.bitsPerSample !== 16
      ) {
        this.logger.error(
          `Unexpected normalized WAV params: fmt=${meta.audioFormat}, ch=${meta.numChannels}, sr=${meta.sampleRate}, bits=${meta.bitsPerSample}`,
        );
        throw new InternalServerErrorException(
          'Lỗi chuẩn hóa thông số âm thanh 16 kHz Mono.',
        );
      }

      if (meta.durationSeconds < MIN_DURATION_SECONDS) {
        throw new BadRequestException(
          'Bản ghi âm quá ngắn. Vui lòng đọc rõ câu mẫu và ghi âm lại.',
        );
      }

      if (meta.durationSeconds > this.maxDurationSeconds) {
        throw new BadRequestException(
          `Bản ghi âm dài quá ${this.maxDurationSeconds} giây. Vui lòng ghi âm trong tối đa ${this.maxDurationSeconds} giây.`,
        );
      }

      return {
        wavBuffer,
        pcmBuffer: wavBuffer.subarray(
          meta.dataOffset,
          meta.dataOffset + meta.dataBytes,
        ),
        durationSeconds: meta.durationSeconds,
        sampleRate: 16000,
        channels: 1,
        detectedContainer,
      };
    } finally {
      // Bắt buộc xóa toàn bộ thư mục tạm ngay sau khi xử lý xong hoặc khi xảy ra lỗi
      await fs.promises
        .rm(jobDir, { recursive: true, force: true })
        .catch((cleanupErr) => {
          this.logger.error(
            `Failed to remove temporary audio directory: ${cleanupErr instanceof Error ? cleanupErr.message : 'cleanup error'}`,
          );
        });
    }
  }
}

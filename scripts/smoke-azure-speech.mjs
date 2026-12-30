/**
 * Mã chạy thử độc lập dịch vụ Azure AI Speech Pronunciation Assessment (en-US).
 *
 * Cách chạy (không cần bật NestJS):
 *   1. Điền AZURE_SPEECH_KEY và AZURE_SPEECH_REGION vào file apps/api/.env (hoặc biến môi trường hệ thống).
 *   2. Chạy: node scripts/smoke-azure-speech.mjs
 *
 * Lưu ý bảo mật: Script tuyệt đối KHÔNG hardcode và KHÔNG in khóa API ra màn hình.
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

const apiKey = (process.env.AZURE_SPEECH_KEY || '').trim();
const region = (process.env.AZURE_SPEECH_REGION || 'southeastasia').trim();
const audioPath =
  process.argv[2] || path.join(__dirname, 'sample-en-us.wav');
const referenceText =
  process.argv[3] || 'Nice to meet you this morning.';

if (!apiKey) {
  console.error(
    '[ERROR] Thiếu biến môi trường AZURE_SPEECH_KEY. Vui lòng cấu hình trong apps/api/.env rồi chạy lại.',
  );
  process.exit(1);
}

if (!fs.existsSync(audioPath)) {
  console.error(`[ERROR] Không tìm thấy tệp âm thanh mẫu: ${audioPath}`);
  process.exit(1);
}

const wavBuffer = fs.readFileSync(audioPath);
const assessmentParams = {
  ReferenceText: referenceText,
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

const endpoint = `https://${region}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`;

console.log(`=== Azure AI Speech Pronunciation Assessment Smoke Test ===`);
console.log(`Region        : ${region}`);
console.log(`ReferenceText : "${referenceText}"`);
console.log(`Audio file    : ${path.basename(audioPath)} (${wavBuffer.length} bytes)`);

const startedAt = Date.now();
const res = await fetch(endpoint, {
  method: 'POST',
  headers: {
    'Ocp-Apim-Subscription-Key': apiKey,
    'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
    Accept: 'application/json',
    'Pronunciation-Assessment': pronHeaderBase64,
  },
  body: wavBuffer,
  signal: AbortSignal.timeout(15000),
});
const latencyMs = Date.now() - startedAt;

if (!res.ok) {
  console.error(`[FAIL] Azure trả về HTTP ${res.status} sau ${latencyMs} ms`);
  process.exit(1);
}

const data = await res.json();
const best = data.NBest?.[0];
if (data.RecognitionStatus !== 'Success' || !best) {
  console.error('[FAIL] Azure không nhận diện được giọng đọc hợp lệ.');
  process.exit(1);
}

const scores = {
  accuracyScore:
    best.AccuracyScore ?? best.PronunciationAssessment?.AccuracyScore,
  fluencyScore: best.FluencyScore ?? best.PronunciationAssessment?.FluencyScore,
  completenessScore:
    best.CompletenessScore ?? best.PronunciationAssessment?.CompletenessScore,
  pronunciationScore:
    best.PronScore ?? best.PronunciationAssessment?.PronScore,
};

const words = (best.Words || []).map((w) => ({
  word: w.Word,
  accuracy: w.AccuracyScore ?? w.PronunciationAssessment?.AccuracyScore,
  errorType: w.ErrorType ?? w.PronunciationAssessment?.ErrorType ?? 'None',
  phonemes: (w.Phonemes || []).map((p) => ({
    ipa: p.Phoneme,
    score: p.AccuracyScore ?? p.PronunciationAssessment?.AccuracyScore,
  })),
}));

console.log(`[PASS] HTTP ${res.status} · Latency: ${latencyMs} ms`);
console.log(
  JSON.stringify(
    {
      recognitionStatus: data.RecognitionStatus,
      recognizedText: best.Display ?? data.DisplayText,
      latencyMs,
      scores,
      words,
    },
    null,
    2,
  ),
);

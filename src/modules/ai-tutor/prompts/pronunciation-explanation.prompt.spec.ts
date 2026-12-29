import { EnglishLevel } from '@prisma/client';
import {
  buildPronunciationExplanationPrompt,
  PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION,
} from './pronunciation-explanation.prompt';

describe('PronunciationExplanationPrompt', () => {
  it('enforces hypothetical Vietnamese phrasing and forbids fabricating Azure scores', () => {
    expect(PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION).toContain(
      'Có thể bạn đang...',
    );
    expect(PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION).toContain(
      'Một khả năng là...',
    );
    expect(PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION).toContain(
      'Lỗi này thường xảy ra khi...',
    );
    expect(PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION).toContain(
      'KHÔNG tự tạo, chấm lại hay thay đổi điểm số của Azure',
    );
  });

  it('builds a structured prompt containing Azure scores and weak phonemes without PII', () => {
    const prompt = buildPronunciationExplanationPrompt({
      referenceText: 'Nice to meet you this morning.',
      phoneticIpa: '/naɪs tə miːt juː ðɪs ˈmɔːrnɪŋ/',
      vietnameseMeaning: 'Rất vui được gặp bạn sáng nay.',
      focusSounds: '/s/, /ð/',
      learnerLevel: EnglishLevel.BEGINNER,
      recognizedText: 'Nice to meet you dis morning.',
      accuracyScore: 82.5,
      fluencyScore: 88,
      completenessScore: 100,
      pronunciationScore: 85.4,
      words: [
        {
          word: 'this',
          accuracyScore: 58,
          errorType: 'Mispronunciation',
          isProblem: true,
          phonemes: [{ phoneme: 'ð', accuracyScore: 42, isProblem: true }],
        },
      ],
    });

    expect(prompt).toContain('Pronunciation Score (Tổng): 85.4/100');
    expect(prompt).toContain('"this": 58đ');
    expect(prompt).toContain('/ð/ (42đ)');
    expect(prompt).not.toContain('@');
  });
});

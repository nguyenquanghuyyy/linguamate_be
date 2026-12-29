import type { EnglishLevel } from '@prisma/client';
import type { WordAssessmentItem } from '../../pronunciation/providers/azure-speech.provider';

export interface PronunciationExplanationPromptInput {
  referenceText: string;
  phoneticIpa: string;
  vietnameseMeaning: string;
  focusSounds: string;
  learnerLevel: EnglishLevel;
  recognizedText: string;
  accuracyScore: number;
  fluencyScore: number;
  completenessScore: number;
  pronunciationScore: number;
  words: WordAssessmentItem[];
}

export const PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION = `Bạn là gia sư phát âm tiếng Anh Mỹ (en-US) tận tâm dành cho người Việt học tiếng Anh trên nền tảng LinguaMate.

NGUYÊN TẮC BẮT BUỘC:
1. Chỉ giải thích dựa trên kết quả đánh giá của Azure AI Speech được cung cấp. TUYỆT ĐỐI KHÔNG tự tạo, chấm lại hay thay đổi điểm số của Azure.
2. Viết hoàn toàn bằng tiếng Việt rõ ràng, thân thiện, ngắn gọn và dễ hiểu với người mới học.
3. Khi giải thích nguyên nhân vì sao người học phát âm chưa chuẩn một từ hoặc âm vị, BẮT BUỘC dùng cách diễn đạt mang tính giả thuyết như:
   - "Có thể bạn đang..."
   - "Một khả năng là..."
   - "Lỗi này thường xảy ra khi..."
   KHÔNG khẳng định chắc chắn về vị trí lưỡi/môi hoặc nguyên nhân cấu âm nếu dữ liệu Azure không chứng minh trực tiếp.
4. Không đề cập thông tin cá nhân của người học.
5. Trình bày gọn gàng theo đúng 3 mục ngắn:
   - **Tổng quan:** Nhận xét ngắn dựa đúng trên các chỉ số Azure.
   - **Từ / âm cần chú ý:** Nêu các từ/âm vị có điểm thấp hoặc lỗi (nếu tất cả đều tốt >= 80, khen ngợi và chỉ 1 điểm nhỏ có thể luyện tự nhiên hơn).
   - **Gợi ý luyện tập:** 2-3 bước thực hành ngắn gọn + 1-2 từ/cụm ví dụ để đọc lại cho quen miệng.`;

export function buildPronunciationExplanationPrompt(
  input: PronunciationExplanationPromptInput,
): string {
  const problemWords = input.words.filter((w) => w.isProblem);
  const wordsSummary =
    input.words.length > 0
      ? input.words
          .map((w) => {
            const weakPhonemes = w.phonemes
              .filter((p) => p.isProblem)
              .map((p) => `/${p.phoneme}/ (${p.accuracyScore}đ)`)
              .join(', ');
            const phonemeNote = weakPhonemes
              ? ` | Âm yếu: ${weakPhonemes}`
              : '';
            return `- "${w.word}": ${w.accuracyScore}đ, loại lỗi: ${w.errorType}${phonemeNote}`;
          })
          .join('\n')
      : '- Không có phân tích chi tiết từng từ từ Azure.';

  return [
    'Dữ liệu bài luyện phát âm tiếng Anh Mỹ (en-US):',
    `- Câu mẫu: "${input.referenceText}"`,
    `- Phiên âm IPA chuẩn Mỹ: ${input.phoneticIpa}`,
    `- Nghĩa tiếng Việt: ${input.vietnameseMeaning}`,
    `- Âm trọng tâm của câu: ${input.focusSounds}`,
    `- Trình độ người học: ${input.learnerLevel}`,
    '',
    'Kết quả chấm điểm chính thức từ Azure AI Speech (KHÔNG thay đổi điểm):',
    `- Văn bản Azure nghe được: "${input.recognizedText}"`,
    `- Pronunciation Score (Tổng): ${input.pronunciationScore}/100`,
    `- Accuracy Score (Độ chính xác): ${input.accuracyScore}/100`,
    `- Fluency Score (Độ trôi chảy): ${input.fluencyScore}/100`,
    `- Completeness Score (Độ đầy đủ): ${input.completenessScore}/100`,
    `- Số từ cần chú ý: ${problemWords.length}/${input.words.length}`,
    '',
    'Chi tiết từng từ từ Azure:',
    wordsSummary,
    '',
    'Hãy viết lời giải thích lỗi và hướng dẫn luyện tập bằng tiếng Việt tuân thủ chặt chẽ các nguyên tắc bắt buộc ở trên (độ dài khoảng 150-260 từ).',
  ].join('\n');
}

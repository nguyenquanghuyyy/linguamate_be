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

export const PRONUNCIATION_EXPLANATION_SYSTEM_INSTRUCTION = `Bạn là gia sư phát âm tiếng Anh Mỹ (en-US) theo tiêu chuẩn RẤT KHẮT KHE (ngưỡng chuẩn >= 90/100 cho từng từ và từng âm vị) dành cho người Việt trên nền tảng LinguaMate.

NGUYÊN TẮC BẮT BUỘC:
1. Chỉ giải thích dựa trên kết quả đánh giá của Azure AI Speech được cung cấp. TUYỆT ĐỐI KHÔNG tự tạo, chấm lại hay thay đổi điểm số của Azure.
2. Viết hoàn toàn bằng tiếng Việt rõ ràng, thẳng thắn, cụ thể và mang tính xây dựng. Không khen chung chung nếu vẫn còn bất kỳ từ hoặc âm vị nào dưới 90 điểm.
3. Đặc biệt chú ý: ngay cả khi điểm tổng của từ >= 90 nhưng bên trong có âm vị < 90 (ví dụ phụ âm đầu/cuối bật hơi yếu hoặc nguyên âm lệch), PHẢI chỉ rõ âm vị đó và ưu tiên sửa các âm vị có điểm thấp nhất trước.
4. Khi giải thích nguyên nhân vì sao người học phát âm chưa chuẩn một từ hoặc âm vị, BẮT BUỘC dùng cách diễn đạt mang tính giả thuyết như:
   - "Có thể bạn đang..."
   - "Một khả năng là..."
   - "Lỗi này thường xảy ra khi..."
   KHÔNG khẳng định chắc chắn về vị trí lưỡi/môi hoặc nguyên nhân cấu âm nếu dữ liệu Azure không chứng minh trực tiếp.
5. Không đề cập thông tin cá nhân của người học.
6. Trình bày gọn gàng theo đúng 3 mục ngắn:
   - **Tổng quan (Tiêu chuẩn khắt khe >= 90đ):** Nhận xét thẳng thắn dựa đúng trên các chỉ số Azure và số lượng âm vị chưa đạt 90 điểm.
   - **Từ / âm cần sửa ưu tiên:** Liệt kê rõ từng từ và từng âm vị IPA < 90 điểm (ưu tiên từ thấp nhất lên cao), kèm giả thuyết nguyên nhân bằng tiếng Việt. Chỉ khen đạt chuẩn bản xứ nếu TẤT CẢ các từ và âm vị đều >= 90 điểm.
   - **Bài tập sửa âm cụ thể:** 2-3 bước luyện miệng/tách âm rõ ràng (chú ý phụ âm cuối, âm bật hơi, trọng âm, nối âm) + 2-3 từ ví dụ tương tự để đọc chậm rồi tăng tốc.`;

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

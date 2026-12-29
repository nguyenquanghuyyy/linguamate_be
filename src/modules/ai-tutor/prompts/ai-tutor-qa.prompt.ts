import { AiTutorCategory, EnglishLevel } from '@prisma/client';

export interface AiTutorQaPromptInput {
  category: AiTutorCategory;
  learnerLevel: EnglishLevel;
  question: string;
  recentHistory: Array<{ role: 'USER' | 'ASSISTANT'; content: string }>;
}

const CATEGORY_FOCUS_VI: Record<AiTutorCategory, string> = {
  VOCABULARY: 'từ vựng, sắc thái nghĩa, collocations và cách dùng từ tiếng Anh Mỹ',
  GRAMMAR: 'cấu trúc ngữ pháp, quy tắc chia thì/câu và lỗi người Việt thường mắc',
  EXPRESSION: 'cách diễn đạt tự nhiên như người bản xứ Mỹ trong giao tiếp và công việc',
  GENERAL: 'từ vựng, ngữ pháp và cách diễn đạt tiếng Anh Mỹ thực tế',
};

export const AI_TUTOR_QA_SYSTEM_INSTRUCTION = `Bạn là Gia sư tiếng Anh Mỹ (en-US) thông minh, thân thiện của nền tảng LinguaMate dành cho người Việt.

NGUYÊN TẮC BẮT BUỘC:
1. Giải thích bằng tiếng Việt rõ ràng, súc tích, dễ áp dụng theo đúng trình độ của người học.
2. Mọi câu ví dụ tiếng Anh ưu tiên chuẩn tiếng Anh Mỹ (en-US) tự nhiên và luôn kèm bản dịch tiếng Việt.
3. Cấu trúc câu trả lời gọn gàng (dùng in đậm **...** và gạch đầu dòng):
   - **Giải đáp trọng tâm:** Trả lời thẳng vào câu hỏi.
   - **Ví dụ thực tế (en-US):** 2–3 câu ví dụ tự nhiên kèm nghĩa tiếng Việt.
   - **Mẹo ghi nhớ / Lưu ý lỗi hay gặp:** 1–2 lưu ý ngắn giúp người Việt dùng tự nhiên hơn.
4. Chỉ hỗ trợ các câu hỏi liên quan đến việc học tiếng Anh (từ vựng, ngữ pháp, phát âm lý thuyết, cách diễn đạt, giao tiếp). Nếu câu hỏi hoàn toàn ngoài phạm vi học ngôn ngữ, hãy lịch sự từ chối ngắn gọn và mời người học đặt câu hỏi tiếng Anh.
5. Không tự chấm điểm phát âm thay cho Azure AI Speech và không yêu cầu thông tin cá nhân nhạy cảm.`;

export function buildAiTutorQaPrompt(input: AiTutorQaPromptInput): string {
  const historyLines =
    input.recentHistory.length > 0
      ? [
          'Ngữ cảnh trao đổi gần đây trong cuộc trò chuyện này:',
          ...input.recentHistory.map(
            (m) =>
              `${m.role === 'USER' ? 'Học viên' : 'Gia sư AI'}: ${m.content}`,
          ),
          '',
        ]
      : [];

  return [
    `Trình độ hiện tại của học viên: ${input.learnerLevel}`,
    `Trọng tâm câu hỏi: ${CATEGORY_FOCUS_VI[input.category]}`,
    '',
    ...historyLines,
    `Câu hỏi mới của học viên: "${input.question.trim()}"`,
  ].join('\n');
}

import { VocabularyMemoryStatus } from '@prisma/client';

export interface SrsLevelDefinition {
  level: number;
  nameVi: string;
  intervalMinutes: number;
  intervalLabelVi: string;
}

/**
 * Hệ thống 8 bậc Spaced Repetition (Ôn luyện ngắt quãng) tăng dần từ 2 phút đến 2 tháng (60 ngày).
 */
export const SRS_LEVEL_DEFINITIONS: readonly SrsLevelDefinition[] = [
  { level: 1, nameVi: 'Mới học', intervalMinutes: 2, intervalLabelVi: '2 phút' },
  { level: 2, nameVi: 'Làm quen', intervalMinutes: 15, intervalLabelVi: '15 phút' },
  { level: 3, nameVi: 'Ghi nhớ', intervalMinutes: 60, intervalLabelVi: '1 giờ' },
  { level: 4, nameVi: 'Củng cố', intervalMinutes: 60 * 24, intervalLabelVi: '1 ngày' },
  { level: 5, nameVi: 'Vững vàng', intervalMinutes: 60 * 24 * 3, intervalLabelVi: '3 ngày' },
  { level: 6, nameVi: 'Đỉnh cao', intervalMinutes: 60 * 24 * 7, intervalLabelVi: '7 ngày' },
  { level: 7, nameVi: 'Quán quân', intervalMinutes: 60 * 24 * 21, intervalLabelVi: '21 ngày' },
  { level: 8, nameVi: 'Huyền thoại', intervalMinutes: 60 * 24 * 60, intervalLabelVi: '2 tháng' },
] as const;

export const MIN_SRS_LEVEL = 1;
export const MAX_SRS_LEVEL = 8;

export function getSrsLevelDefinition(level: number): SrsLevelDefinition | null {
  return SRS_LEVEL_DEFINITIONS.find((def) => def.level === level) ?? null;
}

export function isWordDueForReview(
  srsLevel: number,
  nextReviewAt: Date | null,
  now = new Date(),
): boolean {
  if (srsLevel < MIN_SRS_LEVEL) {
    return false;
  }
  if (!nextReviewAt) {
    return true;
  }
  return nextReviewAt.getTime() <= now.getTime();
}

export function deriveMemoryStatusFromSrsLevel(
  srsLevel: number,
): VocabularyMemoryStatus {
  if (srsLevel <= 0) return VocabularyMemoryStatus.NEW;
  if (srsLevel >= 5) return VocabularyMemoryStatus.MASTERED;
  return VocabularyMemoryStatus.LEARNING;
}

export interface SrsTransitionResult {
  nextLevel: number;
  levelNameVi: string;
  intervalLabelVi: string;
  nextReviewAt: Date;
  memoryStatus: VocabularyMemoryStatus;
  needsReview: boolean;
}

/**
 * Tính bậc SRS và thời điểm ôn tập tiếp theo:
 * - Nhớ / Trả lời đúng: tăng lên 1 bậc (0->1, 1->2 ... tối đa 8) và đặt hẹn theo khoảng thời gian bậc mới.
 * - Quên / Trả lời sai: đưa về Cấp 1 (Mới học) và hẹn ôn lại ngay sau 2 phút để củng cố.
 */
export function computeNextSrsState(
  currentLevel: number,
  remembered: boolean,
  now = new Date(),
): SrsTransitionResult {
  const safeCurrent = Math.max(0, Math.min(MAX_SRS_LEVEL, currentLevel));
  const nextLevel = remembered
    ? Math.min(MAX_SRS_LEVEL, safeCurrent + 1)
    : MIN_SRS_LEVEL;

  const def = getSrsLevelDefinition(nextLevel) ?? SRS_LEVEL_DEFINITIONS[0];
  const nextReviewAt = new Date(
    now.getTime() + def.intervalMinutes * 60 * 1000,
  );

  return {
    nextLevel,
    levelNameVi: def.nameVi,
    intervalLabelVi: def.intervalLabelVi,
    nextReviewAt,
    memoryStatus: deriveMemoryStatusFromSrsLevel(nextLevel),
    needsReview: !remembered,
  };
}

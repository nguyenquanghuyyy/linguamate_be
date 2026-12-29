import { VocabularyMemoryStatus } from '@prisma/client';
import {
  computeNextSrsState,
  deriveMemoryStatusFromSrsLevel,
  isWordDueForReview,
  SRS_LEVEL_DEFINITIONS,
} from './srs.util';

describe('Spaced Repetition (8-level SRS) Utility', () => {
  const fixedNow = new Date('2026-12-29T10:00:00.000Z');

  it('defines all 8 levels with strictly increasing intervals from 2 minutes to 2 months (60 days)', () => {
    expect(SRS_LEVEL_DEFINITIONS).toHaveLength(8);
    expect(SRS_LEVEL_DEFINITIONS[0]).toMatchObject({
      level: 1,
      nameVi: 'Mới học',
      intervalMinutes: 2,
      intervalLabelVi: '2 phút',
    });
    expect(SRS_LEVEL_DEFINITIONS[7]).toMatchObject({
      level: 8,
      nameVi: 'Huyền thoại',
      intervalMinutes: 60 * 24 * 60,
      intervalLabelVi: '2 tháng',
    });

    for (let i = 1; i < SRS_LEVEL_DEFINITIONS.length; i += 1) {
      expect(SRS_LEVEL_DEFINITIONS[i].intervalMinutes).toBeGreaterThan(
        SRS_LEVEL_DEFINITIONS[i - 1].intervalMinutes,
      );
    }
  });

  it('promotes a word step-by-step from level 0 to level 8 and caps at level 8 with 60-day renewal', () => {
    let level = 0;
    for (let expected = 1; expected <= 8; expected += 1) {
      const res = computeNextSrsState(level, true, fixedNow);
      expect(res.nextLevel).toBe(expected);
      expect(res.needsReview).toBe(false);
      const expectedMs =
        SRS_LEVEL_DEFINITIONS[expected - 1].intervalMinutes * 60 * 1000;
      expect(res.nextReviewAt.getTime() - fixedNow.getTime()).toBe(expectedMs);
      level = res.nextLevel;
    }

    // Staying at level 8 renews the 2-month (60-day) interval
    const capRes = computeNextSrsState(8, true, fixedNow);
    expect(capRes.nextLevel).toBe(8);
    expect(capRes.levelNameVi).toBe('Huyền thoại');
    expect(capRes.intervalLabelVi).toBe('2 tháng');
    expect(capRes.memoryStatus).toBe(VocabularyMemoryStatus.MASTERED);
  });

  it('resets any remembered level back to level 1 (2 minutes) on wrong/forgotten review', () => {
    const res = computeNextSrsState(6, false, fixedNow);
    expect(res.nextLevel).toBe(1);
    expect(res.levelNameVi).toBe('Mới học');
    expect(res.intervalLabelVi).toBe('2 phút');
    expect(res.needsReview).toBe(true);
    expect(res.memoryStatus).toBe(VocabularyMemoryStatus.LEARNING);
    expect(res.nextReviewAt.getTime() - fixedNow.getTime()).toBe(2 * 60 * 1000);
  });

  it('derives memory status accurately (0=NEW, 1..4=LEARNING, 5..8=MASTERED)', () => {
    expect(deriveMemoryStatusFromSrsLevel(0)).toBe(VocabularyMemoryStatus.NEW);
    expect(deriveMemoryStatusFromSrsLevel(1)).toBe(
      VocabularyMemoryStatus.LEARNING,
    );
    expect(deriveMemoryStatusFromSrsLevel(4)).toBe(
      VocabularyMemoryStatus.LEARNING,
    );
    expect(deriveMemoryStatusFromSrsLevel(5)).toBe(
      VocabularyMemoryStatus.MASTERED,
    );
    expect(deriveMemoryStatusFromSrsLevel(8)).toBe(
      VocabularyMemoryStatus.MASTERED,
    );
  });

  it('determines due status accurately against current time', () => {
    expect(isWordDueForReview(0, null, fixedNow)).toBe(false);
    expect(isWordDueForReview(1, null, fixedNow)).toBe(true);
    expect(
      isWordDueForReview(
        2,
        new Date(fixedNow.getTime() - 1000),
        fixedNow,
      ),
    ).toBe(true);
    expect(
      isWordDueForReview(
        2,
        new Date(fixedNow.getTime() + 60 * 1000),
        fixedNow,
      ),
    ).toBe(false);
  });
});

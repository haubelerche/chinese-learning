/** Ánh xạ kết quả bài làm → Rating FSRS (rules.rating.v1). Xem docs/LEARNING_ENGINE.md §4. */

export const Rating = { Again: 1, Hard: 2, Good: 3, Easy: 4 } as const;
export type RatingValue = (typeof Rating)[keyof typeof Rating];
export type SelfRating = "again" | "hard" | "good" | "easy";

export const SELF_TO_RATING: Record<SelfRating, RatingValue> = { again: 1, hard: 2, good: 3, easy: 4 };

export interface RatingInput {
  isCorrect: boolean | null;
  hintsUsed: number;
  answerRevealed: boolean;
  selfRating?: SelfRating | null;
  isTracing?: boolean;
  /** skill của thẻ được ôn */
  skill: string;
}

/**
 * Trả về rating, hoặc null nếu bài làm KHÔNG được phép cập nhật lịch ôn
 * (ví dụ: đồ nét không cập nhật thẻ viết).
 */
export function computeRating(i: RatingInput): RatingValue | null {
  if (i.isTracing && i.skill === "writing") return null;
  if (i.answerRevealed) return Rating.Again;
  if (i.isCorrect === false) return Rating.Again;
  if (i.isCorrect === null) return null;
  const self = i.selfRating ? SELF_TO_RATING[i.selfRating] : null;
  if (i.hintsUsed > 0) return Math.min(self ?? Rating.Hard, Rating.Hard) as RatingValue;
  if (self) return self;
  return Rating.Good;
}

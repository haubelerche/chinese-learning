/** Trạng thái thành thạo theo (item, skill) — rules.mastery.v1. Xem docs/LEARNING_ENGINE.md §5. */
import { RULES } from "../rules";
import type { FsrsState } from "./fsrs";

export type MasteryStatus = "unseen" | "introduced" | "learning" | "reviewing" | "stable";
export const MASTERY_ORDER: MasteryStatus[] = ["unseen", "introduced", "learning", "reviewing", "stable"];

export interface MasteryEvent {
  rating: number;
  elapsedDays: number;
  beforeState: number;
  hintsUsed: number;
  answerRevealed: boolean;
}

export interface MasteryInput {
  attemptCount: number;
  card: FsrsState | null;
  /** các ReviewEvent của thẻ thuộc skill này, theo thứ tự thời gian */
  events: MasteryEvent[];
}

export interface MasteryResult {
  status: MasteryStatus;
  evidenceCount: number;
  delayedCorrect: number;
  delayedTotal: number;
}

export function computeMastery(i: MasteryInput): MasteryResult {
  const r = RULES.mastery;
  const delayed = i.events.filter((e) => e.beforeState === 2 && e.elapsedDays >= r.delayedMinElapsedDays);
  const success = (e: MasteryEvent) => e.rating >= 2 && e.hintsUsed === 0 && !e.answerRevealed;
  const delayedCorrect = delayed.filter(success).length;
  const base = { evidenceCount: i.attemptCount, delayedCorrect, delayedTotal: delayed.length };

  if (i.attemptCount === 0 && (!i.card || i.card.reps === 0)) return { status: "unseen", ...base };
  if (!i.card || i.card.reps === 0 || i.card.state === 0) return { status: "introduced", ...base };
  if (i.card.state === 1 || i.card.state === 3 || i.card.stability < r.learningStabilityDays) return { status: "learning", ...base };
  const last = i.events[i.events.length - 1];
  if (
    i.card.stability >= r.stableStabilityDays &&
    delayedCorrect >= r.delayedSuccessesForStable &&
    last &&
    last.rating !== 1
  )
    return { status: "stable", ...base };
  return { status: "reviewing", ...base };
}

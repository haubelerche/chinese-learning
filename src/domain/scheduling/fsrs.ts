/** Bọc ts-fsrs. Không tự tính interval. Trạng thái thẻ lưu dạng JSON (ngày ISO). */
import { DefaultScheduler } from "ts-fsrs";
import { RULES } from "../rules";
import type { RatingValue } from "./rating";

export interface FsrsState {
  stability: number;
  stabilityFast?: number;
  difficulty: number;
  state: number; // 0 New, 1 Learning, 2 Review, 3 Relearning
  scheduleStatus?: string;
  dueAt: string;
  lastReviewAt: string | null;
  cardId?: string;
  reps: number;
  lapses: number;
  scheduledDays: number;
  learningStep: number;
  [k: string]: unknown;
}

export const FsrsStateName = ["new", "learning", "review", "relearning"] as const;

type Sched = Awaited<ReturnType<typeof DefaultScheduler>>;
let cached: Promise<Sched> | null = null;

export function getScheduler(): Promise<Sched> {
  if (!cached) {
    cached = DefaultScheduler({
      desiredRetention: RULES.scheduler.desiredRetention,
      enableFuzz: RULES.scheduler.enableFuzz,
    } as never);
  }
  return cached;
}

function toPlain(card: Record<string, unknown>): FsrsState {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(card)) out[k] = v instanceof Date ? v.toISOString() : v;
  return out as FsrsState;
}

function hydrate(s: FsrsState): Record<string, unknown> {
  return { ...s, dueAt: new Date(s.dueAt), lastReviewAt: s.lastReviewAt ? new Date(s.lastReviewAt) : null };
}

export function newCardState(s: Sched, now: Date, dueAt: Date): FsrsState {
  const c = toPlain(s.newCard({ now }) as never);
  return { ...c, dueAt: dueAt.toISOString() };
}

export function reviewCardState(s: Sched, before: FsrsState, rating: RatingValue, now: Date): { after: FsrsState; elapsedDays: number } {
  const res = s.review({ card: hydrate(before) as never, grade: rating as never, now }) as { card: Record<string, unknown> };
  const elapsedDays = before.lastReviewAt ? Math.max(0, (now.getTime() - new Date(before.lastReviewAt).getTime()) / 86400000) : 0;
  return { after: toPlain(res.card), elapsedDays };
}

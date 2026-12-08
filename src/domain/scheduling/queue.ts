/** Soạn hàng đợi ôn: ưu tiên + chống lộ đáp án (rules.antiLeak.v1). */
import { RULES } from "../rules";

export interface QueueCard {
  id: string;
  itemId: string;
  skill: string;
  dueAt: string;
  scheduledDays: number;
  lastReviewAt: string | null;
  lapses: number;
  /** item liên quan (chữ trong từ, chữ dễ nhầm…) */
  relatedItemIds: string[];
}

export interface QueueInput {
  cards: QueueCard[];
  now: Date;
  /** item cần cho bài mới hôm nay */
  prerequisiteItemIds?: Set<string>;
  /** item có lỗi đang mở */
  weakItemIds?: Set<string>;
  limit?: number;
  minGap?: number;
}

export interface QueueResult {
  queue: QueueCard[];
  /** thẻ đến hạn nhưng không xếp được mà không lộ đáp án → dời sang buổi sau */
  deferred: QueueCard[];
  /** thẻ đến hạn nhưng vượt giới hạn buổi này */
  overflow: QueueCard[];
}

export function isDue(c: { dueAt: string }, now: Date) {
  return new Date(c.dueAt).getTime() <= now.getTime();
}

/** Mức "quá hạn tương đối": càng cao càng dễ quên. */
export function overdueScore(c: QueueCard, now: Date): number {
  if (!c.lastReviewAt) return 1;
  const elapsed = (now.getTime() - new Date(c.lastReviewAt).getTime()) / 86400000;
  return elapsed / Math.max(c.scheduledDays, 0.01);
}

export function priorityOrder(cards: QueueCard[], i: QueueInput): QueueCard[] {
  const pre = i.prerequisiteItemIds ?? new Set();
  const weak = i.weakItemIds ?? new Set();
  return [...cards].sort((a, b) => {
    const pa = pre.has(a.itemId) ? 1 : 0;
    const pb = pre.has(b.itemId) ? 1 : 0;
    if (pa !== pb) return pb - pa;
    const oa = overdueScore(a, i.now);
    const ob = overdueScore(b, i.now);
    if (Math.abs(oa - ob) > 1e-9) return ob - oa;
    const wa = (weak.has(a.itemId) ? 1 : 0) + a.lapses;
    const wb = (weak.has(b.itemId) ? 1 : 0) + b.lapses;
    if (wa !== wb) return wb - wa;
    return a.id.localeCompare(b.id);
  });
}

const keysOf = (c: QueueCard) => new Set([c.itemId, ...c.relatedItemIds]);

export function conflicts(a: QueueCard, b: QueueCard): boolean {
  const ka = keysOf(a);
  for (const k of keysOf(b)) if (ka.has(k)) return true;
  return false;
}

/**
 * Khoảng cách thích ứng: thử từ K giảm dần, chọn khoảng cách lớn nhất xếp được hết thẻ.
 * Nếu kể cả khoảng cách 1 vẫn không xếp được (vd. chỉ còn thẻ của cùng một chữ) → dời phần còn lại.
 */
export function buildReviewQueue(i: QueueInput): QueueResult & { gap: number } {
  const maxGap = i.minGap ?? RULES.antiLeak.minGap;
  const due = i.cards.filter((c) => isDue(c, i.now));
  const ordered = priorityOrder(due, i);
  const limit = i.limit ?? Infinity;
  const take = ordered.slice(0, limit);
  const overflow = ordered.slice(limit);
  let best: { queue: QueueCard[]; deferred: QueueCard[]; gap: number } | null = null;
  for (let g = maxGap; g >= 1; g--) {
    const r = place(take, g);
    if (!best || r.queue.length > best.queue.length) best = { ...r, gap: g };
    if (r.deferred.length === 0) break;
  }
  return { queue: best?.queue ?? [], deferred: best?.deferred ?? [], overflow, gap: best?.gap ?? maxGap };
}

function place(take: QueueCard[], gap: number): { queue: QueueCard[]; deferred: QueueCard[] } {
  const queue: QueueCard[] = [];
  let pending = [...take];
  // xếp tham lam; lặp lại các thẻ bị hoãn khi đã có thêm khoảng cách
  let progress = true;
  while (pending.length && progress) {
    progress = false;
    const next: QueueCard[] = [];
    for (const c of pending) {
      const recent = queue.slice(Math.max(0, queue.length - gap));
      if (recent.some((r) => conflicts(r, c))) next.push(c);
      else {
        queue.push(c);
        progress = true;
      }
    }
    pending = next;
  }
  return { queue, deferred: pending };
}

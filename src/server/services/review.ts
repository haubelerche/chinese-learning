import type { AppCtx } from "../context";
import { allCards, buildCard, relatedItemIds, type CardRow } from "./cards";
import { buildReviewQueue, type QueueCard } from "@/domain/scheduling/queue";
import { nextLesson } from "./lessons";

function toQueueCard(ctx: AppCtx, c: CardRow): QueueCard {
  return {
    id: c.id, itemId: c.itemId, skill: c.skill, dueAt: c.dueAt, scheduledDays: c.fsrs.scheduledDays ?? 0,
    lastReviewAt: c.fsrs.lastReviewAt, lapses: c.lapses, relatedItemIds: relatedItemIds(ctx, c.itemId),
  };
}

export function dueCards(ctx: AppCtx, now = ctx.now()) {
  return allCards(ctx).filter((c) => !c.suspended && new Date(c.dueAt) <= now);
}

/** Item mà bài mới tiếp theo cần (từ của bài dùng chữ đã học…) */
function prerequisiteItems(ctx: AppCtx): Set<string> {
  const nl = nextLesson(ctx);
  if (!nl) return new Set();
  const l = ctx.content.lessons.find((x) => x.id === nl.id)!;
  const set = new Set<string>();
  for (const ex of ctx.content.exercises.values()) if (ex.lessonId === l.id) ex.relatedItemIds.forEach((i) => set.add(i));
  return set;
}

export function reviewQueue(ctx: AppCtx, opts: { limit?: number; onlyCardIds?: string[] } = {}) {
  const now = ctx.now();
  let cards = dueCards(ctx, now);
  if (opts.onlyCardIds) {
    const only = new Set(opts.onlyCardIds);
    cards = cards.filter((c) => only.has(c.id));
  }
  const weak = new Set((ctx.db.prepare("SELECT item_id FROM mistakes WHERE status != 'resolved'").all() as any[]).map((r) => r.item_id));
  const q = buildReviewQueue({ cards: cards.map((c) => toQueueCard(ctx, c)), now, prerequisiteItemIds: prerequisiteItems(ctx), weakItemIds: weak, limit: opts.limit });
  const byId = new Map(cards.map((c) => [c.id, c]));
  const views = q.queue.map((qc) => {
    const c = byId.get(qc.id)!;
    return buildCard(ctx, c, `${c.id}:${c.reps}`).view;
  });
  return { cards: views, totalDue: cards.length, deferred: q.deferred.length, overflow: q.overflow.length };
}

import type { AppCtx } from "../context";
import { computeMastery, type MasteryStatus } from "@/domain/scheduling/mastery";
import { parse } from "../db/sqlite";
import { RULES } from "@/domain/rules";

/** Tính lại SkillMastery cho (item, skill) từ Attempt + ReviewCard + ReviewEvent. */
export function recomputeMastery(ctx: AppCtx, itemId: string, skill: string, at: string) {
  const attemptCount = (
    ctx.db
      .prepare("SELECT COUNT(*) AS n FROM attempts, json_each(attempts.item_ids) j WHERE j.value = ? AND attempts.target_skill = ?")
      .get(itemId, skill) as { n: number }
  ).n;
  const cardRow = ctx.db.prepare("SELECT * FROM review_cards WHERE item_id = ? AND skill = ? ORDER BY reps DESC LIMIT 1").get(itemId, skill) as any;
  const events = cardRow
    ? (ctx.db
        .prepare(
          `SELECT e.rating, e.elapsed_days, e.before_state, a.hints_used, a.answer_revealed
           FROM review_events e JOIN attempts a ON a.id = e.attempt_id WHERE e.card_id = ? ORDER BY e.reviewed_at`,
        )
        .all(cardRow.id) as any[])
    : [];
  const m = computeMastery({
    attemptCount,
    card: cardRow ? parse(cardRow.fsrs) : null,
    events: events.map((e) => ({ rating: e.rating, elapsedDays: e.elapsed_days, beforeState: e.before_state, hintsUsed: e.hints_used, answerRevealed: !!e.answer_revealed })),
  });
  ctx.db
    .prepare(
      `INSERT INTO skill_mastery (item_id, skill, status, evidence_count, last_evidence_at, delayed_correct, delayed_total, rule_version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(item_id, skill) DO UPDATE SET status = excluded.status, evidence_count = excluded.evidence_count,
         last_evidence_at = excluded.last_evidence_at, delayed_correct = excluded.delayed_correct, delayed_total = excluded.delayed_total, rule_version = excluded.rule_version`,
    )
    .run(itemId, skill, m.status, m.evidenceCount, at, m.delayedCorrect, m.delayedTotal, `${RULES.mastery.id}.${RULES.mastery.version}`);
  return m;
}

export function masteryOf(ctx: AppCtx, itemId: string): Record<string, MasteryStatus> {
  const rows = ctx.db.prepare("SELECT skill, status FROM skill_mastery WHERE item_id = ?").all(itemId) as any[];
  return Object.fromEntries(rows.map((r) => [r.skill, r.status]));
}

export function allMastery(ctx: AppCtx) {
  return (ctx.db.prepare("SELECT item_id, skill, status FROM skill_mastery").all() as any[]).map((r) => ({ itemId: r.item_id, skill: r.skill, status: r.status as MasteryStatus }));
}

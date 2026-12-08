/**
 * Ghi bài làm — idempotent theo clientSubmissionId. Một transaction cho:
 * Attempt → (ReviewEvent + ReviewCard) → SkillMastery → Mistake → cursor buổi học / bài học.
 * Gọi AI (nếu có) phải làm SAU khi hàm này trả về.
 */
import { z } from "zod";
import type { AppCtx } from "../context";
import { tx, json, parse } from "../db/sqlite";
import { newId } from "@/lib/ids";
import { localDate } from "@/lib/time";
import { gradeExercise, gradeCard, type GradeResult, type MistakeSignal } from "@/domain/attempts/grade";
import { applyMistake, applyCorrect, type MistakeRecord } from "@/domain/attempts/mistakes";
import { computeRating } from "@/domain/scheduling/rating";
import { getScheduler, reviewCardState } from "@/domain/scheduling/fsrs";
import { RULES } from "@/domain/rules";
import { buildCard, getCard } from "./cards";
import { recomputeMastery } from "./mastery";
import { requireProfile, HttpError } from "./profile";
import { advanceSessionCursor } from "./sessions";

export const SubmitSchema = z
  .object({
    clientSubmissionId: z.string().uuid(),
    kind: z.enum(["exercise", "card"]),
    exerciseId: z.string().optional(),
    cardId: z.string().optional(),
    sessionId: z.string().optional(),
    sessionPos: z.object({ blockIndex: z.number().int().min(0), itemIndex: z.number().int().min(0) }).optional(),
    lessonId: z.string().optional(),
    lessonStepIndex: z.number().int().min(0).optional(),
    response: z
      .object({
        choiceIndex: z.number().int().min(0).optional(),
        tone: z.number().int().min(1).max(5).optional(),
        order: z.array(z.string()).optional(),
        text: z.string().max(2000).optional(),
        selfRating: z.enum(["again", "hard", "good", "easy"]).optional(),
        writingMode: z.enum(["trace", "guided", "memory"]).optional(),
        strokeMistakes: z.number().int().min(0).optional(),
        recorded: z.boolean().optional(),
        variantSeed: z.string().max(200).optional(),
      })
      .default({}),
    durationMs: z.number().int().min(0).max(3_600_000).default(0),
    hintsUsed: z.number().int().min(0).max(20).default(0),
    answerRevealed: z.boolean().default(false),
    clientCreatedAt: z.string().optional(),
  })
  .refine((v) => (v.kind === "exercise" ? !!v.exerciseId : !!v.cardId), "Thiếu exerciseId/cardId");
export type SubmitInput = z.infer<typeof SubmitSchema>;

export interface SubmitResult {
  attemptId: string;
  duplicate: boolean;
  isCorrect: boolean | null;
  correctAnswer: unknown;
  explanationVi?: string;
  rating: number | null;
  nextDueAt: string | null;
  mistakes: MistakeSignal[];
}

function rowToMistake(r: any): MistakeRecord {
  return {
    id: r.id, kind: r.kind, itemId: r.item_id, detailVi: r.detail_vi, exampleAttemptIds: parse(r.example_attempt_ids), occurrences: r.occurrences,
    firstSeenAt: r.first_seen_at, lastSeenAt: r.last_seen_at, status: r.status, correctStreak: r.correct_streak, resolvedByAttemptId: r.resolved_by_attempt_id,
  };
}

function saveMistake(ctx: AppCtx, m: MistakeRecord) {
  ctx.db
    .prepare(
      `INSERT INTO mistakes (id, kind, item_id, detail_vi, example_attempt_ids, occurrences, first_seen_at, last_seen_at, status, correct_streak, resolved_by_attempt_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(kind, item_id) DO UPDATE SET detail_vi = excluded.detail_vi, example_attempt_ids = excluded.example_attempt_ids,
         occurrences = excluded.occurrences, last_seen_at = excluded.last_seen_at, status = excluded.status,
         correct_streak = excluded.correct_streak, resolved_by_attempt_id = excluded.resolved_by_attempt_id`,
    )
    .run(m.id, m.kind, m.itemId, m.detailVi, json(m.exampleAttemptIds), m.occurrences, m.firstSeenAt, m.lastSeenAt, m.status, m.correctStreak, m.resolvedByAttemptId);
}

function findExisting(ctx: AppCtx, clientSubmissionId: string): SubmitResult | null {
  const r = ctx.db.prepare("SELECT id, result FROM attempts WHERE client_submission_id = ?").get(clientSubmissionId) as any;
  return r ? { ...parse<SubmitResult>(r.result), attemptId: r.id, duplicate: true } : null;
}

export async function submitAttempt(ctx: AppCtx, raw: unknown): Promise<SubmitResult> {
  const input = SubmitSchema.parse(raw);
  const dup = findExisting(ctx, input.clientSubmissionId);
  if (dup) return dup;

  const profile = requireProfile(ctx);
  const scheduler = await getScheduler();
  const now = ctx.now();
  const nowIso = now.toISOString();

  // ---- chấm
  let grade: GradeResult;
  let targetSkill: string | null = null;
  let macroSkill: string | null = null;
  let itemIds: string[] = [];
  let pool = "practice";
  let lessonId = input.lessonId ?? null;
  const card = input.kind === "card" ? getCard(ctx, input.cardId!) : null;
  let isTracing = false;

  if (input.kind === "exercise") {
    const ex = ctx.content.exercises.get(input.exerciseId!);
    if (!ex) throw new HttpError(404, "Không tìm thấy bài tập");
    grade = gradeExercise(ex, input.response);
    targetSkill = ex.targetSkill;
    macroSkill = ex.macroSkill;
    itemIds = ex.itemIds;
    pool = ex.pool;
    lessonId = lessonId ?? null;
    isTracing = ex.type === "stroke" && input.response.writingMode === "trace";
  } else {
    if (!card) throw new HttpError(404, "Không tìm thấy thẻ ôn");
    const seed = input.response.variantSeed ?? `${card.id}:${card.reps}`;
    const { expected } = buildCard(ctx, card, seed);
    grade = gradeCard(card.cardType, expected, input.response, card.itemId);
    grade.correctAnswer = expected.reveal;
    targetSkill = card.skill;
    macroSkill = card.skill === "listening" ? "listening" : card.skill === "writing" ? "writing" : "reading";
    itemIds = [card.itemId];
  }
  if (input.answerRevealed && grade.isCorrect !== null) grade = { ...grade, isCorrect: false };

  const result = tx(ctx.db, () => {
    // kiểm tra lại trong transaction (chống race)
    const again = findExisting(ctx, input.clientSubmissionId);
    if (again) return again;

    const attemptId = newId();
    let rating: number | null = null;
    let nextDueAt: string | null = null;
    let reviewPlan: { before: any; after: any; elapsedDays: number } | null = null;
    if (card) {
      rating = computeRating({
        isCorrect: grade.isCorrect, hintsUsed: input.hintsUsed, answerRevealed: input.answerRevealed,
        selfRating: input.response.selfRating ?? null, isTracing, skill: card.skill,
      });
      if (rating !== null) {
        const { after, elapsedDays } = reviewCardState(scheduler, card.fsrs, rating as never, now);
        reviewPlan = { before: card.fsrs, after, elapsedDays };
        nextDueAt = after.dueAt;
      }
    }
    const res: SubmitResult = {
      attemptId, duplicate: false, isCorrect: grade.isCorrect, correctAnswer: grade.correctAnswer, explanationVi: grade.explanationVi,
      rating, nextDueAt, mistakes: grade.mistakes,
    };
    ctx.db
      .prepare(
        `INSERT INTO attempts (id, client_submission_id, session_id, lesson_id, exercise_id, review_card_id, pool, target_skill, macro_skill, item_ids,
          response, is_correct, score, duration_ms, hints_used, answer_revealed, self_rating, is_tracing, client_created_at, server_recorded_at, local_date, result)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        attemptId, input.clientSubmissionId, input.sessionId ?? null, lessonId, input.exerciseId ?? null, input.cardId ?? null, pool, targetSkill, macroSkill,
        json(itemIds), json(input.response), grade.isCorrect == null ? null : grade.isCorrect ? 1 : 0, grade.score, input.durationMs, input.hintsUsed,
        input.answerRevealed ? 1 : 0, input.response.selfRating ?? null, isTracing ? 1 : 0, input.clientCreatedAt ?? null, nowIso,
        localDate(now, profile.timezone), json(res),
      );

    if (card && reviewPlan && rating !== null) {
      ctx.db
        .prepare(
          `INSERT INTO review_events (id, attempt_id, card_id, rating, reviewed_at, before, after, before_state, elapsed_days, scheduler_version)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(newId(), attemptId, card.id, rating, nowIso, json(reviewPlan.before), json(reviewPlan.after), reviewPlan.before.state, reviewPlan.elapsedDays, RULES.scheduler.version);
      ctx.db
        .prepare("UPDATE review_cards SET fsrs = ?, due_at = ?, state = ?, reps = ?, lapses = ? WHERE id = ?")
        .run(json(reviewPlan.after), reviewPlan.after.dueAt, reviewPlan.after.state, reviewPlan.after.reps, reviewPlan.after.lapses, card.id);
    }

    // mastery: chỉ đúng skill của bài
    if (targetSkill) for (const item of itemIds) recomputeMastery(ctx, item, targetSkill, nowIso);

    // lỗi
    for (const sig of grade.mistakes) {
      const ex = ctx.db.prepare("SELECT * FROM mistakes WHERE kind = ? AND item_id = ?").get(sig.kind, sig.itemId);
      saveMistake(ctx, applyMistake(ex ? rowToMistake(ex) : null, sig, attemptId, nowIso, newId));
    }
    if (grade.isCorrect === true) {
      for (const item of grade.evidenceItemIds) {
        const open = ctx.db.prepare("SELECT * FROM mistakes WHERE item_id = ? AND status != 'resolved'").all(item) as any[];
        for (const m of open) saveMistake(ctx, applyCorrect(rowToMistake(m), attemptId));
      }
    }

    if (lessonId && input.lessonStepIndex != null) {
      ctx.db
        .prepare(
          `INSERT INTO lesson_progress (lesson_id, status, step_index, started_at) VALUES (?, 'in_progress', ?, ?)
           ON CONFLICT(lesson_id) DO UPDATE SET step_index = MAX(step_index, excluded.step_index)`,
        )
        .run(lessonId, input.lessonStepIndex + 1, nowIso);
    }
    if (input.sessionId && input.sessionPos) advanceSessionCursor(ctx, input.sessionId, input.sessionPos, nowIso);
    return res;
  });
  return result;
}

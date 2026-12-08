import type { AppCtx } from "../context";
import type { Exercise, LessonEntry } from "@/content/types";
import { tx } from "../db/sqlite";
import { createCardsForLesson, allCards } from "./cards";
import { requireProfile, HttpError, todayLocal } from "./profile";
import { assessBacklog } from "@/domain/session/composer";
import { RULES } from "@/domain/rules";
import { masteryOf } from "./mastery";

export interface LessonProgress {
  lessonId: string;
  status: "not_started" | "in_progress" | "completed";
  stepIndex: number;
  startedAt: string | null;
  completedAt: string | null;
}

export function lessonProgressMap(ctx: AppCtx): Map<string, LessonProgress> {
  const rows = ctx.db.prepare("SELECT * FROM lesson_progress").all() as any[];
  return new Map(rows.map((r) => [r.lesson_id, { lessonId: r.lesson_id, status: r.status, stepIndex: r.step_index, startedAt: r.started_at, completedAt: r.completed_at }]));
}

export function lessonList(ctx: AppCtx) {
  const pm = lessonProgressMap(ctx);
  return ctx.content.lessons.map((l) => {
    const p = pm.get(l.id);
    const prereqOk = l.prerequisites.every((x) => pm.get(x)?.status === "completed");
    return {
      id: l.id, day: l.day, titleVi: l.titleVi, objectivesVi: l.objectivesVi, estimatedMinutes: l.estimatedMinutes, isReviewDay: l.isReviewDay,
      totalSteps: l.steps.length, status: p?.status ?? "not_started", stepIndex: p?.stepIndex ?? 0, completedAt: p?.completedAt ?? null,
      unlocked: prereqOk, prerequisites: l.prerequisites,
    };
  });
}

export function nextLesson(ctx: AppCtx) {
  const list = lessonList(ctx);
  return list.find((l) => l.status === "in_progress" && l.unlocked) ?? list.find((l) => l.status !== "completed" && l.unlocked) ?? null;
}

/** Bỏ đáp án khỏi bài tập trước khi gửi xuống client. */
export function publicExercise(e: Exercise) {
  const { answer: _answer, ...rest } = e;
  void _answer;
  return rest;
}

export function getLessonView(ctx: AppCtx, lessonId: string) {
  const l = ctx.content.lessons.find((x) => x.id === lessonId);
  if (!l) throw new HttpError(404, "Không tìm thấy bài học");
  const list = lessonList(ctx);
  const meta = list.find((x) => x.id === lessonId)!;
  const steps = l.steps.map((s) => {
    switch (s.kind) {
      case "exercise":
        return { ...s, exercise: publicExercise(ctx.content.exercises.get(s.exerciseId)!) };
      case "word":
        return { ...s, word: ctx.content.words.get(s.wordId) };
      case "char":
        return { ...s, char: ctx.content.characters.get(s.charId) };
      case "grammar": {
        const g = ctx.content.grammar.get(s.grammarId)!;
        return { ...s, grammar: { ...g, examples: g.exampleSentenceIds.map((id) => ctx.content.sentences.get(id)) } };
      }
      default:
        return s;
    }
  });
  return { lesson: { ...meta, objectivesVi: l.objectivesVi }, steps };
}

export function setLessonStep(ctx: AppCtx, lessonId: string, stepIndex: number) {
  const l = ctx.content.lessons.find((x) => x.id === lessonId);
  if (!l) throw new HttpError(404, "Không tìm thấy bài học");
  const now = ctx.now().toISOString();
  const idx = Math.max(0, Math.min(stepIndex, l.steps.length));
  ctx.db
    .prepare(
      `INSERT INTO lesson_progress (lesson_id, status, step_index, started_at) VALUES (?, 'in_progress', ?, ?)
       ON CONFLICT(lesson_id) DO UPDATE SET step_index = MAX(step_index, excluded.step_index),
         status = CASE WHEN status = 'completed' THEN status ELSE 'in_progress' END`,
    )
    .run(lessonId, idx, now);
  return lessonProgressMap(ctx).get(lessonId)!;
}

/** Hoàn thành bài: tạo thẻ ôn cho các mục của bài (idempotent). */
export async function completeLesson(ctx: AppCtx, lessonId: string) {
  const profile = requireProfile(ctx);
  const l = ctx.content.lessons.find((x) => x.id === lessonId) as LessonEntry | undefined;
  if (!l) throw new HttpError(404, "Không tìm thấy bài học");
  const prev = lessonProgressMap(ctx).get(lessonId);
  // mức tồn đọng hiện tại quyết định có dời bớt thẻ mới hay không
  const now = ctx.now();
  const dueCount = allCards(ctx).filter((c) => !c.suspended && new Date(c.dueAt) <= now).length;
  const backlog = assessBacklog(dueCount, null, RULES.composer.allocation[90][0]);
  let created = 0;
  if (!prev || prev.status !== "completed") {
    created = await createCardsForLesson(ctx, lessonId, profile, backlog.newItemFactor === 0 ? 0.5 : backlog.newItemFactor);
  }
  tx(ctx.db, () => {
    ctx.db
      .prepare(
        `INSERT INTO lesson_progress (lesson_id, status, step_index, started_at, completed_at, cards_created) VALUES (?, 'completed', ?, ?, ?, ?)
         ON CONFLICT(lesson_id) DO UPDATE SET status = 'completed', step_index = excluded.step_index,
           completed_at = COALESCE(lesson_progress.completed_at, excluded.completed_at), cards_created = lesson_progress.cards_created + excluded.cards_created`,
      )
      .run(lessonId, l.steps.length, now.toISOString(), now.toISOString(), created);
  });
  return { lessonId, cardsCreated: created, backlogNoteVi: backlog.level !== "normal" ? backlog.reasonVi : null, today: todayLocal(ctx, profile) };
}

export function lessonSummary(ctx: AppCtx, lessonId: string) {
  const l = ctx.content.lessons.find((x) => x.id === lessonId);
  if (!l) throw new HttpError(404, "Không tìm thấy bài học");
  const attempts = ctx.db.prepare("SELECT exercise_id, is_correct, result FROM attempts WHERE lesson_id = ? ORDER BY server_recorded_at").all(lessonId) as any[];
  const last = new Map<string, any>();
  for (const a of attempts) last.set(a.exercise_id, a);
  const wrong = [...last.values()].filter((a) => a.is_correct === 0);
  const exit = l.exitCheckExerciseIds.map((id) => last.get(id)).filter(Boolean);
  const exitCorrect = exit.filter((a) => a.is_correct === 1).length;
  const weakItems = new Set<string>();
  for (const a of wrong) {
    const ex = ctx.content.exercises.get(a.exercise_id);
    ex?.itemIds.forEach((i) => weakItems.add(i));
  }
  return {
    lessonId,
    learned: { words: l.wordIds.map((id) => ctx.content.words.get(id)!), chars: l.charIds.map((id) => ctx.content.characters.get(id)!), grammar: l.grammarIds.map((id) => ctx.content.grammar.get(id)!) },
    exitCheck: { correct: exitCorrect, total: l.exitCheckExerciseIds.length, answered: exit.length },
    weakItems: [...weakItems].map((id) => ({ id, mastery: masteryOf(ctx, id) })),
    wrongCount: wrong.length,
  };
}

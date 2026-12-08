/** Buổi học hôm nay: soạn kế hoạch, tạo session, cursor, thời gian học, tổng kết. */
import type { AppCtx } from "../context";
import { json, parse, tx } from "../db/sqlite";
import { newId } from "@/lib/ids";
import { addDays, daysBetween, localDate, weekStart, WEEKDAYS, startOfLocalDay } from "@/lib/time";
import { composeToday, type ComposeResult, type PlannedBlock } from "@/domain/session/composer";
import type { MacroSkill } from "@/content/schema";
import type { Exercise } from "@/content/types";
import { requireProfile, getProfile, HttpError, type Profile } from "./profile";
import { lessonList, nextLesson, publicExercise } from "./lessons";
import { dueCards, reviewQueue } from "./review";
import { shuffle } from "@/lib/random";
import { masteryOf } from "./mastery";

const PRACTICE_TYPES: Record<MacroSkill, Exercise["type"][]> = {
  listening: ["word_listening", "tone_identify", "pinyin_choose"],
  speaking: ["shadowing"],
  reading: ["cloze", "translate_choose", "word_meaning", "char_recognition", "reading_comprehension"],
  writing: ["stroke", "sentence_order", "free_sentence"],
};

export interface SessionBlock extends PlannedBlock {
  cardIds?: string[];
  exerciseIds?: string[];
}

export interface SessionRow {
  id: string;
  localDate: string;
  mode: string;
  plannedMinutes: number;
  status: "planned" | "in_progress" | "paused" | "completed" | "abandoned";
  blocks: SessionBlock[];
  cursor: { blockIndex: number; itemIndex: number };
  startedAt: string | null;
  endedAt: string | null;
  activeSeconds: number;
}

function rowToSession(r: any): SessionRow {
  return {
    id: r.id, localDate: r.local_date, mode: r.mode, plannedMinutes: r.planned_minutes, status: r.status, blocks: parse(r.blocks),
    cursor: parse(r.cursor), startedAt: r.started_at, endedAt: r.ended_at, activeSeconds: r.active_seconds,
  };
}

export function getSession(ctx: AppCtx, id: string): SessionRow | null {
  const r = ctx.db.prepare("SELECT * FROM study_sessions WHERE id = ?").get(id);
  return r ? rowToSession(r) : null;
}

export function currentSession(ctx: AppCtx, today: string): SessionRow | null {
  const r = ctx.db.prepare("SELECT * FROM study_sessions WHERE local_date = ? AND status IN ('planned','in_progress','paused') ORDER BY started_at DESC LIMIT 1").get(today);
  return r ? rowToSession(r) : null;
}

function practiceCandidates(ctx: AppCtx, macro: MacroSkill): Exercise[] {
  const done = new Set(lessonList(ctx).filter((l) => l.status === "completed").map((l) => l.id));
  return [...ctx.content.exercises.values()].filter(
    (e) => e.pool === "practice" && e.lessonId && done.has(e.lessonId) && e.macroSkill === macro && PRACTICE_TYPES[macro].includes(e.type) && !e.id.endsWith(":exit"),
  );
}

function weeklyMacroSeconds(ctx: AppCtx, today: string): Record<MacroSkill, number> {
  const ws = weekStart(today);
  const rows = ctx.db.prepare("SELECT macro_skill, SUM(duration_ms) AS ms FROM attempts WHERE local_date >= ? GROUP BY macro_skill").all(ws) as any[];
  const out: Record<MacroSkill, number> = { listening: 0, speaking: 0, reading: 0, writing: 0 };
  for (const r of rows) if (r.macro_skill in out) out[r.macro_skill as MacroSkill] = Math.round((r.ms ?? 0) / 1000);
  return out;
}

function avgSecondsPerCard(ctx: AppCtx, today: string): number | null {
  const r = ctx.db
    .prepare("SELECT AVG(duration_ms) AS ms, COUNT(*) AS n FROM attempts WHERE review_card_id IS NOT NULL AND local_date >= ? AND duration_ms > 0 AND duration_ms < 300000")
    .get(addDays(today, -14)) as any;
  return r && r.n >= 10 ? r.ms / 1000 : null;
}

function lastStudyDate(ctx: AppCtx, today: string): string | null {
  const r = ctx.db.prepare("SELECT MAX(local_date) AS d FROM attempts WHERE local_date < ?").get(today) as any;
  return r?.d ?? null;
}

export function defaultMinutesFor(profile: Profile, today: string): number {
  const wd = WEEKDAYS[new Date(`${today}T12:00:00Z`).getUTCDay()];
  const m = profile.availability[wd];
  return m > 0 ? m : 15;
}

export function planToday(ctx: AppCtx, minutesOverride?: number): ComposeResult & { today: string; defaultMinutes: number; isRestDay: boolean } {
  const profile = requireProfile(ctx);
  const now = ctx.now();
  const today = localDate(now, profile.timezone);
  const wdIndex = new Date(`${today}T12:00:00Z`).getUTCDay();
  const planned = profile.availability[WEEKDAYS[wdIndex]];
  const minutes = minutesOverride ?? defaultMinutesFor(profile, today);
  const nl = nextLesson(ctx);
  const last = lastStudyDate(ctx, today);
  const anyAttempt = (ctx.db.prepare("SELECT COUNT(*) AS n FROM attempts").get() as any).n > 0;
  const practiceAvailable = Object.fromEntries((["listening", "speaking", "reading", "writing"] as MacroSkill[]).map((m) => [m, practiceCandidates(ctx, m).length])) as Record<MacroSkill, number>;
  const r = composeToday({
    minutes,
    weekdayIndex: wdIndex,
    dueCount: dueCards(ctx, now).length,
    avgSecondsPerCard: avgSecondsPerCard(ctx, today),
    nextLesson: nl ? { id: nl.id, titleVi: nl.titleVi, estimatedMinutes: nl.estimatedMinutes, isReviewDay: nl.isReviewDay, stepIndex: nl.stepIndex, totalSteps: nl.totalSteps } : null,
    weeklyMacroSeconds: weeklyMacroSeconds(ctx, today),
    daysSinceLastStudy: last ? daysBetween(last, today) : null,
    micAvailable: profile.micAvailable,
    practiceAvailable,
    isFirstEver: !anyAttempt,
  });
  if (!nl && lessonList(ctx).every((l) => l.status === "completed")) r.notesVi.push("Bạn đã hoàn thành toàn bộ 14 bài nhập môn hiện có. Nội dung tiếp theo cần đề cương đã xác minh — chưa có trong ứng dụng.");
  return { ...r, today, defaultMinutes: minutes, isRestDay: planned === 0 };
}

function pickPractice(ctx: AppCtx, macro: MacroSkill, count: number, today: string): string[] {
  const cands = practiceCandidates(ctx, macro);
  const recent = new Set((ctx.db.prepare("SELECT exercise_id FROM attempts WHERE local_date >= ? AND exercise_id IS NOT NULL").all(addDays(today, -1)) as any[]).map((r) => r.exercise_id));
  const weakItems = new Set((ctx.db.prepare("SELECT item_id FROM mistakes WHERE status != 'resolved'").all() as any[]).map((r) => r.item_id));
  const scored = shuffle(cands, `${today}:${macro}`).map((e) => ({ e, s: (recent.has(e.id) ? -2 : 0) + (e.itemIds.some((i) => weakItems.has(i)) ? 2 : 0) }));
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, count).map((x) => x.e.id);
}

/** Bắt đầu (hoặc tiếp tục) buổi học hôm nay với số phút đã chọn. */
export function startSession(ctx: AppCtx, minutes: number): SessionRow {
  const profile = requireProfile(ctx);
  const today = localDate(ctx.now(), profile.timezone);
  const existing = currentSession(ctx, today);
  if (existing) return existing;
  const plan = planToday(ctx, minutes);
  const blocks: SessionBlock[] = plan.blocks.map((b) => {
    if (b.kind === "review") return { ...b, cardIds: reviewQueue(ctx, { limit: b.reviewLimit }).cards.map((c) => c.cardId) };
    if (b.kind === "practice") return { ...b, exerciseIds: pickPractice(ctx, b.macro!, b.exerciseCount ?? 4, today) };
    return b;
  });
  const id = newId();
  const now = ctx.now().toISOString();
  ctx.db
    .prepare("INSERT INTO study_sessions (id, local_date, mode, planned_minutes, status, blocks, cursor, started_at) VALUES (?, ?, ?, ?, 'in_progress', ?, ?, ?)")
    .run(id, today, String(minutes), minutes, json(blocks), json({ blockIndex: 0, itemIndex: 0 }), now);
  return getSession(ctx, id)!;
}

/** Gọi trong transaction nộp bài. Cursor chỉ tiến, không lùi. */
export function advanceSessionCursor(ctx: AppCtx, sessionId: string, pos: { blockIndex: number; itemIndex: number }, at: string) {
  const s = getSession(ctx, sessionId);
  if (!s || s.status === "completed") return;
  const block = s.blocks[pos.blockIndex];
  if (!block) return;
  // Block ôn tập kết thúc khi hết thẻ đến hạn (người học bấm "Sang phần tiếp"), không theo vị trí.
  if (block.kind === "review") {
    if (s.status === "planned") ctx.db.prepare("UPDATE study_sessions SET status = 'in_progress' WHERE id = ?").run(sessionId);
    return;
  }
  const len = block.kind === "practice" ? block.exerciseIds?.length ?? 0 : Infinity;
  let next = { blockIndex: pos.blockIndex, itemIndex: pos.itemIndex + 1 };
  if (next.itemIndex >= len) next = { blockIndex: pos.blockIndex + 1, itemIndex: 0 };
  const cur = s.cursor;
  if (next.blockIndex < cur.blockIndex || (next.blockIndex === cur.blockIndex && next.itemIndex <= cur.itemIndex)) return;
  const done = next.blockIndex >= s.blocks.length;
  ctx.db
    .prepare("UPDATE study_sessions SET cursor = ?, status = ?, ended_at = ? WHERE id = ?")
    .run(json(next), done ? "completed" : "in_progress", done ? at : null, sessionId);
}

/** Chuyển sang block kế tiếp (vd. bài học đã xong, hoặc bỏ qua phần còn lại của block). */
export function skipToNextBlock(ctx: AppCtx, sessionId: string, fromBlockIndex: number) {
  const s = getSession(ctx, sessionId);
  if (!s) throw new HttpError(404, "Không tìm thấy buổi học");
  if (s.cursor.blockIndex !== fromBlockIndex) return s;
  const next = { blockIndex: fromBlockIndex + 1, itemIndex: 0 };
  const done = next.blockIndex >= s.blocks.length;
  ctx.db.prepare("UPDATE study_sessions SET cursor = ?, status = ?, ended_at = ? WHERE id = ?").run(json(next), done ? "completed" : "in_progress", done ? ctx.now().toISOString() : null, sessionId);
  return getSession(ctx, sessionId)!;
}

export function finishSession(ctx: AppCtx, sessionId: string) {
  ctx.db.prepare("UPDATE study_sessions SET status = 'completed', ended_at = COALESCE(ended_at, ?) WHERE id = ?").run(ctx.now().toISOString(), sessionId);
  return getSession(ctx, sessionId);
}

/** Thời gian học có tương tác: client gửi heartbeat ≤ 30 giây mỗi lần. */
export function recordActivity(ctx: AppCtx, seconds: number, sessionId?: string | null) {
  const s = Math.max(0, Math.min(30, Math.round(seconds)));
  if (!s) return;
  const p = getProfile(ctx);
  const today = localDate(ctx.now(), p?.timezone ?? "Asia/Ho_Chi_Minh");
  tx(ctx.db, () => {
    ctx.db.prepare("INSERT INTO study_time (local_date, seconds) VALUES (?, ?) ON CONFLICT(local_date) DO UPDATE SET seconds = seconds + excluded.seconds").run(today, s);
    if (sessionId) ctx.db.prepare("UPDATE study_sessions SET active_seconds = active_seconds + ? WHERE id = ?").run(s, sessionId);
  });
}

/** Phần dữ liệu cho client: block hiện tại + item cụ thể. */
export function sessionView(ctx: AppCtx, s: SessionRow) {
  const blocks = s.blocks.map((b, i) => {
    const base = { index: i, kind: b.kind, macro: b.macro ?? null, plannedMinutes: b.plannedMinutes, reasonVi: b.reasonVi, lessonId: b.lessonId ?? null };
    if (b.kind === "review") {
      const still = new Set(dueCards(ctx).map((c) => c.id));
      return { ...base, cardIds: b.cardIds ?? [], total: b.cardIds?.length ?? 0, remainingDue: (b.cardIds ?? []).filter((id) => still.has(id)).length };
    }
    if (b.kind === "practice") return { ...base, total: b.exerciseIds?.length ?? 0, exercises: (b.exerciseIds ?? []).map((id) => publicExercise(ctx.content.exercises.get(id)!)) };
    return { ...base, total: 1 };
  });
  return { ...s, blocks };
}

export function sessionSummary(ctx: AppCtx, sessionId: string) {
  const s = getSession(ctx, sessionId);
  if (!s) throw new HttpError(404, "Không tìm thấy buổi học");
  const attempts = ctx.db.prepare("SELECT * FROM attempts WHERE session_id = ? OR (local_date = ? AND session_id IS NULL)").all(sessionId, s.localDate) as any[];
  const graded = attempts.filter((a) => a.is_correct !== null);
  const correct = graded.filter((a) => a.is_correct === 1).length;
  const items = new Set<string>();
  const wrongItems = new Set<string>();
  for (const a of attempts) {
    for (const i of parse<string[]>(a.item_ids)) {
      items.add(i);
      if (a.is_correct === 0) wrongItems.add(i);
    }
  }
  const lessonsDone = lessonList(ctx).filter((l) => l.completedAt && l.completedAt.slice(0, 10) >= addDays(s.localDate, -1) && s.blocks.some((b) => b.lessonId === l.id && l.status === "completed"));
  const mistakes = (ctx.db.prepare("SELECT kind, item_id, detail_vi, occurrences FROM mistakes WHERE status != 'resolved' ORDER BY last_seen_at DESC LIMIT 8").all() as any[]).map((m) => ({
    kind: m.kind, itemId: m.item_id, detailVi: m.detail_vi, occurrences: m.occurrences,
  }));
  const weak = [...wrongItems].map((id) => ({ id, label: labelOf(ctx, id), mastery: masteryOf(ctx, id) }));
  const profile = requireProfile(ctx);
  const tomorrow = addDays(s.localDate, 1);
  const dueTomorrow = (ctx.db.prepare("SELECT COUNT(*) AS n FROM review_cards WHERE suspended = 0 AND due_at < ?").get(startOfLocalDay(addDays(tomorrow, 1), profile.timezone).toISOString()) as any).n;
  const nl = nextLesson(ctx);
  // câu kiểm tra nhanh: biến thể chưa gặp (đổi phương án nhiễu) cho một mục yếu, nếu có
  let quickCheck = null as null | { exerciseId: string; exercise: ReturnType<typeof publicExercise> };
  const weakWord = [...wrongItems].find((i) => i.startsWith("word:"));
  if (weakWord) {
    const exit = ctx.content.exercises.get(`ex:auto:meaning:${weakWord}:exit`) ?? ctx.content.exercises.get(`ex:auto:meaning:${weakWord}`);
    if (exit) quickCheck = { exerciseId: exit.id, exercise: publicExercise(exit) };
  }
  void profile;
  return {
    session: { id: s.id, localDate: s.localDate, plannedMinutes: s.plannedMinutes, activeMinutes: Math.round(s.activeSeconds / 60), status: s.status },
    attempts: { total: attempts.length, graded: graded.length, correct },
    learned: lessonsDone.map((l) => ({ id: l.id, titleVi: l.titleVi })),
    itemsPracticed: items.size,
    weak,
    mistakes,
    next: { dueTomorrow, nextLesson: nl ? { id: nl.id, titleVi: nl.titleVi } : null, tomorrow },
    quickCheck,
  };
}

export function labelOf(ctx: AppCtx, itemId: string): string {
  const w = ctx.content.words.get(itemId);
  if (w) return `${w.simplified} (${w.pinyin}) — ${w.meaningsVi[0]}`;
  const c = ctx.content.characters.get(itemId);
  if (c) return `${c.hanzi} (${c.readings[0].pinyin}) — ${c.meaningsVi[0]}`;
  if (itemId.startsWith("tone:")) {
    const [a, b] = itemId.slice(5).split(">");
    return `Nhầm thanh ${a} → ${b}`;
  }
  const ex = ctx.content.exercises.get(itemId);
  if (ex) return `Bài ${ex.lessonId?.replace("lesson:d", "ngày ")}`;
  return itemId;
}

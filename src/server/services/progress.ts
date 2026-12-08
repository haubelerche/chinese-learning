import type { AppCtx } from "../context";
import { parse } from "../db/sqlite";
import { computeMetrics } from "@/domain/metrics/metrics";
import { forecast } from "@/domain/planning/plan";
import { addDays, localDate, weekStart } from "@/lib/time";
import { requireProfile, getActivePlan, listPlans, updateProfile } from "./profile";
import { allMastery } from "./mastery";
import { lessonList } from "./lessons";
import { labelOf } from "./sessions";
import { RULES } from "@/domain/rules";

export function dashboard(ctx: AppCtx) {
  const profile = requireProfile(ctx);
  const now = ctx.now();
  const today = localDate(now, profile.timezone);
  const plan = getActivePlan(ctx);
  const studyTimeByDate = Object.fromEntries((ctx.db.prepare("SELECT local_date, seconds FROM study_time").all() as any[]).map((r) => [r.local_date, r.seconds]));
  const attempts = (ctx.db.prepare("SELECT item_ids, target_skill, macro_skill, pool, is_correct, local_date, duration_ms FROM attempts").all() as any[]).map((a) => ({
    itemIds: parse<string[]>(a.item_ids), targetSkill: a.target_skill, macroSkill: a.macro_skill, pool: a.pool,
    isCorrect: a.is_correct == null ? null : !!a.is_correct, localDate: a.local_date, durationMs: a.duration_ms,
  }));
  const events = (ctx.db.prepare("SELECT e.rating, e.before_state, e.elapsed_days, c.skill FROM review_events e JOIN review_cards c ON c.id = e.card_id").all() as any[]).map((e) => ({
    rating: e.rating, beforeState: e.before_state, elapsedDays: e.elapsed_days, skill: e.skill,
  }));
  const cardsDue = (ctx.db.prepare("SELECT due_at FROM review_cards WHERE suspended = 0").all() as any[]).map((c) => ({ dueLocalDate: localDate(new Date(c.due_at), profile.timezone) }));
  const mistakesOpen = (ctx.db.prepare("SELECT kind, item_id, detail_vi, occurrences, last_seen_at, status FROM mistakes WHERE status != 'resolved'").all() as any[]).map((m) => ({
    kind: m.kind, itemId: m.item_id, detailVi: m.detail_vi, occurrences: m.occurrences, lastSeenAt: m.last_seen_at, status: m.status,
  }));
  const ws = weekStart(today);
  const lessons = lessonList(ctx);
  const lessonsThisWeek = lessons.filter((l) => l.completedAt && localDate(new Date(l.completedAt), profile.timezone) >= ws).length;
  const plannedLessonsPerWeek = plan?.data.studyDaysPerWeek ?? 6;
  const m = computeMetrics({
    today, studyTimeByDate, attempts, mastery: allMastery(ctx), events, cardsDue, mistakesOpen,
    weeklyMinutesTarget: plan?.data.weeklyMinutesTarget ?? 0, weekStart: ws, lessonsCompletedThisWeek: lessonsThisWeek, plannedLessonsPerWeek,
    curriculum: null,
  });
  return {
    ...m,
    mistakes: m.mistakes.map((x) => ({ ...x, label: labelOf(ctx, x.itemId) })),
    lessons: { completed: lessons.filter((l) => l.status === "completed").length, total: lessons.length },
    contentScope: ctx.content.meta.scope,
    totals: { chars: ctx.content.characters.size, words: ctx.content.words.size },
  };
}

export function planView(ctx: AppCtx) {
  const profile = requireProfile(ctx);
  const now = ctx.now();
  const today = localDate(now, profile.timezone);
  const plan = getActivePlan(ctx)!;
  const lessons = lessonList(ctx);
  const remaining = lessons.filter((l) => l.status !== "completed").length;
  // tuần đã kết thúc gần nhất (tối đa 4)
  const thisWeek = weekStart(today);
  const weeks = [4, 3, 2, 1].map((k) => {
    const ws = addDays(thisWeek, -7 * k);
    const we = addDays(ws, 7);
    const sec = (ctx.db.prepare("SELECT COALESCE(SUM(seconds),0) AS s FROM study_time WHERE local_date >= ? AND local_date < ?").get(ws, we) as any).s;
    const done = lessons.filter((l) => l.completedAt && localDate(new Date(l.completedAt), profile.timezone) >= ws && localDate(new Date(l.completedAt), profile.timezone) < we).length;
    return { weekStart: ws, minutes: Math.round(sec / 60), lessonsCompleted: done };
  }).filter((w) => w.weekStart >= weekStart(profile.startDate));
  // tuần hiện tại cũng tính nếu chưa có tuần nào kết thúc
  if (!weeks.length) {
    const sec = (ctx.db.prepare("SELECT COALESCE(SUM(seconds),0) AS s FROM study_time WHERE local_date >= ?").get(thisWeek) as any).s;
    const done = lessons.filter((l) => l.completedAt && localDate(new Date(l.completedAt), profile.timezone) >= thisWeek).length;
    if (sec > 0 || done > 0) weeks.push({ weekStart: thisWeek, minutes: Math.round(sec / 60), lessonsCompleted: done });
  }
  const delayed = ctx.db.prepare("SELECT SUM(CASE WHEN rating != 1 THEN 1 ELSE 0 END) AS c, COUNT(*) AS n FROM review_events WHERE before_state = 2 AND elapsed_days >= 1").get() as any;
  const p1 = plan.data.phases[0];
  const fc = forecast({
    today, weeklyMinutesTarget: plan.data.weeklyMinutesTarget, weeks, lessonsRemaining: remaining, lessonsTotal: lessons.length,
    plannedLessonsPerWeek: plan.data.studyDaysPerWeek, starterPhaseEnd: p1.endDate, delayedRetention: { correct: delayed.c ?? 0, total: delayed.n ?? 0 },
  });
  // phase gate nhập môn (quy tắc sản phẩm)
  const gate = RULES.phaseGate.starter;
  const assess = ctx.db.prepare("SELECT SUM(is_correct) AS c, COUNT(*) AS n FROM attempts WHERE pool = 'assessment' AND is_correct IS NOT NULL").get() as any;
  const completed = lessons.filter((l) => l.status === "completed").length;
  const acc = assess.n ? assess.c / assess.n : null;
  return {
    profile: { startDate: profile.startDate, targetDate: profile.targetDate, availability: profile.availability, goal: profile.goal },
    plan,
    history: listPlans(ctx).map((p) => ({ version: p.version, createdAt: p.createdAt, reason: p.reason, isActive: p.isActive, weeklyMinutesTarget: p.data.weeklyMinutesTarget })),
    lessons,
    forecast: fc,
    weeks,
    phaseGate: {
      ruleId: `${gate.id}.${gate.version}`, descriptionVi: gate.descriptionVi,
      lessonsCompleted: completed, lessonsRequired: gate.minLessonsCompleted,
      assessment: { correct: assess.c ?? 0, total: assess.n ?? 0, accuracy: acc, required: gate.minAssessmentAccuracy, minSample: gate.minAssessmentSample },
      passed: completed >= gate.minLessonsCompleted && assess.n >= gate.minAssessmentSample && acc != null && acc >= gate.minAssessmentAccuracy,
    },
    curriculum: { status: "not_imported", messageVi: "Chưa nhập đề cương HSK đã xác minh. Lộ trình sau giai đoạn nhập môn chưa có nội dung." },
  };
}

/** Áp dụng một lựa chọn điều chỉnh do NGƯỜI HỌC chọn. */
export function applyPlanOption(ctx: AppCtx, option: string, payload: { weeklyExtraMinutes?: number; newTargetDate?: string }) {
  const p = requireProfile(ctx);
  if (option === "increase_time") {
    const extra = Math.max(0, Math.min(600, payload.weeklyExtraMinutes ?? 0));
    const days = Object.entries(p.availability).filter(([, v]) => v > 0);
    const per = days.length ? Math.ceil(extra / days.length) : 0;
    const availability = Object.fromEntries(Object.entries(p.availability).map(([k, v]) => [k, v > 0 ? v + per : v])) as typeof p.availability;
    return updateProfile(ctx, { availability }, "weekly_review_increase_time");
  }
  if (option === "move_target") {
    if (!payload.newTargetDate) throw new Error("Thiếu ngày mục tiêu mới");
    return updateProfile(ctx, { targetDate: payload.newTargetDate }, "weekly_review_move_target");
  }
  // reduce_load: giữ mục tiêu; không thay đổi kế hoạch — chỉ ghi nhận
  return { profile: p, newPlanVersion: false };
}

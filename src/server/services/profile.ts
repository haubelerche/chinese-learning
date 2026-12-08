import { z } from "zod";
import type { AppCtx } from "../context";
import { tx, json, parse } from "../db/sqlite";
import { newId } from "@/lib/ids";
import { buildPlan, type StudyPlanData } from "@/domain/planning/plan";
import { isValidTimezone, localDate } from "@/lib/time";

const Minutes = z.number().int().min(0).max(600);
export const AvailabilitySchema = z.object({ mon: Minutes, tue: Minutes, wed: Minutes, thu: Minutes, fri: Minutes, sat: Minutes, sun: Minutes });

export const ProfileSchema = z.object({
  displayName: z.string().max(60).default(""),
  timezone: z.string().refine(isValidTimezone, "Múi giờ không hợp lệ"),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  goal: z.enum(["exam", "communication", "both"]),
  priorExperience: z.enum(["none", "some_pinyin", "some_hanzi", "studied_before"]),
  handwritingPriority: z.enum(["low", "balanced", "high"]),
  micAvailable: z.boolean(),
  aiBudget: z.object({ maxCallsPerDay: z.number().int().min(0).max(2000) }),
  availability: AvailabilitySchema,
  topics: z.array(z.string().max(40)).max(10).default([]),
  display: z.object({ hanziScale: z.number().min(0.8).max(1.6).default(1), showPinyin: z.enum(["always", "auto", "never"]).default("auto") }).default({ hanziScale: 1, showPinyin: "auto" }),
  selectedCurriculumVersionId: z.string().nullable().default(null),
});
export type Profile = z.infer<typeof ProfileSchema>;

export function getProfile(ctx: AppCtx): Profile | null {
  const row = ctx.db.prepare("SELECT data FROM user_profile WHERE id = 'me'").get() as { data: string } | undefined;
  return row ? ProfileSchema.parse(JSON.parse(row.data)) : null;
}

export function requireProfile(ctx: AppCtx): Profile {
  const p = getProfile(ctx);
  if (!p) throw new HttpError(409, "Chưa hoàn thành onboarding");
  return p;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface PlanRow {
  id: string;
  version: number;
  createdAt: string;
  reason: string;
  isActive: boolean;
  data: StudyPlanData;
}

export function getActivePlan(ctx: AppCtx): PlanRow | null {
  const r = ctx.db.prepare("SELECT * FROM study_plans WHERE is_active = 1").get() as any;
  return r ? { id: r.id, version: r.version, createdAt: r.created_at, reason: r.reason, isActive: true, data: parse(r.data) } : null;
}

export function listPlans(ctx: AppCtx): PlanRow[] {
  return (ctx.db.prepare("SELECT * FROM study_plans ORDER BY version").all() as any[]).map((r) => ({
    id: r.id, version: r.version, createdAt: r.created_at, reason: r.reason, isActive: !!r.is_active, data: parse(r.data),
  }));
}

function insertPlan(ctx: AppCtx, profile: Profile, reason: string) {
  const now = ctx.now().toISOString();
  const v = (ctx.db.prepare("SELECT COALESCE(MAX(version), 0) AS v FROM study_plans").get() as { v: number }).v + 1;
  ctx.db.prepare("UPDATE study_plans SET is_active = 0").run();
  ctx.db
    .prepare("INSERT INTO study_plans (id, version, created_at, reason, is_active, data) VALUES (?, ?, ?, ?, 1, ?)")
    .run(newId(), v, now, reason, json(buildPlan(profile)));
}

export function saveOnboarding(ctx: AppCtx, input: unknown): Profile {
  const p = ProfileSchema.parse(input);
  if (p.targetDate <= p.startDate) throw new HttpError(400, "Ngày mục tiêu phải sau ngày bắt đầu");
  return tx(ctx.db, () => {
    const now = ctx.now().toISOString();
    const exists = getProfile(ctx);
    if (exists) throw new HttpError(409, "Đã có hồ sơ. Dùng Cài đặt để thay đổi.");
    ctx.db.prepare("INSERT INTO user_profile (id, data, created_at, updated_at) VALUES ('me', ?, ?, ?)").run(json(p), now, now);
    insertPlan(ctx, p, "onboarding");
    return p;
  });
}

/** Cập nhật hồ sơ. Đổi thời gian học/ngày mục tiêu → tạo phiên bản kế hoạch mới, KHÔNG xóa lịch sử. */
export function updateProfile(ctx: AppCtx, patch: unknown, reason = "user_changed_settings"): { profile: Profile; newPlanVersion: boolean } {
  return tx(ctx.db, () => {
    const cur = requireProfile(ctx);
    const next = ProfileSchema.parse({ ...cur, ...(patch as object) });
    if (next.targetDate <= next.startDate) throw new HttpError(400, "Ngày mục tiêu phải sau ngày bắt đầu");
    ctx.db.prepare("UPDATE user_profile SET data = ?, updated_at = ? WHERE id = 'me'").run(json(next), ctx.now().toISOString());
    const planChanged =
      JSON.stringify(cur.availability) !== JSON.stringify(next.availability) ||
      cur.targetDate !== next.targetDate ||
      cur.startDate !== next.startDate ||
      cur.goal !== next.goal;
    if (planChanged) insertPlan(ctx, next, reason);
    return { profile: next, newPlanVersion: planChanged };
  });
}

export function todayLocal(ctx: AppCtx, profile?: Profile | null): string {
  const p = profile ?? getProfile(ctx);
  return localDate(ctx.now(), p?.timezone ?? "Asia/Ho_Chi_Minh");
}

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { buildContent, loadRawContent } from "@/content/build";
import { openDb } from "@/server/db/sqlite";
import { makeCtx, type AppCtx } from "@/server/context";
import type { LoadedContent } from "@/server/db/content-store";
import { saveOnboarding } from "@/server/services/profile";

let cached: LoadedContent | null = null;
export function content(): LoadedContent {
  if (cached) return cached;
  const raw = loadRawContent();
  const { bundle, issues } = buildContent(raw);
  if (!bundle) throw new Error(JSON.stringify(issues.filter((i) => i.level === "error")));
  cached = { ...bundle, sources: (raw.sources as any).sources, meta: { scope: "test", versionHash: bundle.versionHash } };
  return cached;
}

export class Clock {
  constructor(public t: Date) {}
  now = () => new Date(this.t);
  advanceDays(d: number) {
    this.t = new Date(this.t.getTime() + d * 86400000);
  }
  set(iso: string) {
    this.t = new Date(iso);
  }
}

export function tempDbFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cl-test-"));
  return path.join(dir, "learner.db");
}

export function newCtx(clock = new Clock(new Date("2026-03-02T01:00:00Z")), file = ":memory:"): { ctx: AppCtx; clock: Clock; file: string } {
  const db = openDb(file);
  const ctx = makeCtx(db, content(), clock.now);
  return { ctx, clock, file };
}

export const PROFILE = {
  displayName: "Test",
  timezone: "Asia/Ho_Chi_Minh",
  startDate: "2026-03-02",
  targetDate: "2028-03-02",
  goal: "both",
  priorExperience: "none",
  handwritingPriority: "balanced",
  micAvailable: false,
  aiBudget: { maxCallsPerDay: 100 },
  availability: { mon: 90, tue: 90, wed: 90, thu: 90, fri: 90, sat: 90, sun: 0 },
};

export function onboard(ctx: AppCtx) {
  return saveOnboarding(ctx, PROFILE);
}

export const uuid = () => randomUUID();

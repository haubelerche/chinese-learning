/** Xuất / nhập toàn bộ dữ liệu người học + backup tự động. Xem docs/DATA_MODEL.md §D. */
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { AppCtx } from "../context";
import { LEARNER_TABLES, SCHEMA_VERSION } from "../db/migrations";
import { tx, parse } from "../db/sqlite";
import { getScheduler, reviewCardState } from "@/domain/scheduling/fsrs";
import { RULES } from "@/domain/rules";
import { env } from "../env";
import { localDate } from "@/lib/time";

const JSON_COLUMNS: Record<string, string[]> = {
  user_profile: ["data"],
  study_plans: ["data"],
  study_sessions: ["blocks", "cursor", "summary"],
  attempts: ["item_ids", "response", "result"],
  review_cards: ["fsrs"],
  review_events: ["before", "after"],
  mistakes: ["example_attempt_ids"],
  assessments: ["exercise_ids", "result"],
  ai_interactions: ["input_refs", "parsed_output"],
};

export function exportAll(ctx: AppCtx) {
  const tables: Record<string, any[]> = {};
  for (const t of LEARNER_TABLES) {
    const rows = ctx.db.prepare(`SELECT * FROM ${t}`).all() as any[];
    tables[t] = rows.map((r) => {
      const o = { ...r };
      for (const c of JSON_COLUMNS[t] ?? []) if (o[c] != null) o[c] = parse(o[c]);
      return o;
    });
  }
  return {
    format: "chinese-learning-export",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: ctx.now().toISOString(),
    contentVersion: ctx.content.versionHash,
    note: "Bản ghi âm (file audio) không nằm trong file này.",
    tables,
  };
}

const ExportSchema = z.object({
  format: z.literal("chinese-learning-export"),
  schemaVersion: z.number().int(),
  exportedAt: z.string(),
  contentVersion: z.string().optional(),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});

export interface VerifyReport {
  ok: boolean;
  cardsChecked: number;
  eventsChecked: number;
  recomputed: number;
  problems: string[];
}

/** Kiểm tra: chuỗi ReviewEvent liên tục và phát lại bằng FSRS cho đúng trạng thái thẻ. */
export async function verifyReviewHistory(ctx: AppCtx): Promise<VerifyReport> {
  return verifyReviewHistorySync(ctx, await getScheduler());
}

export function verifyReviewHistorySync(ctx: AppCtx, s: Awaited<ReturnType<typeof getScheduler>>): VerifyReport {
  const problems: string[] = [];
  const cards = ctx.db.prepare("SELECT id, fsrs FROM review_cards").all() as any[];
  let eventsChecked = 0;
  let recomputed = 0;
  for (const c of cards) {
    const events = ctx.db.prepare("SELECT * FROM review_events WHERE card_id = ? ORDER BY reviewed_at, rowid").all(c.id) as any[];
    const fsrs = parse(c.fsrs);
    if (!events.length) {
      if (fsrs.reps !== 0) problems.push(`Thẻ ${c.id} có reps=${fsrs.reps} nhưng không có lịch sử ôn`);
      continue;
    }
    let prevAfter: any = null;
    for (const e of events) {
      eventsChecked++;
      const before = parse(e.before);
      const after = parse(e.after);
      if (prevAfter && JSON.stringify(prevAfter) !== JSON.stringify(before)) problems.push(`Thẻ ${c.id}: lịch sử ôn bị đứt tại ${e.reviewed_at}`);
      if (e.scheduler_version === RULES.scheduler.version) {
        const re = reviewCardState(s, before, e.rating, new Date(e.reviewed_at)).after;
        recomputed++;
        if (JSON.stringify(re) !== JSON.stringify(after)) problems.push(`Thẻ ${c.id}: phát lại FSRS không khớp tại ${e.reviewed_at}`);
      }
      prevAfter = after;
    }
    if (JSON.stringify(prevAfter) !== JSON.stringify(fsrs)) problems.push(`Thẻ ${c.id}: trạng thái hiện tại khác kết quả sự kiện cuối`);
  }
  return { ok: problems.length === 0, cardsChecked: cards.length, eventsChecked, recomputed, problems: problems.slice(0, 20) };
}

export function backupNow(ctx: AppCtx, label = "auto"): string | null {
  const dir = path.join(env().dataDir, "backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = ctx.now().toISOString().replace(/[:.]/g, "-");
  const file = path.join(dir, `learner-${label}-${stamp}.db`);
  ctx.db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  // giữ 14 bản gần nhất mỗi loại
  const files = fs.readdirSync(dir).filter((f) => f.startsWith(`learner-${label}-`)).sort();
  for (const f of files.slice(0, Math.max(0, files.length - 14))) fs.rmSync(path.join(dir, f));
  return file;
}

/** Backup tự động một lần mỗi ngày (gọi khi có request). */
export function dailyBackup(ctx: AppCtx) {
  try {
    const dir = path.join(env().dataDir, "backups");
    const today = localDate(ctx.now(), "Asia/Ho_Chi_Minh");
    const marker = path.join(dir, `.last-auto-${today}`);
    if (fs.existsSync(marker)) return;
    const has = (ctx.db.prepare("SELECT COUNT(*) AS n FROM attempts").get() as any).n > 0;
    if (!has) return;
    backupNow(ctx, "auto");
    for (const f of fs.readdirSync(dir).filter((x) => x.startsWith(".last-auto-"))) fs.rmSync(path.join(dir, f));
    fs.writeFileSync(marker, "");
  } catch {
    /* backup lỗi không được làm hỏng request */
  }
}

export async function importAll(ctx: AppCtx, raw: unknown, opts: { backup?: boolean } = { backup: true }) {
  const data = ExportSchema.parse(raw);
  if (data.schemaVersion > SCHEMA_VERSION) throw new Error(`File xuất từ phiên bản mới hơn (schema ${data.schemaVersion}).`);
  if (opts.backup !== false) {
    try {
      backupNow(ctx, "before-import");
    } catch {
      /* môi trường test :memory: */
    }
  }
  const s = await getScheduler();
  return tx(ctx.db, () => {
    for (const t of [...LEARNER_TABLES].reverse()) ctx.db.prepare(`DELETE FROM ${t}`).run();
    for (const t of LEARNER_TABLES) {
      for (const row of data.tables[t] ?? []) {
        const cols = Object.keys(row);
        const vals = cols.map((c) => {
          const v = row[c];
          if ((JSON_COLUMNS[t] ?? []).includes(c) && v != null) return JSON.stringify(v);
          return v as never;
        });
        ctx.db.prepare(`INSERT INTO ${t} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).run(...vals);
      }
    }
    // kiểm tra trong cùng transaction: lệch → ném lỗi → rollback, dữ liệu cũ giữ nguyên
    const report = verifyReviewHistorySync(ctx, s);
    if (!report.ok) throw Object.assign(new Error("Dữ liệu nhập không nhất quán: " + report.problems.join("; ")), { report });
    return report;
  });
}

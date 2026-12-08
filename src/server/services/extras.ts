/** Đọc (bài đọc từ câu đã học), luyện tự do, thêm từ vào ôn, ghi âm, xóa dữ liệu. */
import fs from "node:fs";
import path from "node:path";
import type { AppCtx } from "../context";
import { newId } from "@/lib/ids";
import { localDate } from "@/lib/time";
import { segment } from "@/lib/zh";
import { tx } from "../db/sqlite";
import { LEARNER_TABLES } from "../db/migrations";
import { env } from "../env";
import { lessonList, publicExercise } from "./lessons";
import { getScheduler, newCardState } from "@/domain/scheduling/fsrs";
import { cardTypesFor, CARD_SKILL } from "./cards";
import { requireProfile, HttpError } from "./profile";
import { json } from "../db/sqlite";
import { shuffle } from "@/lib/random";
import type { MacroSkill } from "@/content/schema";

export function readingPassages(ctx: AppCtx) {
  const lessons = lessonList(ctx);
  const done = new Set(lessons.filter((l) => l.status === "completed" || l.status === "in_progress").map((l) => l.id));
  const dict = new Set<string>([...[...ctx.content.words.values()].map((w) => w.simplified), ...[...ctx.content.characters.values()].map((c) => c.hanzi)]);
  const passages = ctx.content.lessons
    .filter((l) => done.has(l.id))
    .map((l) => {
      const sents = [...ctx.content.sentences.values()].filter((s) => s.lessonId === l.id);
      if (!sents.length) return null;
      return {
        id: `passage:${l.id}`,
        lessonId: l.id,
        day: l.day,
        titleVi: `Ngày ${l.day}: ${l.titleVi}`,
        level: l.day <= 6 ? "Pinyin hỗ trợ" : "Giảm Pinyin",
        sentences: sents.map((s) => ({
          id: s.id, vi: s.vi, pinyin: s.pinyin,
          tokens: tokenize(s.zh, dict).map((t) => {
            const w = ctx.content.words.get(`word:${t.text}`);
            const c = !w && [...t.text].length === 1 ? ctx.content.characters.get(`char:${t.text}`) : undefined;
            const g = s.glossedNewWords.find((x) => x.zh === t.text);
            return { ...t, itemId: w?.id ?? c?.id ?? null, pinyin: w?.pinyin ?? c?.readings[0].pinyin ?? g?.pinyin ?? null, meaningVi: w?.meaningsVi[0] ?? c?.meaningsVi[0] ?? g?.vi ?? null };
          }),
        })),
      };
    })
    .filter(Boolean);
  const questions = [...ctx.content.exercises.values()]
    .filter((e) => e.type === "reading_comprehension" && e.pool === "practice" && e.lessonId && done.has(e.lessonId))
    .map(publicExercise);
  const stats = ctx.db.prepare("SELECT kind, COUNT(*) AS n FROM reading_events GROUP BY kind").all() as any[];
  return { passages, questions, stats: Object.fromEntries(stats.map((s) => [s.kind, s.n])) };
}

function tokenize(zh: string, dict: Set<string>) {
  // giữ dấu câu để hiển thị
  const out: { text: string; isWord: boolean }[] = [];
  let buf = "";
  for (const ch of zh) {
    if (/\p{Script=Han}/u.test(ch)) buf += ch;
    else {
      if (buf) out.push(...segment(buf, dict).map((t) => ({ text: t.token, isWord: true })));
      buf = "";
      out.push({ text: ch, isWord: false });
    }
  }
  if (buf) out.push(...segment(buf, dict).map((t) => ({ text: t.token, isWord: true })));
  return out;
}

export function logReadingEvent(ctx: AppCtx, passageId: string, kind: "lookup" | "pinyin_on" | "read_sentence", itemId?: string | null) {
  const p = requireProfile(ctx);
  ctx.db.prepare("INSERT INTO reading_events (id, local_date, passage_id, item_id, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(newId(), localDate(ctx.now(), p.timezone), passageId, itemId ?? null, kind, ctx.now().toISOString());
}

/** Thêm một từ/chữ vào ôn tập ngay (vd. bấm từ trong bài đọc). Idempotent. */
export async function addItemToReview(ctx: AppCtx, itemId: string) {
  const p = requireProfile(ctx);
  if (!ctx.content.words.has(itemId) && !ctx.content.characters.has(itemId)) throw new HttpError(404, "Không có mục này");
  const s = await getScheduler();
  const now = ctx.now();
  let created = 0;
  for (const t of cardTypesFor(ctx, itemId, p)) {
    const st = newCardState(s, now, now);
    const r = ctx.db
      .prepare("INSERT OR IGNORE INTO review_cards (id, item_id, skill, card_type, fsrs, due_at, state, reps, lapses, suspended, source_lesson_id, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, 0, NULL, ?)")
      .run(newId(), itemId, CARD_SKILL[t], t, json(st), now.toISOString(), now.toISOString());
    created += Number(r.changes);
  }
  return { created };
}

export function freePractice(ctx: AppCtx, macro: MacroSkill, count: number) {
  const done = new Set(lessonList(ctx).filter((l) => l.status === "completed").map((l) => l.id));
  const types: Record<MacroSkill, string[]> = {
    listening: ["word_listening", "tone_identify", "pinyin_choose"],
    speaking: ["shadowing"],
    reading: ["cloze", "translate_choose", "reading_comprehension", "word_meaning"],
    writing: ["sentence_order", "free_sentence", "stroke"],
  };
  const list = [...ctx.content.exercises.values()].filter((e) => e.pool === "practice" && e.lessonId && done.has(e.lessonId) && types[macro].includes(e.type) && !e.id.endsWith(":exit"));
  return shuffle(list, `${ctx.now().toISOString().slice(0, 13)}:${macro}`).slice(0, count).map(publicExercise);
}

// ---- ghi âm
const recDir = () => path.join(env().dataDir, "recordings");

export function saveRecording(ctx: AppCtx, data: Buffer, mime: string, exerciseId: string | null) {
  if (data.length > 10 * 1024 * 1024) throw new HttpError(413, "Bản ghi quá lớn");
  fs.mkdirSync(recDir(), { recursive: true });
  const id = newId();
  const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
  const file = path.join(recDir(), `${id}.${ext}`);
  fs.writeFileSync(file, data);
  ctx.db.prepare("INSERT INTO recordings (id, attempt_id, exercise_id, file_path, mime, duration_ms, created_at) VALUES (?, NULL, ?, ?, ?, NULL, ?)").run(id, exerciseId, file, mime, ctx.now().toISOString());
  return { id };
}

export function listRecordings(ctx: AppCtx) {
  return ctx.db.prepare("SELECT id, exercise_id, mime, created_at FROM recordings WHERE deleted_at IS NULL ORDER BY created_at DESC").all();
}

export function readRecording(ctx: AppCtx, id: string) {
  const r = ctx.db.prepare("SELECT file_path, mime FROM recordings WHERE id = ? AND deleted_at IS NULL").get(id) as any;
  if (!r || !fs.existsSync(r.file_path)) throw new HttpError(404, "Không có bản ghi");
  return { data: fs.readFileSync(r.file_path), mime: r.mime as string };
}

export function deleteRecording(ctx: AppCtx, id: string | "all") {
  const rows = (id === "all" ? ctx.db.prepare("SELECT id, file_path FROM recordings WHERE deleted_at IS NULL").all() : ctx.db.prepare("SELECT id, file_path FROM recordings WHERE id = ?").all(id)) as any[];
  for (const r of rows) {
    try {
      fs.rmSync(r.file_path, { force: true });
    } catch {
      /* đã xóa */
    }
    ctx.db.prepare("UPDATE recordings SET deleted_at = ? WHERE id = ?").run(ctx.now().toISOString(), r.id);
  }
  return { deleted: rows.length };
}

/** Xóa TOÀN BỘ dữ liệu người học (sau khi tự backup). */
export function wipeLearnerData(ctx: AppCtx) {
  deleteRecording(ctx, "all");
  tx(ctx.db, () => {
    for (const t of [...LEARNER_TABLES].reverse()) ctx.db.prepare(`DELETE FROM ${t}`).run();
  });
}

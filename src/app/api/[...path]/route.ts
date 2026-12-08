/** Bộ định tuyến API duy nhất. Mọi truy cập DB/AI chỉ diễn ra ở server. */
import fs from "node:fs";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { getCtx, ContentMissingError, type AppCtx } from "@/server/context";
import { HttpError, getProfile, saveOnboarding, updateProfile, getActivePlan } from "@/server/services/profile";
import { planToday, startSession, currentSession, getSession, sessionView, skipToNextBlock, finishSession, sessionSummary, recordActivity } from "@/server/services/sessions";
import { lessonList, getLessonView, setLessonStep, completeLesson, lessonSummary } from "@/server/services/lessons";
import { submitAttempt } from "@/server/services/attempts";
import { reviewQueue } from "@/server/services/review";
import { hanziList, notebookList, hanziDetail, saveUserMnemonic, wordDetail } from "@/server/services/hanzi";
import { dashboard, planView, applyPlanOption } from "@/server/services/progress";
import { exportAll, importAll, dailyBackup, backupNow, verifyReviewHistory } from "@/server/services/backup";
import { readingPassages, logReadingEvent, addItemToReview, freePractice, saveRecording, listRecordings, readRecording, deleteRecording, wipeLearnerData } from "@/server/services/extras";
import { getLlm } from "@/server/ai/llm";
import { tutorChat, exerciseHint, writingFeedback, suggestMnemonic, dialogueTurn, SCENARIOS } from "@/server/ai/tutor";
import { DEMO_SAMPLES } from "@/server/ai/demo-samples";
import { env } from "@/server/env";
import { localDate } from "@/lib/time";

export const runtime = "nodejs";
const STROKE_DIR = process.env.HANZI_WRITER_DATA_DIR ?? "node_modules/hanzi-writer-data";
export const dynamic = "force-dynamic";

type Handler = (ctx: AppCtx, req: NextRequest, p: Record<string, string>) => Promise<unknown> | unknown;
type Route = { method: string; pattern: string; handler: Handler };

const body = async (req: NextRequest) => {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Body JSON không hợp lệ");
  }
};
const q = (req: NextRequest, k: string) => req.nextUrl.searchParams.get(k);

const routes: Route[] = [
  // ---- hồ sơ & kế hoạch
  { method: "GET", pattern: "profile", handler: (c) => ({ profile: getProfile(c), plan: getActivePlan(c) }) },
  { method: "POST", pattern: "profile", handler: async (c, r) => ({ profile: saveOnboarding(c, await body(r)) }) },
  { method: "PUT", pattern: "profile", handler: async (c, r) => updateProfile(c, await body(r)) },
  { method: "GET", pattern: "plan", handler: (c) => planView(c) },
  { method: "POST", pattern: "plan/adjust", handler: async (c, r) => { const b = await body(r); return applyPlanOption(c, b.option, b); } },

  // ---- hôm nay & buổi học
  { method: "GET", pattern: "today", handler: (c, r) => {
      const m = q(r, "minutes");
      const plan = planToday(c, m ? Number(m) : undefined);
      const cur = currentSession(c, plan.today);
      return { plan, session: cur ? sessionView(c, cur) : null };
    } },
  { method: "POST", pattern: "sessions", handler: async (c, r) => { const b = await body(r); return sessionView(c, startSession(c, Math.max(5, Math.min(240, Number(b.minutes) || 30)))); } },
  { method: "GET", pattern: "sessions/:id", handler: (c, _r, p) => { const s = getSession(c, p.id); if (!s) throw new HttpError(404, "Không tìm thấy buổi học"); return sessionView(c, s); } },
  { method: "POST", pattern: "sessions/:id/skip", handler: async (c, r, p) => sessionView(c, skipToNextBlock(c, p.id, Number((await body(r)).fromBlockIndex))) },
  { method: "POST", pattern: "sessions/:id/finish", handler: (c, _r, p) => finishSession(c, p.id) },
  { method: "GET", pattern: "sessions/:id/summary", handler: (c, _r, p) => sessionSummary(c, p.id) },
  { method: "POST", pattern: "activity", handler: async (c, r) => { const b = await body(r); recordActivity(c, Number(b.seconds) || 0, b.sessionId ?? null); return { ok: true }; } },

  // ---- bài học
  { method: "GET", pattern: "lessons", handler: (c) => ({ lessons: lessonList(c), scope: c.content.meta.scope }) },
  { method: "GET", pattern: "lessons/:id", handler: (c, _r, p) => getLessonView(c, p.id) },
  { method: "POST", pattern: "lessons/:id/step", handler: async (c, r, p) => setLessonStep(c, p.id, Number((await body(r)).stepIndex)) },
  { method: "POST", pattern: "lessons/:id/complete", handler: (c, _r, p) => completeLesson(c, p.id) },
  { method: "GET", pattern: "lessons/:id/summary", handler: (c, _r, p) => lessonSummary(c, p.id) },

  // ---- bài làm & ôn tập
  { method: "POST", pattern: "attempts", handler: async (c, r) => submitAttempt(c, await body(r)) },
  { method: "GET", pattern: "review/queue", handler: (c, r) => {
      const ids = q(r, "cardIds");
      return reviewQueue(c, { limit: Number(q(r, "limit")) || 50, onlyCardIds: ids ? ids.split(",") : undefined });
    } },
  { method: "POST", pattern: "cards/add", handler: async (c, r) => addItemToReview(c, String((await body(r)).itemId)) },
  { method: "GET", pattern: "practice", handler: (c, r) => ({ exercises: freePractice(c, (q(r, "macro") ?? "listening") as never, Math.min(30, Number(q(r, "count")) || 8)) }) },

  // ---- Hán tự, từ, đọc
  { method: "GET", pattern: "notebook", handler: (c) => notebookList(c) },
  { method: "GET", pattern: "hanzi", handler: (c) => ({ items: hanziList(c) }) },
  { method: "GET", pattern: "hanzi/:char", handler: (c, _r, p) => hanziDetail(c, p.char) },
  { method: "PUT", pattern: "hanzi/:char/mnemonic", handler: async (c, r, p) => { const b = await body(r); return { mnemonic: saveUserMnemonic(c, p.char, String(b.textVi ?? ""), b.author === "ai" ? "ai" : "user") }; } },
  { method: "GET", pattern: "words/:w", handler: (c, _r, p) => wordDetail(c, p.w) },
  { method: "GET", pattern: "strokes/:char", handler: (_c, _r, p) => {
      const ch = [...p.char][0];
      if (!ch || !/\p{Script=Han}/u.test(ch)) throw new HttpError(400, "Không phải chữ Hán");
      const file = path.join(/* turbopackIgnore: true */ process.cwd(), STROKE_DIR, `${ch}.json`);
      if (!fs.existsSync(file)) throw new HttpError(404, "Không có dữ liệu nét cho chữ này");
      return JSON.parse(fs.readFileSync(file, "utf8"));
    } },
  { method: "GET", pattern: "reading", handler: (c) => readingPassages(c) },
  { method: "POST", pattern: "reading/event", handler: async (c, r) => { const b = await body(r); logReadingEvent(c, String(b.passageId), b.kind, b.itemId); return { ok: true }; } },

  // ---- tiến trình, nguồn, xuất nhập
  { method: "GET", pattern: "progress", handler: (c) => dashboard(c) },
  { method: "GET", pattern: "sources", handler: (c) => ({ sources: c.content.sources, scope: c.content.meta.scope, contentVersion: c.content.versionHash, importedAt: c.content.meta.importedAt }) },
  { method: "GET", pattern: "export", handler: (c) => exportAll(c) },
  { method: "POST", pattern: "import", handler: async (c, r) => importAll(c, await body(r)) },
  { method: "POST", pattern: "backup", handler: (c) => ({ file: backupNow(c, "manual") }) },
  { method: "GET", pattern: "verify", handler: (c) => verifyReviewHistory(c) },
  { method: "POST", pattern: "data/wipe", handler: async (c, r) => {
      const b = await body(r);
      if (b.confirm !== "XOA") throw new HttpError(400, "Gõ XOA để xác nhận");
      const file = backupNow(c, "before-wipe");
      wipeLearnerData(c);
      return { ok: true, backup: file };
    } },

  // ---- ghi âm
  { method: "GET", pattern: "recordings", handler: (c) => ({ recordings: listRecordings(c) }) },
  { method: "POST", pattern: "recordings", handler: async (c, r) => saveRecording(c, Buffer.from(await r.arrayBuffer()), r.headers.get("content-type") ?? "audio/webm", q(r, "exerciseId")) },
  { method: "DELETE", pattern: "recordings", handler: (c) => deleteRecording(c, "all") },
  { method: "DELETE", pattern: "recordings/:id", handler: (c, _r, p) => deleteRecording(c, p.id) },

  // ---- AI (tùy chọn; lỗi AI không ảnh hưởng tiến trình)
  { method: "GET", pattern: "ai/status", handler: async (c) => {
      const llm = getLlm(DEMO_SAMPLES);
      const st = await llm.status();
      const e = env();
      const p = getProfile(c);
      const today = localDate(c.now(), p?.timezone ?? "Asia/Ho_Chi_Minh");
      const used = (c.db.prepare("SELECT calls FROM ai_usage WHERE local_date = ?").get(today) as any)?.calls ?? 0;
      return {
        llm: { ...st, adapter: llm.id, demo: llm.isDemo, numCtx: e.llmNumCtx },
        budget: { used, limit: Math.min(p?.aiBudget.maxCallsPerDay ?? e.llmMaxCallsPerDay, e.llmMaxCallsPerDay) },
        tts: { provider: e.ttsProvider, noteVi: "Giọng đọc tổng hợp của trình duyệt/thiết bị (không phải bản ghi người thật)." },
        stt: { provider: e.sttProvider, status: e.sttProvider === "none" ? "unavailable" : "configured", noteVi: "Chưa cài dịch vụ nhận dạng giọng nói local. Hội thoại dùng gõ phím." },
        pronunciation: { status: "unavailable", noteVi: "Chưa có dịch vụ chấm phát âm chuyên dụng. Hãy nghe lại bản thu và so với mẫu." },
      };
    } },
  { method: "POST", pattern: "ai/tutor", handler: async (c, r) => tutorChat(c, await body(r)) },
  { method: "POST", pattern: "ai/hint", handler: async (c, r) => { const b = await body(r); return exerciseHint(c, { exerciseId: String(b.exerciseId), level: Number(b.level) || 1, learnerAnswer: b.learnerAnswer }); } },
  { method: "POST", pattern: "ai/feedback", handler: async (c, r) => writingFeedback(c, await body(r)) },
  { method: "POST", pattern: "ai/mnemonic", handler: async (c, r) => suggestMnemonic(c, String((await body(r)).hanzi)) },
  { method: "POST", pattern: "ai/dialogue", handler: async (c, r) => dialogueTurn(c, await body(r)) },
  { method: "GET", pattern: "ai/scenarios", handler: (c) => {
      const done = lessonList(c).filter((l) => l.status === "completed").map((l) => l.day);
      const maxDay = done.length ? Math.max(...done) : 0;
      return { scenarios: Object.entries(SCENARIOS).map(([key, s]) => ({ key, ...s, unlocked: maxDay >= s.minLesson })) };
    } },
  { method: "GET", pattern: "health", handler: (c) => ({ ok: true, content: c.content.versionHash }) },
];

function match(pattern: string, parts: string[]): Record<string, string> | null {
  const ps = pattern.split("/");
  if (ps.length !== parts.length) return null;
  const out: Record<string, string> = {};
  for (let i = 0; i < ps.length; i++) {
    if (ps[i].startsWith(":")) out[ps[i].slice(1)] = decodeURIComponent(parts[i]);
    else if (ps[i] !== parts[i]) return null;
  }
  return out;
}

async function dispatch(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await params;
  const method = req.method;
  for (const r of routes) {
    if (r.method !== method) continue;
    const p = match(r.pattern, parts);
    if (!p) continue;
    try {
      const ctx = getCtx();
      dailyBackup(ctx);
      const out = await r.handler(ctx, req, p);
      return NextResponse.json(out ?? null, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError) return NextResponse.json({ error: "Dữ liệu không hợp lệ", issues: e.issues.slice(0, 5) }, { status: 400 });
      if (e instanceof ContentMissingError) return NextResponse.json({ error: e.message }, { status: 503 });
      console.error(e);
      return NextResponse.json({ error: (e as Error).message ?? "Lỗi máy chủ" }, { status: 500 });
    }
  }
  return NextResponse.json({ error: "Không tìm thấy" }, { status: 404 });
}

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const DELETE = dispatch;

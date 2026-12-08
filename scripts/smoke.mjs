// Kiểm tra nhanh luồng API trên server đang chạy: node scripts/smoke.mjs http://localhost:3100
import { randomUUID } from "node:crypto";
const base = process.argv[2] ?? "http://localhost:3000";
const j = async (path, init = {}) => {
  const r = await fetch(`${base}/api/${path}`, { ...init, headers: { "content-type": "application/json" }, body: init.body ? JSON.stringify(init.body) : undefined });
  const t = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${init.method ?? "GET"} ${path} → ${r.status} ${JSON.stringify(t)}`);
  return t;
};
for (let i = 0; i < 30; i++) {
  try { await fetch(`${base}/api/health`); break; } catch { await new Promise((r) => setTimeout(r, 1000)); }
}
const log = (...a) => console.log("✓", ...a);
let p = await j("profile");
if (!p.profile) {
  await j("profile", { method: "POST", body: { displayName: "Smoke", timezone: "Asia/Ho_Chi_Minh", startDate: "2026-11-10", targetDate: "2028-11-10", goal: "both", priorExperience: "none", handwritingPriority: "balanced", micAvailable: false, aiBudget: { maxCallsPerDay: 50 }, availability: { mon: 90, tue: 90, wed: 90, thu: 90, fri: 90, sat: 90, sun: 0 } } });
  log("onboarding");
}
const today = await j("today");
log("today:", today.plan.headlineVi, "| blocks:", today.plan.blocks.map((b) => b.kind).join(","));
const lesson = await j("lessons/lesson%3Ad01");
log("lesson d01 steps:", lesson.steps.length, "first:", lesson.steps[0].kind, "| answers hidden:", lesson.steps.filter((s) => s.kind === "exercise").every((s) => s.exercise.answer === undefined));
let answered = 0;
for (const [i, s] of lesson.steps.entries()) {
  if (s.kind !== "exercise") continue;
  const ex = s.exercise;
  const response = ex.type === "tone_identify" ? { tone: 1 } : ex.type === "stroke" ? { writingMode: "trace" } : ex.options ? { choiceIndex: 0 } : { selfRating: "good" };
  const body = { clientSubmissionId: randomUUID(), kind: "exercise", exerciseId: ex.id, lessonId: "lesson:d01", lessonStepIndex: i, response, durationMs: 3000 };
  const r1 = await j("attempts", { method: "POST", body });
  const r2 = await j("attempts", { method: "POST", body });
  if (!r2.duplicate || r1.attemptId !== r2.attemptId) throw new Error("duplicate not detected");
  answered++;
}
log("submitted", answered, "exercises (each twice; duplicates detected)");
const done = await j("lessons/lesson%3Ad01/complete", { method: "POST" });
log("lesson complete, cards created:", done.cardsCreated);
const q = await j("review/queue");
log("review due now:", q.totalDue, "(first review is tomorrow → expected 0)");
const add = await j("cards/add", { method: "POST", body: { itemId: "word:人" } });
const q2 = await j("review/queue");
log("added word:人 now due:", q2.totalDue, "created", add.created);
const c = q2.cards[0];
const rr = await j("attempts", { method: "POST", body: { clientSubmissionId: randomUUID(), kind: "card", cardId: c.cardId, response: { variantSeed: c.variantSeed, selfRating: "good", choiceIndex: 0, text: "san1" }, durationMs: 4000 } });
log("review card", c.cardType, "→ correct:", rr.isCorrect, "rating:", rr.rating, "next due:", rr.nextDueAt);
const prog = await j("progress");
log("progress: seen chars", prog.seen.chars, "words", prog.seen.words, "| retention:", JSON.stringify(prog.retention.overall), "| coverage:", prog.coverage.status);
const exp = await j("export");
log("export tables:", Object.entries(exp.tables).map(([k, v]) => `${k}=${v.length}`).join(" "));
const v = await j("verify");
log("verify review history ok:", v.ok);
const strokes = await fetch(`${base}/api/strokes/${encodeURIComponent("人")}`);
log("strokes 人:", strokes.status);
const ai = await j("ai/status");
log("ai:", ai.llm.status, ai.llm.model, ai.llm.gpu ?? "", "| stt:", ai.stt.status, "| pronunciation:", ai.pronunciation.status);
for (const page of ["/", "/onboarding", "/today", "/review", "/hanzi", "/hanzi/%E4%BA%BA", "/lesson/lesson%3Ad01", "/roadmap", "/progress", "/listen-speak", "/read-write", "/tutor", "/settings"]) {
  const r = await fetch(base + page);
  if (r.status !== 200) throw new Error(`page ${page} → ${r.status}`);
}
log("13 pages return 200");

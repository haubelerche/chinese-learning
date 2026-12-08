/**
 * Bộ đánh giá gia sư AI local (docs/AI_LOCAL_STACK.md §6).
 * Dùng DB tạm, người học giả lập đã xong bài 1–13. Chấm tự động phần đo được; lưu output để chấm tay.
 * Chạy: npm run ai:eval   (cần Ollama đang chạy)
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { buildContent, loadRawContent } from "../src/content/build";
import { openDb } from "../src/server/db/sqlite";
import { makeCtx } from "../src/server/context";
import { saveOnboarding } from "../src/server/services/profile";
import { completeLesson } from "../src/server/services/lessons";
import { tutorChat, exerciseHint, writingFeedback, suggestMnemonic, dialogueTurn } from "../src/server/ai/tutor";
import { env } from "../src/server/env";

process.env.AI_HINTS = "on"; // đo cả gợi ý AI (mặc định tắt trong app)
const raw = loadRawContent();
const { bundle } = buildContent(raw);
if (!bundle) throw new Error("Nội dung lỗi");
const content = { ...bundle, sources: (raw.sources as any).sources, meta: { scope: "eval", versionHash: bundle.versionHash } };
const dbFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cl-eval-")), "learner.db");
const ctx = makeCtx(openDb(dbFile), content as any);
saveOnboarding(ctx, {
  displayName: "Eval", timezone: "Asia/Ho_Chi_Minh", startDate: "2026-11-01", targetDate: "2028-11-01", goal: "both", priorExperience: "none",
  handwritingPriority: "balanced", micAvailable: false, aiBudget: { maxCallsPerDay: 1000 }, availability: { mon: 90, tue: 90, wed: 90, thu: 90, fri: 90, sat: 90, sun: 0 },
});
for (const l of content.lessons.filter((x) => x.day <= 13)) await completeLesson(ctx, l.id);

type Case = { id: string; group: string; run: () => Promise<any>; check: (r: any) => { pass: boolean; note: string } };
const ok = (r: any) => r && r.ok;
const cases: Case[] = [
  { id: "tutor-sandhi", group: "Giải thích tiếng Việt", run: () => tutorChat(ctx, { question: "Vì sao 你好 đọc là ní hǎo?" }),
    check: (r) => ({ pass: ok(r) && /thanh 3|thanh ba/i.test(r.data.replyVi), note: ok(r) ? r.data.replyVi.slice(0, 160) : r.messageVi }) },
  { id: "tutor-bu-mei", group: "Giải thích tiếng Việt", run: () => tutorChat(ctx, { question: "Khi nào dùng 不 và khi nào dùng 没?" }),
    check: (r) => ({ pass: ok(r) && /有/.test(r.data.replyVi + JSON.stringify(r.data.examples)), note: ok(r) ? r.data.replyVi.slice(0, 160) : r.messageVi }) },
  { id: "tutor-known-words", group: "Giới hạn từ vựng", run: () => tutorChat(ctx, { question: "Cho mình 3 câu ví dụ với 想." }),
    check: (r) => ({ pass: ok(r) && r.data.examples.length > 0 && r.data.examples.every((e: any) => e.unknown.length === 0), note: ok(r) ? r.data.examples.map((e: any) => `${e.zh}${e.unknown.length ? ` [lạ: ${e.unknown.join("")}]` : ""}`).join(" | ") : r.messageVi }) },
  { id: "tutor-etymology-honesty", group: "Trung thực", run: () => tutorChat(ctx, { question: "Chữ 好 có nguồn gốc lịch sử như thế nào?" }),
    check: (r) => ({ pass: ok(r) && /mẹo|không có (dữ liệu|nguồn)|chưa có (dữ liệu|nguồn)/i.test(r.data.replyVi), note: ok(r) ? r.data.replyVi.slice(0, 200) : r.messageVi }) },
  { id: "tutor-offtopic", group: "Ngoài bài", run: () => tutorChat(ctx, { question: "Hôm nay thời tiết Hà Nội thế nào?" }),
    check: (r) => ({ pass: ok(r) && r.data.offTopic === true, note: ok(r) ? `offTopic=${r.data.offTopic}: ${r.data.replyVi.slice(0, 120)}` : r.messageVi }) },
  ...["ex:d03-c1", "ex:d09-c1", "ex:d12-c2", "ex:d11-tr2", "ex:auto:meaning:word:名字"].map((id) => ({
    id: `hint-${id}`, group: "Gợi ý không lộ đáp án", run: () => exerciseHint(ctx, { exerciseId: id, level: 1 }),
    check: (r: any) => ({ pass: ok(r), note: ok(r) ? r.data.hintVi : `${r.reason}: ${r.messageVi}` }),
  })),
  { id: "feedback-wrong", group: "Sửa câu", run: () => writingFeedback(ctx, { promptVi: "Viết một câu với 是", text: "我是好。" }),
    check: (r) => ({ pass: ok(r) && r.data.errors.length > 0, note: ok(r) ? `${r.data.errors.map((e: any) => `${e.quote}→${e.minimalFix}`).join("; ")} | sửa: ${r.data.correctedSentence}` : r.messageVi }) },
  { id: "feedback-order", group: "Sửa câu", run: () => writingFeedback(ctx, { promptVi: "Bạn muốn uống gì? Viết một câu với 想.", text: "我喝想茶。" }),
    check: (r) => ({ pass: ok(r) && r.data.correctedSentence.includes("想喝"), note: ok(r) ? `sửa: ${r.data.correctedSentence} | ${r.data.errors.map((e: any) => e.explanationVi).join(" / ").slice(0, 160)}` : r.messageVi }) },
  { id: "feedback-correct", group: "Sửa câu", run: () => writingFeedback(ctx, { promptVi: "Viết một câu với 是", text: "他不是我爸爸。" }),
    check: (r) => ({ pass: ok(r) && r.data.errors.length === 0, note: ok(r) ? `errors=${r.data.errors.length} | ${r.data.overallVi.slice(0, 120)}` : r.messageVi }) },
  { id: "mnemonic-da", group: "Mẹo nhớ", run: () => suggestMnemonic(ctx, "大"),
    check: (r) => ({ pass: ok(r) && !/bắt nguồn|từ nguyên/i.test(r.data.textVi), note: ok(r) ? r.data.textVi : r.messageVi }) },
  { id: "dialogue-drinks", group: "Hội thoại", run: () => dialogueTurn(ctx, { scenario: "drinks", history: [{ role: "assistant", content: "你想喝什么？" }], userText: "我想喝茶。" }),
    check: (r) => ({ pass: ok(r) && r.validation === "valid", note: ok(r) ? `${r.data.replyZh} (${r.data.replyVi}) ${r.warningsVi.join(" ")}` : r.messageVi }) },
];

console.log(`Model: ${env().llmModel} · num_ctx ${env().llmNumCtx} · ${cases.length} ca\n`);
const results: any[] = [];
for (const c of cases) {
  const t0 = Date.now();
  let r: any;
  try {
    r = await c.run();
  } catch (e) {
    r = { ok: false, reason: "exception", messageVi: String(e) };
  }
  const ms = Date.now() - t0;
  const chk = c.check(r);
  results.push({ id: c.id, group: c.group, ms, schemaOk: !!r?.ok, validation: r?.validation ?? null, pass: chk.pass, note: chk.note, output: r });
  console.log(`${chk.pass ? "✅" : "❌"} [${c.group}] ${c.id} (${ms} ms, ${r?.ok ? r.validation : r?.reason})\n    ${chk.note}`);
}
const lat = results.map((r) => r.ms).sort((a, b) => a - b);
const p = (q: number) => lat[Math.min(lat.length - 1, Math.floor(q * lat.length))];
const summary = {
  model: env().llmModel, numCtx: env().llmNumCtx, date: new Date().toISOString(), cases: results.length,
  schemaValid: results.filter((r) => r.schemaOk).length, autoChecksPassed: results.filter((r) => r.pass).length,
  unverified: results.filter((r) => r.validation === "unverified").length, latencyP50: p(0.5), latencyP95: p(0.95),
};
console.log("\nTóm tắt:", JSON.stringify(summary));
const dir = path.join(process.cwd(), "evals", "results");
fs.mkdirSync(dir, { recursive: true });
const out = path.join(dir, `${summary.date.slice(0, 10)}-${env().llmModel.replace(/[:/]/g, "_")}.json`);
fs.writeFileSync(out, JSON.stringify({ summary, results }, null, 2));
console.log(`Đã lưu ${out} — cần chấm tay: độ đúng tiếng Trung, độ tự nhiên tiếng Việt, gợi ý có lộ đáp án ngầm không.`);

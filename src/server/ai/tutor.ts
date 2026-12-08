/**
 * Gia sư AI: ngữ cảnh có cấu trúc → LLM (schema) → hậu kiểm → lưu AiInteraction.
 * AI KHÔNG ghi Attempt/ReviewCard/SkillMastery. Xem docs/AI_LOCAL_STACK.md §4.
 */
import crypto from "node:crypto";
import { z } from "zod";
import { pinyin as pinyinPro } from "pinyin-pro";
import type { AppCtx } from "../context";
import { json } from "../db/sqlite";
import { newId } from "@/lib/ids";
import { localDate } from "@/lib/time";
import { segment, hasHan } from "@/lib/zh";
import { pinyinKey } from "@/lib/pinyin";
import { getLlm, type GenerateRes, type AiMeta } from "./llm";
import { env } from "../env";
import { getProfile } from "../services/profile";
import { learnedItems } from "../services/cards";
import { nextLesson } from "../services/lessons";
import { DEMO_SAMPLES } from "./demo-samples";

// ---------------- schemas
const ZhVi = z.object({ zh: z.string().max(80), vi: z.string().max(160) });
export const TutorReplySchema = z.object({
  replyVi: z.string().min(1).max(1500),
  examples: z.array(ZhVi).max(4),
  newWords: z.array(ZhVi).max(6),
  practice: z.object({ promptVi: z.string().max(300), answerZh: z.string().max(80) }).nullable(),
  offTopic: z.boolean(),
});
export const HintSchema = z.object({ hintVi: z.string().min(1).max(400) });
export const WritingFeedbackSchema = z.object({
  understandable: z.boolean(),
  overallVi: z.string().max(500),
  contentVi: z.string().max(400),
  errors: z
    .array(
      z.object({
        type: z.enum(["grammar", "word_choice", "word_order", "character", "missing_word", "other"]),
        quote: z.string().max(80),
        explanationVi: z.string().max(400),
        minimalFix: z.string().max(120),
      }),
    )
    .max(6),
  correctedSentence: z.string().max(300),
  naturalVersion: z.string().max(300).nullable(),
  retryPromptVi: z.string().max(300),
});
export const MnemonicSchema = z.object({ textVi: z.string().min(5).max(220) });
export const DialogueSchema = z.object({
  replyZh: z.string().min(1).max(200),
  replyVi: z.string().max(300),
  feedbackVi: z.string().max(400).nullable(),
  newWords: z.array(ZhVi).max(4),
  done: z.boolean(),
});

export const PROMPT_VERSIONS = { tutor: "tutor.v4", hint: "hint.v4", feedback: "feedback.v2", mnemonic: "mnemonic.v1", dialogue: "dialogue.v3" };

const PEDAGOGY = `Bạn là gia sư tiếng Trung phổ thông (chữ giản thể) cho người Việt mới học.
Quy tắc bắt buộc:
- Giải thích bằng tiếng Việt, ngắn gọn (tối đa khoảng 120 từ), vừa sức người mới học.
- Câu ví dụ chủ yếu dùng TỪ ĐÃ BIẾT trong danh sách. Nếu buộc dùng từ mới, liệt kê nó trong "newWords" kèm nghĩa.
- Không viết Pinyin trong câu trả lời (ứng dụng tự thêm Pinyin từ từ điển).
- Mô tả thanh điệu ĐÚNG như sau, không gọi thanh tiếng Trung bằng tên thanh tiếng Việt khác: thanh 1 cao và bằng (cao hơn thanh ngang); thanh 2 đi lên đều (gần thanh sắc nhưng lên từ từ); thanh 3 xuống thấp rồi có thể lên lại, trong lời nói thường chỉ giữ phần thấp; thanh 4 rơi mạnh từ cao xuống thấp; thanh nhẹ ngắn và nhẹ. So sánh với tiếng Việt chỉ là gần đúng.
- Không bịa nguồn gốc chữ (từ nguyên). Nếu được hỏi nguồn gốc mà không có dữ liệu nguồn, nói rõ là không có dữ liệu và chỉ đưa ra mẹo nhớ (ghi rõ là mẹo nhớ).
- Không chấm điểm, không tuyên bố người học đã thuộc bài.
- Câu hỏi về tiếng Trung (phát âm, chữ, từ, ngữ pháp, kể cả bài trước) LÀ trong phạm vi học: trả lời đầy đủ, offTopic = false. Chỉ những câu không liên quan việc học tiếng Trung mới là ngoài bài: trả lời ngắn rồi mời quay lại bài, offTopic = true.
- Khi có "KIẾN THỨC ĐÃ HỌC" trong hồ sơ, giải thích phải khớp với kiến thức đó.
Chỉ trả về JSON đúng schema.`;

// ---------------- ngữ cảnh có cấu trúc
export function buildLearnerContext(ctx: AppCtx, opts: { lessonId?: string | null } = {}) {
  const { words, chars } = learnedItems(ctx);
  const nl = nextLesson(ctx);
  const lessonId = opts.lessonId ?? nl?.id ?? null;
  const lesson = ctx.content.lessons.find((l) => l.id === lessonId) ?? null;
  const lessonWords = lesson ? lesson.wordIds.map((id) => ctx.content.words.get(id)!).filter(Boolean) : [];
  const mistakes = (ctx.db.prepare("SELECT kind, detail_vi, occurrences FROM mistakes WHERE status != 'resolved' ORDER BY occurrences DESC, last_seen_at DESC LIMIT 6").all() as any[]).map(
    (m) => `${m.kind}: ${m.detail_vi} (×${m.occurrences})`,
  );
  const due = (ctx.db.prepare("SELECT COUNT(*) AS n FROM review_cards WHERE due_at <= ?").get(ctx.now().toISOString()) as any).n;
  const profile = getProfile(ctx);
  const known = [...new Map([...words, ...lessonWords].map((w) => [w.simplified, w])).values()];
  const knownSet = new Set<string>([...known.map((w) => w.simplified), ...chars.map((c) => c.hanzi), ...(lesson?.charIds ?? []).map((id) => ctx.content.characters.get(id)!.hanzi)]);
  const doneLessons = ctx.content.lessons.filter((l) => learnedItems(ctx).done.has(l.id) || l.id === lessonId);
  const grammarKnown = [...new Set(doneLessons.flatMap((l) => l.grammarIds))].map((g) => ctx.content.grammar.get(g)!).filter(Boolean);
  const text = [
    `Bài hiện tại: ${lesson ? `ngày ${lesson.day} — ${lesson.titleVi}` : "chưa có"}`,
    `Bài đã học: ${doneLessons.map((l) => `ngày ${l.day} ${l.titleVi}`).join("; ") || "chưa có"}`,
    grammarKnown.length
      ? "KIẾN THỨC ĐÃ HỌC (nguồn của ứng dụng — dùng làm căn cứ):\n" + grammarKnown.map((g) => `- ${g.titleVi} [${g.pattern}]: ${g.explanationVi}`).join("\n")
      : "",
    lesson ? `Mục tiêu bài: ${lesson.objectivesVi.join("; ")}` : "",
    lesson?.grammarIds.length ? `Ngữ pháp của bài: ${lesson.grammarIds.map((g) => ctx.content.grammar.get(g)?.pattern).join(" | ")}` : "",
    `Từ đã biết (${known.length}): ${known.map((w) => `${w.simplified}=${w.meaningsVi[0]}`).join(", ") || "chưa có"}`,
    `Lỗi gần đây: ${mistakes.join(" | ") || "chưa có"}`,
    `Thẻ ôn đến hạn: ${due}`,
    profile?.topics?.length ? `Chủ đề yêu thích: ${profile.topics.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return { text, knownSet, lessonId };
}

// ---------------- hậu kiểm tiếng Trung
export interface ZhCheck {
  zh: string;
  pinyin: string;
  unknown: string[];
}
export function checkChinese(text: string, knownSet: Set<string>, newWords: { zh: string }[] = []): ZhCheck {
  const dict = new Set([...knownSet, ...newWords.map((w) => w.zh)]);
  const unknown = [...new Set(segment(text, dict).filter((t) => !t.known).map((t) => t.token))];
  return { zh: text, pinyin: hasHan(text) ? pinyinPro(text, { type: "string", toneSandhi: false }) : "", unknown };
}

// ---------------- ngân sách, cache, lưu
function budget(ctx: AppCtx): { ok: boolean; used: number; limit: number } {
  const p = getProfile(ctx);
  const today = localDate(ctx.now(), p?.timezone ?? "Asia/Ho_Chi_Minh");
  const used = ((ctx.db.prepare("SELECT calls FROM ai_usage WHERE local_date = ?").get(today) as any)?.calls ?? 0) as number;
  const limit = Math.min(p?.aiBudget.maxCallsPerDay ?? env().llmMaxCallsPerDay, env().llmMaxCallsPerDay);
  return { ok: used < limit, used, limit };
}

function recordUsage(ctx: AppCtx, meta: AiMeta) {
  const p = getProfile(ctx);
  const today = localDate(ctx.now(), p?.timezone ?? "Asia/Ho_Chi_Minh");
  ctx.db
    .prepare(
      "INSERT INTO ai_usage (local_date, calls, tokens_in, tokens_out) VALUES (?, 1, ?, ?) ON CONFLICT(local_date) DO UPDATE SET calls = calls + 1, tokens_in = tokens_in + excluded.tokens_in, tokens_out = tokens_out + excluded.tokens_out",
    )
    .run(today, meta.tokensIn, meta.tokensOut);
}

function saveInteraction(ctx: AppCtx, kind: string, promptVersion: string, inputRefs: unknown, res: GenerateRes<unknown>, parsed: unknown, status: string, attemptId?: string | null) {
  const id = newId();
  ctx.db
    .prepare(
      "INSERT INTO ai_interactions (id, kind, model, prompt_version, input_refs, raw_output, parsed_output, validation_status, latency_ms, tokens_in, tokens_out, attempt_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(id, kind, res.meta.model, promptVersion, json(inputRefs), res.meta.raw ?? null, json(parsed), status, res.meta.latencyMs, res.meta.tokensIn, res.meta.tokensOut, attemptId ?? null, ctx.now().toISOString());
  return id;
}

const cacheKey = (parts: unknown[]) => crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex");

export type TutorOutcome<T> =
  | { ok: true; data: T; validation: "valid" | "unverified"; warningsVi: string[]; interactionId: string; demo: boolean; cached: boolean; latencyMs: number }
  | { ok: false; reason: string; messageVi: string };

async function run<T>(
  ctx: AppCtx,
  opts: {
    kind: string;
    promptVersion: string;
    system: string;
    messages: { role: "user" | "assistant"; content: string }[];
    schema: z.ZodType<T>;
    temperature?: number;
    inputRefs: unknown;
    cache?: boolean;
    timeoutMs?: number;
    postcheck: (d: T) => { warningsVi: string[] };
    attemptId?: string | null;
    /** thử sửa một lần nếu hậu kiểm có cảnh báo (vd. dùng từ chưa học) */
    repair?: boolean;
  },
): Promise<TutorOutcome<T>> {
  const llm = getLlm(DEMO_SAMPLES);
  const key = cacheKey([opts.kind, opts.promptVersion, llm.id, opts.messages, opts.system]);
  if (opts.cache && !llm.isDemo) {
    const hit = ctx.db.prepare("SELECT output FROM ai_cache WHERE key = ?").get(key) as any;
    if (hit) {
      const v = opts.schema.safeParse(JSON.parse(hit.output));
      if (v.success) {
        const pc = opts.postcheck(v.data);
        return { ok: true, data: v.data, validation: pc.warningsVi.length ? "unverified" : "valid", warningsVi: pc.warningsVi, interactionId: "cache", demo: false, cached: true, latencyMs: 0 };
      }
    }
  }
  const b = budget(ctx);
  if (!b.ok && !llm.isDemo) return { ok: false, reason: "budget_exceeded", messageVi: `Đã dùng hết ${b.limit} lượt gia sư hôm nay (giới hạn trong Cài đặt). Phần học và ôn vẫn dùng bình thường.` };
  const res = await llm.generate({ task: opts.kind, promptVersion: opts.promptVersion, system: opts.system, messages: opts.messages, schema: opts.schema, temperature: opts.temperature, timeoutMs: opts.timeoutMs });
  if (!llm.isDemo && res.meta.attempts > 0) recordUsage(ctx, res.meta);
  if (!res.ok) {
    saveInteraction(ctx, opts.kind, opts.promptVersion, opts.inputRefs, res, null, "invalid", opts.attemptId);
    const msg: Record<string, string> = {
      unavailable: "Gia sư AI chưa chạy. Hãy mở Ollama (xem Cài đặt › AI). Phần học và ôn vẫn hoạt động.",
      timeout: "Gia sư phản hồi quá lâu. Thử lại sau.",
      invalid_output: "Gia sư chưa trả lời được đúng định dạng. Thử lại.",
      http_error: "Gia sư gặp lỗi. Thử lại sau.",
      aborted: "Đã hủy.",
      budget_exceeded: "Đã hết lượt gia sư hôm nay.",
    };
    return { ok: false, reason: res.reason, messageVi: msg[res.reason] ?? "Gia sư gặp lỗi." };
  }
  let pc = opts.postcheck(res.data);
  let finalRes = res;
  if (opts.repair && pc.warningsVi.length && !llm.isDemo && budget(ctx).ok) {
    const again = await llm.generate({
      task: opts.kind, promptVersion: opts.promptVersion, system: opts.system, schema: opts.schema, temperature: opts.temperature, timeoutMs: opts.timeoutMs,
      messages: [...opts.messages, { role: "assistant", content: res.meta.raw ?? JSON.stringify(res.data) }, { role: "user", content: `(${pc.warningsVi.join("; ")}) Hãy trả lời lại lượt vừa rồi một cách tự nhiên, cùng nội dung, chỉ dùng từ trong danh sách "Từ đã biết" hoặc khai báo từ mới trong "newWords". Không nhắc tới việc kiểm tra hay sửa.` }],
    });
    recordUsage(ctx, again.meta);
    if (again.ok) {
      const pc2 = opts.postcheck(again.data);
      if (pc2.warningsVi.length < pc.warningsVi.length) {
        finalRes = again;
        pc = pc2;
      }
    }
  }
  const status = pc.warningsVi.length ? "unverified" : "valid";
  if (!finalRes.ok) throw new Error("unreachable");
  const interactionId = saveInteraction(ctx, opts.kind, opts.promptVersion, opts.inputRefs, finalRes, finalRes.data, status, opts.attemptId);
  if (opts.cache && !llm.isDemo && status === "valid") {
    ctx.db.prepare("INSERT OR REPLACE INTO ai_cache (key, output, created_at) VALUES (?, ?, ?)").run(key, JSON.stringify(finalRes.data), ctx.now().toISOString());
  }
  return { ok: true, data: finalRes.data, validation: status, warningsVi: pc.warningsVi, interactionId, demo: llm.isDemo, cached: false, latencyMs: finalRes.meta.latencyMs };
}

function unknownWarn(label: string, c: ZhCheck): string[] {
  return c.unknown.length ? [`${label} có chữ/từ chưa học và chưa được giải nghĩa: ${c.unknown.join(" ")}`] : [];
}

// ---------------- tác vụ
export async function tutorChat(ctx: AppCtx, input: { question: string; lessonId?: string | null; history?: { role: "user" | "assistant"; content: string }[] }) {
  const lc = buildLearnerContext(ctx, { lessonId: input.lessonId });
  const history = (input.history ?? []).slice(-6).map((h) => ({ role: h.role, content: h.content.slice(0, 1500) }));
  const out = await run(ctx, {
    kind: "explain", promptVersion: PROMPT_VERSIONS.tutor, system: PEDAGOGY, schema: TutorReplySchema, temperature: 0.4,
    messages: [...history, { role: "user", content: `HỒ SƠ HỌC TẬP:\n${lc.text}\n\nCÂU HỎI CỦA NGƯỜI HỌC:\n${input.question.slice(0, 1000)}` }],
    inputRefs: { lessonId: lc.lessonId, question: input.question.slice(0, 200) },
    postcheck: (d) => ({
      warningsVi: [...d.examples.flatMap((e) => unknownWarn(`Ví dụ “${e.zh}”`, checkChinese(e.zh, lc.knownSet, d.newWords))), ...(d.practice ? unknownWarn("Bài luyện", checkChinese(d.practice.answerZh, lc.knownSet, d.newWords)) : [])],
    }),
  });
  if (!out.ok) return out;
  return {
    ...out,
    data: {
      ...out.data,
      examples: out.data.examples.map((e) => ({ ...e, ...checkChinese(e.zh, lc.knownSet, out.data.newWords) })),
      newWords: out.data.newWords.map((w) => ({ ...w, pinyin: pinyinPro(w.zh, { type: "string", toneSandhi: false }) })),
      practice: out.data.practice ? { ...out.data.practice, pinyin: pinyinPro(out.data.practice.answerZh, { type: "string", toneSandhi: false }) } : null,
    },
  };
}

/** Dạng bài được hỏi gợi ý AI (đo bằng ai:eval: bài nghe/thanh/chữ thì gợi ý AI gần như luôn lộ đáp án). */
export const AI_HINT_TYPES = new Set(["cloze", "translate_choose", "sentence_order", "reading_comprehension", "word_meaning"]);

export async function exerciseHint(ctx: AppCtx, input: { exerciseId: string; level: number; learnerAnswer?: string }) {
  const ex = ctx.content.exercises.get(input.exerciseId);
  if (!ex) return { ok: false as const, reason: "not_found", messageVi: "Không tìm thấy bài tập." };
  if (process.env.AI_HINTS !== "on")
    return { ok: false as const, reason: "disabled", messageVi: "Gợi ý AI đang tắt (đo cho thấy model hay lộ đáp án). Hãy dùng gợi ý có sẵn của bài." };
  if (!AI_HINT_TYPES.has(ex.type))
    return { ok: false as const, reason: "not_supported", messageVi: "Dạng bài này dùng gợi ý có sẵn; gợi ý AI dễ lộ đáp án nên không áp dụng." };
  const answerText = String((ex.answer as any).text ?? (ex.answer as any).sentence ?? (ex.answer as any).hanzi ?? "");
  const lc = buildLearnerContext(ctx, { lessonId: ex.lessonId });
  const answerTones = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(answerText) ? pinyinKey(answerText).tones : (ex.answer as any).tone ? [(ex.answer as any).tone] : [];
  const out = await run(ctx, {
    kind: "hint", promptVersion: PROMPT_VERSIONS.hint, schema: HintSchema, temperature: 0.2, cache: true,
    system: `${PEDAGOGY}\nNhiệm vụ: đưa MỘT gợi ý bậc ${input.level} cho bài tập, tối đa 2 câu.
Bậc 1: chỉ nhắc lại kiến thức/quy tắc liên quan (ví dụ quy tắc biến điệu, nghĩa của một bộ phận), KHÔNG nhắc tới lựa chọn nào, KHÔNG nêu thanh điệu, chữ cái, số thứ tự hay đặc điểm riêng của đáp án.
Bậc 2: có thể loại bớt một lựa chọn sai, nhưng vẫn không nêu đáp án.
TUYỆT ĐỐI không nêu đáp án hoặc mô tả đủ để suy ra ngay đáp án.`,
    messages: [{ role: "user", content: `HỒ SƠ:\n${lc.text}\n\nBÀI TẬP (${ex.type}): ${JSON.stringify(ex.prompt)}\nLựa chọn: ${JSON.stringify(ex.options ?? [])}\nNgười học đang nghĩ: ${input.learnerAnswer ?? "(chưa trả lời)"}` }],
    inputRefs: { exerciseId: ex.id, level: input.level },
    postcheck: (d) => ({ warningsVi: (answerText && d.hintVi.includes(answerText)) || leaksTone(d.hintVi, answerTones) ? ["Gợi ý chứa đáp án"] : [] }),
  });
  // gợi ý lộ đáp án → không hiển thị
  if (out.ok && out.warningsVi.includes("Gợi ý chứa đáp án")) return { ok: false as const, reason: "leaked_answer", messageVi: "Gợi ý AI vô tình lộ đáp án nên đã bị ẩn. Hãy dùng gợi ý có sẵn của bài." };
  return out;
}

const TONE_WORDS: Record<string, number> = { "1": 1, "2": 2, "3": 3, "4": 4, ngang: 1, "một": 1, "hai": 2, "ba": 3, "bốn": 4, "thứ nhất": 1, "thứ hai": 2, "thứ ba": 3, "thứ tư": 4 };
/** Gợi ý nêu thẳng thanh điệu của đáp án → coi là lộ đáp án. */
export function leaksTone(hint: string, answerTones: number[]): boolean {
  if (!answerTones.length) return false;
  const re = /thanh\s*(thứ nhất|thứ hai|thứ ba|thứ tư|ngang|một|hai|ba|bốn|[1-4])/gi;
  for (const m of hint.matchAll(re)) {
    const t = TONE_WORDS[m[1].toLowerCase()];
    if (t && answerTones.includes(t)) return true;
  }
  return false;
}

export async function writingFeedback(ctx: AppCtx, input: { exerciseId?: string; promptVi: string; text: string; attemptId?: string | null }) {
  const lc = buildLearnerContext(ctx, { lessonId: input.exerciseId ? ctx.content.exercises.get(input.exerciseId)?.lessonId : null });
  const out = await run(ctx, {
    kind: "feedback_writing", promptVersion: PROMPT_VERSIONS.feedback, schema: WritingFeedbackSchema, temperature: 0.2, timeoutMs: 120000, attemptId: input.attemptId,
    system: `${PEDAGOGY}\nNhiệm vụ: nhận xét câu tiếng Trung người học viết. Giữ ý định của người học. Với mỗi lỗi: trích đoạn sai (quote), giải thích lý do bằng tiếng Việt, đưa bản sửa tối thiểu. "correctedSentence" là câu đã sửa tối thiểu. "naturalVersion" chỉ khi có cách nói tự nhiên hơn rõ rệt (không thì null). "retryPromptVi" là một bài viết lại ngắn để kiểm tra người học đã hiểu lỗi. Nếu câu đúng, errors = [].`,
    messages: [{ role: "user", content: `HỒ SƠ:\n${lc.text}\n\nĐỀ BÀI: ${input.promptVi}\nNGƯỜI HỌC VIẾT: ${input.text.slice(0, 500)}` }],
    inputRefs: { exerciseId: input.exerciseId ?? null, text: input.text.slice(0, 200) },
    postcheck: (d) => ({ warningsVi: unknownWarn("Câu sửa", checkChinese(d.correctedSentence, new Set([...lc.knownSet, ...[...input.text]]))) }),
  });
  if (!out.ok) return out;
  return { ...out, data: { ...out.data, correctedPinyin: pinyinPro(out.data.correctedSentence, { type: "string", toneSandhi: false }) } };
}

export async function suggestMnemonic(ctx: AppCtx, hanzi: string) {
  const c = ctx.content.characters.get(`char:${hanzi}`);
  if (!c) return { ok: false as const, reason: "not_found", messageVi: "Không có chữ này." };
  const facts = c.facts ? `Bộ thủ: ${c.facts.radical}; cấu tạo: ${c.facts.decomposition}` : "không có";
  const out = await run(ctx, {
    kind: "mnemonic", promptVersion: PROMPT_VERSIONS.mnemonic, schema: MnemonicSchema, temperature: 0.7, cache: true,
    system: `${PEDAGOGY}\nNhiệm vụ: viết MỘT mẹo nhớ ngắn (≤ 2 câu, tiếng Việt) giúp nhớ hình dạng + nghĩa của chữ. Đây là mẹo liên tưởng, KHÔNG phải giải thích từ nguyên; không viết "chữ này bắt nguồn từ".`,
    messages: [{ role: "user", content: `Chữ: ${c.hanzi} (${c.readings[0].pinyin}) nghĩa: ${c.meaningsVi.join("; ")}. Dữ kiện cấu tạo (nguồn Make Me a Hanzi): ${facts}.` }],
    inputRefs: { hanzi },
    postcheck: (d) => ({ warningsVi: /bắt nguồn|nguồn gốc|từ nguyên/i.test(d.textVi) ? ["Mẹo nhớ có dạng giải thích nguồn gốc — chỉ coi là mẹo nhớ"] : [] }),
  });
  return out;
}

export const SCENARIOS: Record<string, { titleVi: string; setupVi: string; minLesson: number }> = {
  greeting: { titleVi: "Chào hỏi và giới thiệu tên", setupVi: "Bạn gặp một người bạn mới. Hãy chào và hỏi tên nhau.", minLesson: 9 },
  nationality: { titleVi: "Hỏi quốc tịch", setupVi: "Hai người mới quen hỏi nhau là người nước nào.", minLesson: 10 },
  family: { titleVi: "Gia đình bạn", setupVi: "Một người bạn hỏi về gia đình bạn có mấy người.", minLesson: 12 },
  drinks: { titleVi: "Mời uống nước", setupVi: "Bạn đến nhà bạn, chủ nhà hỏi bạn muốn uống gì.", minLesson: 13 },
};

export async function dialogueTurn(ctx: AppCtx, input: { scenario: string; history: { role: "user" | "assistant"; content: string }[]; userText: string }) {
  const sc = SCENARIOS[input.scenario];
  if (!sc) return { ok: false as const, reason: "not_found", messageVi: "Không có tình huống này." };
  const lc = buildLearnerContext(ctx);
  const out = await run(ctx, {
    kind: "dialogue", promptVersion: PROMPT_VERSIONS.dialogue, schema: DialogueSchema, temperature: 0.6, repair: true,
    system: `${PEDAGOGY}\nNhiệm vụ: đóng vai người đối thoại trong tình huống: "${sc.setupVi}". Mỗi lượt trả lời 1 câu tiếng Trung rất ngắn (replyZh) chỉ dùng từ đã biết, kèm nghĩa tiếng Việt (replyVi). "feedbackVi": nhận xét ngắn về câu người học vừa viết (nội dung/ngữ pháp), null nếu câu ổn. Không nhận xét phát âm. "done" = true khi cuộc hội thoại đã trọn vẹn (khoảng 4–6 lượt).`,
    messages: [
      { role: "user", content: `HỒ SƠ:\n${lc.text}\n\nBắt đầu tình huống.` },
      ...input.history.slice(-8).map((h) => ({ role: h.role, content: h.content.slice(0, 400) })),
      ...(input.userText ? [{ role: "user" as const, content: input.userText.slice(0, 300) }] : []),
    ],
    inputRefs: { scenario: input.scenario },
    postcheck: (d) => ({ warningsVi: unknownWarn("Câu của gia sư", checkChinese(d.replyZh, lc.knownSet, d.newWords)) }),
  });
  if (!out.ok) return out;
  return { ...out, data: { ...out.data, replyPinyin: pinyinPro(out.data.replyZh, { type: "string", toneSandhi: false }) } };
}

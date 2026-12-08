/** A7 · không có AI vẫn học được; A14 · lỗi AI không mất tiến trình; AI không ghi tiến trình; output bị validate. */
import { describe, it, expect, afterEach } from "vitest";
import { newCtx, onboard, uuid } from "./helpers";
import { setLlmAdapter, NullAdapter, type LlmAdapter, type GenerateReq, type GenerateRes } from "@/server/ai/llm";
import { tutorChat, exerciseHint, writingFeedback, leaksTone, checkChinese } from "@/server/ai/tutor";
import { submitAttempt } from "@/server/services/attempts";
import { completeLesson } from "@/server/services/lessons";
import { planToday } from "@/server/services/sessions";

class FakeAdapter implements LlmAdapter {
  readonly id = "fake";
  readonly isDemo = false;
  calls = 0;
  constructor(private reply: (req: GenerateReq<any>) => unknown, private fail?: "timeout" | "throw") {}
  async status() {
    return { status: "ready" as const, detail: "fake" };
  }
  async generate<T>(req: GenerateReq<T>): Promise<GenerateRes<T>> {
    this.calls++;
    const meta = { model: "fake", latencyMs: 1, tokensIn: 10, tokensOut: 10, attempts: 1, raw: "" };
    if (this.fail === "throw") throw new Error("boom");
    if (this.fail === "timeout") return { ok: false, reason: "timeout", message: "timeout", meta };
    const v = req.schema.safeParse(this.reply(req));
    return v.success ? { ok: true, data: v.data, meta } : { ok: false, reason: "invalid_output", message: "bad", meta };
  }
}

afterEach(() => setLlmAdapter(null));
process.env.AI_HINTS = "on";

const countRows = (ctx: any, t: string) => (ctx.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as any).n;

describe("AI là tùy chọn", () => {
  it("A7: không có AI → tutor trả thông báo rõ ràng; học và ôn vẫn chạy", async () => {
    setLlmAdapter(new NullAdapter());
    const { ctx } = newCtx();
    onboard(ctx);
    const r = await tutorChat(ctx, { question: "你好 là gì?" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.messageVi).toMatch(/chưa chạy|tắt/);
    const a = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "exercise", exerciseId: "ex:d01-t1", lessonId: "lesson:d01", response: { tone: 1 } });
    expect(a.isCorrect).toBe(true);
    await completeLesson(ctx, "lesson:d01");
    expect(planToday(ctx).blocks.length).toBeGreaterThan(0);
  });

  it("A14: AI lỗi/timeout sau khi nộp bài không làm mất bài làm", async () => {
    const { ctx } = newCtx();
    onboard(ctx);
    const a = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "exercise", exerciseId: "ex:d05-f1", lessonId: "lesson:d05", response: { text: "我是越南人。" } });
    setLlmAdapter(new FakeAdapter(() => ({}), "timeout"));
    const fb = await writingFeedback(ctx, { exerciseId: "ex:d05-f1", promptVi: "x", text: "我是越南人。", attemptId: a.attemptId });
    expect(fb.ok).toBe(false);
    setLlmAdapter(new FakeAdapter(() => ({}), "throw"));
    await expect(writingFeedback(ctx, { promptVi: "x", text: "我" })).rejects.toThrow();
    expect(countRows(ctx, "attempts")).toBe(1);
  });

  it("output sai schema không được hiển thị; AI không ghi bài làm/thẻ/mastery", async () => {
    const { ctx } = newCtx();
    onboard(ctx);
    setLlmAdapter(new FakeAdapter(() => ({ replyVi: 123 })));
    const r = await tutorChat(ctx, { question: "?" });
    expect(r.ok).toBe(false);
    setLlmAdapter(new FakeAdapter(() => ({ replyVi: "Giải thích", examples: [{ zh: "我想吃饭", vi: "x" }], newWords: [], practice: null, offTopic: false })));
    const r2 = await tutorChat(ctx, { question: "?" });
    expect(r2.ok).toBe(true);
    if (r2.ok) {
      expect(r2.validation).toBe("unverified"); // dùng chữ chưa học (tutor không tự sửa)
      expect(r2.data.examples[0].pinyin).toBe("wǒ xiǎng chī fàn"); // pinyin từ từ điển, không từ AI
    }
    for (const t of ["attempts", "review_cards", "review_events", "skill_mastery", "mistakes"]) expect(countRows(ctx, t)).toBe(0);
    expect(countRows(ctx, "ai_interactions")).toBe(2); // 1 lỗi schema + 1 kết quả cuối (lượt tự sửa không ghi riêng)
  });

  it("gợi ý lộ đáp án bị ẩn", async () => {
    const { ctx } = newCtx();
    onboard(ctx);
    setLlmAdapter(new FakeAdapter(() => ({ hintVi: "Đáp án là 没有 đó." })));
    const r = await exerciseHint(ctx, { exerciseId: "ex:d12-c2", level: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("leaked_answer");
    // bài nhận diện thanh/âm: không dùng gợi ý AI
    const r2 = await exerciseHint(ctx, { exerciseId: "ex:d01-p1", level: 1 });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.reason).toBe("not_supported");
  });

  it("ngân sách lượt gọi mỗi ngày", async () => {
    const { ctx } = newCtx();
    onboard(ctx);
    ctx.db.prepare("UPDATE user_profile SET data = json_set(data, '$.aiBudget.maxCallsPerDay', 1)").run();
    setLlmAdapter(new FakeAdapter(() => ({ hintVi: "Nhớ lại quy tắc." })));
    expect((await exerciseHint(ctx, { exerciseId: "ex:d03-c1", level: 1 })).ok).toBe(true);
    const r = await exerciseHint(ctx, { exerciseId: "ex:d04-c1", level: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("budget_exceeded");
  });
});

describe("gợi ý AI mặc định tắt", () => {
  it("không có AI_HINTS=on → không gọi model", async () => {
    const { ctx } = newCtx();
    onboard(ctx);
    const fake = new FakeAdapter(() => ({ hintVi: "x" }));
    setLlmAdapter(fake);
    process.env.AI_HINTS = "off";
    const r = await exerciseHint(ctx, { exerciseId: "ex:d12-c2", level: 1 });
    process.env.AI_HINTS = "on";
    expect(r.ok).toBe(false);
    expect(fake.calls).toBe(0);
  });
});

describe("hậu kiểm", () => {
  it("leaksTone nhận ra gợi ý nêu thanh của đáp án", () => {
    expect(leaksTone("Chữ này mang thanh 1", [1])).toBe(true);
    expect(leaksTone("Nhớ quy tắc biến điệu thanh 3", [1])).toBe(false);
    expect(leaksTone("thanh ngang", [1])).toBe(true);
  });
  it("checkChinese đánh dấu chữ chưa học và sinh pinyin", () => {
    const c = checkChinese("我想喝咖啡", new Set(["我", "想", "喝"]));
    expect(c.unknown).toEqual(["咖", "啡"]);
    expect(c.pinyin).toContain("xiǎng");
  });
});

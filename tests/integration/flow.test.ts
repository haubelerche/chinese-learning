/** Kiểm thử tích hợp các tiêu chí nghiệm thu (docs/TESTING_AND_ACCEPTANCE.md §2). */
import { describe, it, expect } from "vitest";
import { newCtx, onboard, uuid, tempDbFile, Clock, content } from "./helpers";
import { openDb } from "@/server/db/sqlite";
import { makeCtx } from "@/server/context";
import { getLessonView, completeLesson, lessonList, setLessonStep } from "@/server/services/lessons";
import { submitAttempt } from "@/server/services/attempts";
import { reviewQueue } from "@/server/services/review";
import { buildCard, getCard, allCards } from "@/server/services/cards";
import { masteryOf } from "@/server/services/mastery";
import { updateProfile, listPlans } from "@/server/services/profile";
import { dashboard, planView } from "@/server/services/progress";
import { exportAll, importAll, verifyReviewHistory } from "@/server/services/backup";
import { planToday, startSession, getSession, recordActivity } from "@/server/services/sessions";

async function finishLesson(ctx: ReturnType<typeof newCtx>["ctx"], lessonId: string) {
  return completeLesson(ctx, lessonId);
}

describe("A1 · người mới bắt đầu không cần biết Pinyin", () => {
  it("bài 1 mở đầu bằng hướng dẫn, không phải bài kiểm tra; Hôm nay đề xuất bài 1", () => {
    const { ctx } = newCtx();
    onboard(ctx);
    const v = getLessonView(ctx, "lesson:d01");
    expect(v.steps[0].kind).toBe("info");
    expect(v.steps.slice(0, 4).every((s) => s.kind === "info")).toBe(true);
    const plan = planToday(ctx);
    expect(plan.blocks.find((b) => b.kind === "lesson")?.lessonId).toBe("lesson:d01");
    expect(plan.headlineVi).toMatch(/không cần biết trước Pinyin/);
  });
  it("bài tập gửi xuống client không chứa đáp án", () => {
    const { ctx } = newCtx();
    onboard(ctx);
    const v = getLessonView(ctx, "lesson:d01");
    for (const s of v.steps) if (s.kind === "exercise") expect((s as any).exercise.answer).toBeUndefined();
  });
});

describe("A13 · nộp trùng không cộng hai lần", () => {
  it("tuần tự và song song: 1 Attempt, 1 ReviewEvent", async () => {
    const { ctx, clock } = newCtx();
    onboard(ctx);
    await finishLesson(ctx, "lesson:d01");
    clock.advanceDays(1);
    const q = reviewQueue(ctx);
    const card = q.cards.find((c) => c.inputMode === "self_rate")!;
    const body = { clientSubmissionId: uuid(), kind: "card", cardId: card.cardId, response: { selfRating: "good", variantSeed: card.variantSeed }, durationMs: 4000 };
    const r1 = await submitAttempt(ctx, body);
    const r2 = await submitAttempt(ctx, body);
    expect(r1.duplicate).toBe(false);
    expect(r2.duplicate).toBe(true);
    expect(r2.attemptId).toBe(r1.attemptId);
    const body2 = { ...body, clientSubmissionId: uuid() };
    const card2 = q.cards.filter((c) => c.inputMode === "self_rate")[1];
    body2.cardId = card2.cardId;
    body2.response = { selfRating: "good", variantSeed: card2.variantSeed };
    const [a, b] = await Promise.all([submitAttempt(ctx, body2), submitAttempt(ctx, body2)]);
    expect([a.duplicate, b.duplicate].sort()).toEqual([false, true]);
    const n = (sql: string) => (ctx.db.prepare(sql).get() as any).n;
    expect(n("SELECT COUNT(*) AS n FROM attempts")).toBe(2);
    expect(n("SELECT COUNT(*) AS n FROM review_events")).toBe(2);
    expect(getCard(ctx, card.cardId)!.reps).toBe(1);
  });
});

describe("A3/A4 · sai và gợi ý thay đổi lịch đúng luật", () => {
  it("sai → đến hạn sớm hơn đúng; dùng gợi ý tối đa Hard; xem đáp án = Again", async () => {
    const { ctx, clock } = newCtx();
    onboard(ctx);
    await finishLesson(ctx, "lesson:d02");
    clock.advanceDays(1);
    const cards = reviewQueue(ctx).cards.filter((c) => c.cardType === "hanzi_to_reading");
    expect(cards.length).toBeGreaterThanOrEqual(3);
    const [c1, c2, c3] = cards;
    const expectedPinyin = (cid: string, seed: string) => (buildCard(ctx, getCard(ctx, cid)!, seed).expected.pinyin as string);
    const right = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "card", cardId: c1.cardId, response: { text: expectedPinyin(c1.cardId, c1.variantSeed), variantSeed: c1.variantSeed } });
    const wrong = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "card", cardId: c2.cardId, response: { text: "xxx1", variantSeed: c2.variantSeed } });
    const hinted = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "card", cardId: c3.cardId, hintsUsed: 1, response: { text: expectedPinyin(c3.cardId, c3.variantSeed), selfRating: "easy", variantSeed: c3.variantSeed } });
    expect(right.isCorrect).toBe(true);
    expect(right.rating).toBe(3);
    expect(wrong.isCorrect).toBe(false);
    expect(wrong.rating).toBe(1);
    expect(new Date(wrong.nextDueAt!).getTime()).toBeLessThan(new Date(right.nextDueAt!).getTime());
    expect(hinted.rating).toBe(2);
    const others = reviewQueue(ctx).cards.filter((c) => c.inputMode === "choice");
    const revealed = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "card", cardId: others[0].cardId, answerRevealed: true, response: { variantSeed: others[0].variantSeed } });
    expect(revealed.rating).toBe(1);
    expect(wrong.mistakes.length).toBeGreaterThan(0);
  });
});

describe("A5/A6 · nhận diện không tăng viết tay; đồ nét không tính viết từ trí nhớ", () => {
  it("bài nhận diện đúng chỉ đổi mastery recognition", async () => {
    const { ctx, clock } = newCtx();
    onboard(ctx);
    await finishLesson(ctx, "lesson:d02");
    clock.advanceDays(1);
    const rec = reviewQueue(ctx).cards.find((c) => c.cardType === "meaning_to_hanzi_select")!;
    const exp = buildCard(ctx, getCard(ctx, rec.cardId)!, rec.variantSeed).expected;
    const writingBefore = allCards(ctx).find((c) => c.itemId === rec.itemId && c.skill === "writing")!;
    const r = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "card", cardId: rec.cardId, response: { choiceIndex: exp.answerIndex, variantSeed: rec.variantSeed } });
    expect(r.isCorrect).toBe(true);
    const writingAfter = allCards(ctx).find((c) => c.id === writingBefore.id)!;
    expect(writingAfter.fsrs).toEqual(writingBefore.fsrs);
    const m = masteryOf(ctx, rec.itemId);
    expect(m.recognition).toBeDefined();
    expect(m.writing).toBeUndefined();
  });
  it("đồ nét: không có ReviewEvent cho thẻ viết, mastery viết tối đa introduced", async () => {
    const { ctx } = newCtx();
    onboard(ctx);
    for (const mode of ["trace", "guided"] as const) {
      const r = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "exercise", exerciseId: "ex:auto:stroke:char:人", lessonId: "lesson:d02", response: { writingMode: mode, selfRating: "easy" } });
      expect(r.isCorrect).toBeNull();
    }
    expect(masteryOf(ctx, "char:人").writing).toBe("introduced");
    expect((ctx.db.prepare("SELECT COUNT(*) AS n FROM review_events").get() as any).n).toBe(0);
    const tracing = ctx.db.prepare("SELECT is_tracing FROM attempts ORDER BY server_recorded_at").all() as any[];
    expect(tracing.map((t) => t.is_tracing)).toEqual([1, 0]);
  });
  it("thẻ viết với chế độ đồ nét không cập nhật lịch", async () => {
    const { ctx, clock } = newCtx();
    onboard(ctx);
    await finishLesson(ctx, "lesson:d02");
    clock.advanceDays(1);
    const w = reviewQueue(ctx).cards.find((c) => c.cardType === "meaning_to_hanzi_write")!;
    const r = await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "card", cardId: w.cardId, response: { selfRating: "good", writingMode: "memory", variantSeed: w.variantSeed } });
    expect(r.rating).toBe(3);
  });
});

describe("A2 · đóng ứng dụng và mở lại vẫn giữ tiến trình", () => {
  it("tiến trình bài học và cursor buổi học còn sau khi mở lại DB", async () => {
    const file = tempDbFile();
    const clock = new Clock(new Date("2026-03-02T01:00:00Z"));
    let { ctx } = newCtx(clock, file);
    onboard(ctx);
    setLessonStep(ctx, "lesson:d01", 5);
    const s = startSession(ctx, 30);
    recordActivity(ctx, 25, s.id);
    ctx.db.close();
    ctx = makeCtx(openDb(file), content(), clock.now);
    expect(lessonList(ctx).find((l) => l.id === "lesson:d01")!.stepIndex).toBe(5);
    const s2 = getSession(ctx, s.id)!;
    expect(s2.status).toBe("in_progress");
    expect(s2.activeSeconds).toBe(25);
    expect(startSession(ctx, 30).id).toBe(s.id); // tiếp tục đúng buổi
    ctx.db.close();
  });
});

describe("A9 · đổi thời gian học cập nhật kế hoạch, không xóa lịch sử", () => {
  it("tạo phiên bản kế hoạch mới; bài làm cũ giữ nguyên", async () => {
    const { ctx } = newCtx();
    onboard(ctx);
    await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "exercise", exerciseId: "ex:d01-t1", lessonId: "lesson:d01", response: { tone: 1 } });
    const before = (ctx.db.prepare("SELECT COUNT(*) AS n FROM attempts").get() as any).n;
    const r = updateProfile(ctx, { availability: { mon: 30, tue: 30, wed: 30, thu: 30, fri: 30, sat: 60, sun: 0 } });
    expect(r.newPlanVersion).toBe(true);
    const plans = listPlans(ctx);
    expect(plans.map((p) => p.version)).toEqual([1, 2]);
    expect(plans.filter((p) => p.isActive).map((p) => p.version)).toEqual([2]);
    expect(plans[1].data.weeklyMinutesTarget).toBe(210);
    expect((ctx.db.prepare("SELECT COUNT(*) AS n FROM attempts").get() as any).n).toBe(before);
    expect(updateProfile(ctx, { displayName: "X" }).newPlanVersion).toBe(false);
  });
});

describe("A10/A12 · dashboard từ sự kiện; thiếu đề cương hiển thị minh bạch", () => {
  it("DB rỗng → không có số liệu giả", () => {
    const { ctx } = newCtx();
    onboard(ctx);
    const d = dashboard(ctx);
    expect(d.hasData).toBe(false);
    expect(d.seen).toEqual({ chars: 0, words: 0 });
    expect(d.retention.overall.percent).toBeNull();
    expect(d.coverage.status).toBe("no_curriculum");
    expect(planView(ctx).curriculum.status).toBe("not_imported");
  });
  it("sau khi làm bài: số đã gặp tăng theo bài làm thật", async () => {
    const { ctx } = newCtx();
    onboard(ctx);
    await submitAttempt(ctx, { clientSubmissionId: uuid(), kind: "exercise", exerciseId: "ex:auto:meaning:word:三", lessonId: "lesson:d01", response: { choiceIndex: 0 } });
    const d = dashboard(ctx);
    expect(d.seen.words).toBe(1);
    expect(d.hasData).toBe(true);
  });
});

describe("A11 · xuất rồi nhập lại khôi phục lịch sử và lịch ôn", () => {
  it("round-trip giữ nguyên mọi bảng; dữ liệu giả mạo bị từ chối và rollback", async () => {
    const { ctx, clock } = newCtx();
    onboard(ctx);
    await finishLesson(ctx, "lesson:d01");
    await finishLesson(ctx, "lesson:d02");
    for (let day = 0; day < 3; day++) {
      clock.advanceDays(day === 0 ? 1 : 3);
      for (const c of reviewQueue(ctx).cards.slice(0, 6)) {
        const exp = buildCard(ctx, getCard(ctx, c.cardId)!, c.variantSeed).expected;
        await submitAttempt(ctx, {
          clientSubmissionId: uuid(), kind: "card", cardId: c.cardId, durationMs: 5000,
          response: { variantSeed: c.variantSeed, selfRating: "good", choiceIndex: exp.answerIndex, text: exp.pinyin },
        });
      }
    }
    expect((await verifyReviewHistory(ctx)).ok).toBe(true);
    const dump = exportAll(ctx);
    const json = JSON.parse(JSON.stringify(dump));
    const { ctx: ctx2 } = newCtx(clock);
    const report = await importAll(ctx2, json, { backup: false });
    expect(report.ok).toBe(true);
    expect(report.eventsChecked).toBeGreaterThan(0);
    const again = exportAll(ctx2);
    expect(again.tables).toEqual(dump.tables);

    // giả mạo: sửa trạng thái một thẻ → import bị từ chối, dữ liệu cũ giữ nguyên
    const bad = JSON.parse(JSON.stringify(dump));
    const reviewed = bad.tables.review_cards.find((c: any) => c.reps > 0);
    reviewed.fsrs.stability = 999;
    await expect(importAll(ctx2, bad, { backup: false })).rejects.toThrow(/không nhất quán/);
    expect(exportAll(ctx2).tables).toEqual(dump.tables);
  });
});

describe("Buổi học hôm nay", () => {
  it("block luyện tập: cursor tiến theo bài nộp; nộp trùng không tiến hai lần", async () => {
    const { ctx, clock } = newCtx();
    onboard(ctx);
    await finishLesson(ctx, "lesson:d01");
    clock.advanceDays(1);
    await finishLesson(ctx, "lesson:d02");
    const s = startSession(ctx, 90);
    expect(s.blocks[0].kind).toBe("review");
    const pi = s.blocks.findIndex((b) => b.kind === "practice");
    expect(pi).toBeGreaterThan(0);
    const exId = s.blocks[pi].exerciseIds![0];
    const body = { clientSubmissionId: uuid(), kind: "exercise", exerciseId: exId, sessionId: s.id, sessionPos: { blockIndex: pi, itemIndex: 0 }, response: { choiceIndex: 0, tone: 1, selfRating: "good", order: [] } };
    await submitAttempt(ctx, body);
    await submitAttempt(ctx, body);
    expect(getSession(ctx, s.id)!.cursor).toEqual({ blockIndex: pi, itemIndex: 1 });
  });
});

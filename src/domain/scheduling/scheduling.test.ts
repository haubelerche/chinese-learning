import { describe, it, expect } from "vitest";
import { computeRating, Rating } from "./rating";
import { getScheduler, newCardState, reviewCardState } from "./fsrs";
import { computeMastery } from "./mastery";
import { buildReviewQueue, conflicts, type QueueCard } from "./queue";

const T0 = new Date("2026-01-01T02:00:00.000Z");

describe("computeRating (rules.rating.v1)", () => {
  const base = { hintsUsed: 0, answerRevealed: false, skill: "meaning" };
  it("xem đáp án → Again dù tự chấm Easy", () => {
    expect(computeRating({ ...base, isCorrect: true, answerRevealed: true, selfRating: "easy" })).toBe(Rating.Again);
  });
  it("sai → Again", () => {
    expect(computeRating({ ...base, isCorrect: false, selfRating: "good" })).toBe(Rating.Again);
  });
  it("dùng gợi ý → tối đa Hard dù tự chấm Easy", () => {
    expect(computeRating({ ...base, isCorrect: true, hintsUsed: 1, selfRating: "easy" })).toBe(Rating.Hard);
    expect(computeRating({ ...base, isCorrect: true, hintsUsed: 2 })).toBe(Rating.Hard);
  });
  it("đúng không gợi ý → selfRating hoặc Good", () => {
    expect(computeRating({ ...base, isCorrect: true })).toBe(Rating.Good);
    expect(computeRating({ ...base, isCorrect: true, selfRating: "easy" })).toBe(Rating.Easy);
  });
  it("đồ nét không cập nhật thẻ viết", () => {
    expect(computeRating({ ...base, skill: "writing", isCorrect: true, isTracing: true, selfRating: "good" })).toBeNull();
  });
  it("bài không chấm được (isCorrect null) không cập nhật lịch", () => {
    expect(computeRating({ ...base, isCorrect: null })).toBeNull();
  });
});

describe("FSRS wrapper", () => {
  it("trả lời sai làm thẻ đến hạn sớm hơn trả lời đúng (cùng trạng thái đầu)", async () => {
    const s = await getScheduler();
    const c0 = newCardState(s, T0, T0);
    const g1 = reviewCardState(s, c0, Rating.Good, T0).after;
    const t1 = new Date(g1.dueAt);
    const good = reviewCardState(s, g1, Rating.Good, t1).after;
    const again = reviewCardState(s, g1, Rating.Again, t1).after;
    expect(new Date(again.dueAt).getTime()).toBeLessThan(new Date(good.dueAt).getTime());
    expect(again.lapses).toBe(g1.lapses + 1);
    expect(good.lapses).toBe(g1.lapses);
  });
  it("Hard cho khoảng cách ngắn hơn Good", async () => {
    const s = await getScheduler();
    const c0 = newCardState(s, T0, T0);
    const g1 = reviewCardState(s, c0, Rating.Good, T0).after;
    const t1 = new Date(g1.dueAt);
    const hard = reviewCardState(s, g1, Rating.Hard, t1).after;
    const good = reviewCardState(s, g1, Rating.Good, t1).after;
    expect(new Date(hard.dueAt).getTime()).toBeLessThan(new Date(good.dueAt).getTime());
  });
  it("trạng thái sau khi serialize JSON vẫn review được và cho kết quả giống hệt", async () => {
    const s = await getScheduler();
    const c0 = newCardState(s, T0, T0);
    const g1 = reviewCardState(s, c0, Rating.Good, T0).after;
    const round = JSON.parse(JSON.stringify(g1));
    const t1 = new Date(g1.dueAt);
    expect(reviewCardState(s, round, Rating.Good, t1).after).toEqual(reviewCardState(s, g1, Rating.Good, t1).after);
  });
  it("thẻ mới có thể đặt hạn vào ngày hôm sau", async () => {
    const s = await getScheduler();
    const due = new Date("2026-01-01T17:00:00.000Z");
    expect(newCardState(s, T0, due).dueAt).toBe(due.toISOString());
  });
});

describe("computeMastery (rules.mastery.v1)", () => {
  const card = (o: Partial<{ state: number; stability: number; reps: number }>) =>
    ({ state: 2, stability: 30, reps: 5, difficulty: 5, dueAt: "", lastReviewAt: null, lapses: 0, scheduledDays: 30, learningStep: 0, ...o }) as never;
  const ev = (rating: number, elapsedDays: number, extra = {}) => ({ rating, elapsedDays, beforeState: 2, hintsUsed: 0, answerRevealed: false, ...extra });

  it("chưa có gì → unseen", () => {
    expect(computeMastery({ attemptCount: 0, card: null, events: [] }).status).toBe("unseen");
  });
  it("chỉ gặp trong bài / đồ nét → introduced", () => {
    expect(computeMastery({ attemptCount: 3, card: null, events: [] }).status).toBe("introduced");
    expect(computeMastery({ attemptCount: 1, card: card({ state: 0, reps: 0, stability: 0 }), events: [] }).status).toBe("introduced");
  });
  it("một lần đúng không bao giờ thành stable", () => {
    expect(computeMastery({ attemptCount: 1, card: card({ stability: 30, reps: 1 }), events: [ev(3, 5)] }).status).not.toBe("stable");
  });
  it("stable cần stability ≥ 21 và ≥ 2 lần nhớ có độ trễ không gợi ý", () => {
    const events = [ev(3, 4), ev(3, 10)];
    expect(computeMastery({ attemptCount: 3, card: card({ stability: 25 }), events }).status).toBe("stable");
    const withHints = [ev(2, 4, { hintsUsed: 1 }), ev(3, 10)];
    expect(computeMastery({ attemptCount: 3, card: card({ stability: 25 }), events: withHints }).status).toBe("reviewing");
  });
  it("relearning → learning", () => {
    expect(computeMastery({ attemptCount: 3, card: card({ state: 3, stability: 2 }), events: [ev(1, 5)] }).status).toBe("learning");
  });
});

describe("buildReviewQueue (chống lộ đáp án)", () => {
  const now = new Date("2026-02-01T00:00:00Z");
  const mk = (id: string, itemId: string, related: string[] = [], dueAt = "2026-01-30T00:00:00Z"): QueueCard => ({
    id, itemId, skill: "meaning", dueAt, scheduledDays: 1, lastReviewAt: "2026-01-29T00:00:00Z", lapses: 0, relatedItemIds: related,
  });

  it("chỉ lấy thẻ đến hạn", () => {
    const r = buildReviewQueue({ cards: [mk("a", "word:你"), mk("b", "word:好", [], "2026-03-01T00:00:00Z")], now });
    expect(r.queue.map((c) => c.id)).toEqual(["a"]);
  });
  it("hai thẻ cùng item cách nhau ít nhất K thẻ", () => {
    const cards = [
      mk("a1", "word:你好", ["char:你", "char:好"]),
      mk("a2", "word:你好", ["char:你", "char:好"]),
      ...["一", "二", "三", "四", "五", "六"].map((h, i) => mk(`x${i}`, `word:${h}`)),
    ];
    const r = buildReviewQueue({ cards, now, minGap: 5 });
    const ids = r.queue.map((c) => c.id);
    const i1 = ids.indexOf("a1");
    const i2 = ids.indexOf("a2");
    expect(i1).toBeGreaterThanOrEqual(0);
    expect(i2).toBeGreaterThanOrEqual(0);
    expect(Math.abs(i2 - i1)).toBeGreaterThan(5);
  });
  it("không xếp được thì dời sang buổi sau thay vì đặt liền nhau", () => {
    const r = buildReviewQueue({ cards: [mk("a1", "word:你"), mk("a2", "word:你")], now, minGap: 5 });
    expect(r.queue).toHaveLength(1);
    expect(r.deferred).toHaveLength(1);
  });
  it("ít mục: giảm khoảng cách thay vì dời gần hết thẻ", () => {
    const cards = ["一", "二", "三"].flatMap((h) => [mk(`${h}1`, `word:${h}`), mk(`${h}2`, `word:${h}`)]);
    const r = buildReviewQueue({ cards, now, minGap: 5 });
    expect(r.queue).toHaveLength(6);
    expect(r.gap).toBe(2);
    const ids = r.queue.map((c) => c.itemId);
    for (let k = 1; k < ids.length; k++) expect(ids[k]).not.toBe(ids[k - 1]);
  });
  it("thẻ của từ và thẻ của chữ trong từ được coi là liên quan", () => {
    expect(conflicts(mk("w", "word:你好", ["char:你", "char:好"]), mk("c", "char:你"))).toBe(true);
    expect(conflicts(mk("w", "word:你好", ["char:你"]), mk("c", "char:人"))).toBe(false);
  });
  it("ưu tiên điều kiện tiên quyết của bài mới", () => {
    const r = buildReviewQueue({ cards: [mk("a", "word:一"), mk("b", "word:人")], now, prerequisiteItemIds: new Set(["word:人"]) });
    expect(r.queue[0].id).toBe("b");
  });
  it("giới hạn buổi học: phần vượt vào overflow", () => {
    const cards = ["一", "二", "三"].map((h, i) => mk(`x${i}`, `word:${h}`));
    const r = buildReviewQueue({ cards, now, limit: 2 });
    expect(r.queue).toHaveLength(2);
    expect(r.overflow).toHaveLength(1);
  });
});

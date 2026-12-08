import { describe, it, expect } from "vitest";
import { assessBacklog, composeToday, type ComposeInput } from "./composer";
import { buildPlan, forecast } from "../planning/plan";
import { computeMetrics, ratio } from "../metrics/metrics";
import { localDate, startOfLocalDay, weekStart, addDays } from "@/lib/time";

const base: ComposeInput = {
  minutes: 90, weekdayIndex: 1, dueCount: 30, avgSecondsPerCard: 12,
  nextLesson: { id: "lesson:d02", titleVi: "Bài 2", estimatedMinutes: 30, isReviewDay: false, stepIndex: 0, totalSteps: 40 },
  weeklyMacroSeconds: { listening: 60, speaking: 60, reading: 60, writing: 60 },
  daysSinceLastStudy: 1, micAvailable: true,
  practiceAvailable: { listening: 10, speaking: 5, reading: 10, writing: 5 }, isFirstEver: false,
};

describe("assessBacklog (rules.backlog.v1)", () => {
  it("bình thường / giảm 50% / tạm dừng mục mới theo ngưỡng 1.5× và 3×", () => {
    expect(assessBacklog(50, 12, 20).level).toBe("normal"); // 10 phút
    const reduced = assessBacklog(200, 12, 20); // 40 phút > 30
    expect(reduced.level).toBe("reduced");
    expect(reduced.newItemFactor).toBe(0.5);
    expect(reduced.reasonVi).toMatch(/200 thẻ/);
    const paused = assessBacklog(400, 12, 20); // 80 phút > 60
    expect(paused.level).toBe("paused");
    expect(paused.newItemFactor).toBe(0);
  });
});

describe("composeToday", () => {
  it("mỗi block có lý do; ôn trước bài mới", () => {
    const r = composeToday(base);
    expect(r.blocks[0].kind).toBe("review");
    expect(r.blocks.some((b) => b.kind === "lesson")).toBe(true);
    for (const b of r.blocks) expect(b.reasonVi.length).toBeGreaterThan(5);
  });
  it("tồn đọng quá lớn → không đưa bài mới, giải thích lý do", () => {
    const r = composeToday({ ...base, dueCount: 1000 });
    expect(r.blocks.some((b) => b.kind === "lesson")).toBe(false);
    expect(r.notesVi.join(" ")).toMatch(/tạm dừng bài mới/);
  });
  it("quay lại sau nghỉ: giới hạn số thẻ, không dồn hết", () => {
    const r = composeToday({ ...base, minutes: 30, dueCount: 300, daysSinceLastStudy: 6 });
    const review = r.blocks.find((b) => b.kind === "review")!;
    expect(review.reviewLimit!).toBeLessThan(300);
    expect(r.returning).toBe(true);
  });
  it("từ thứ Năm, kỹ năng chưa luyện trong tuần được chèn vào", () => {
    const r = composeToday({ ...base, minutes: 15, weekdayIndex: 4, weeklyMacroSeconds: { listening: 0, speaking: 100, reading: 100, writing: 100 } });
    expect(r.blocks.some((b) => b.macro === "listening")).toBe(true);
  });
  it("không micro → ghi chú thay thế, không lỗi", () => {
    const r = composeToday({ ...base, micAvailable: false });
    expect(r.notesVi.join(" ")).toMatch(/Micro/);
  });
  it("người mới: tiêu đề nói rõ không cần biết Pinyin", () => {
    const r = composeToday({ ...base, dueCount: 0, isFirstEver: true, daysSinceLastStudy: null });
    expect(r.headlineVi).toMatch(/không cần biết trước Pinyin/);
  });
});

describe("plan & forecast", () => {
  const profile = { startDate: "2026-01-05", targetDate: "2028-01-05", goal: "both" as const, availability: { mon: 90, tue: 90, wed: 90, thu: 90, fri: 90, sat: 90, sun: 0 } };
  it("5 giai đoạn, chỉ giai đoạn 1 có nội dung", () => {
    const p = buildPlan(profile);
    expect(p.phases).toHaveLength(5);
    expect(p.weeklyMinutesTarget).toBe(540);
    expect(p.phases.filter((x) => x.contentStatus === "available").map((x) => x.key)).toEqual(["p1"]);
    expect(p.disclaimerVi).toMatch(/không cam kết/);
  });
  it("chưa có dữ liệu → không dự báo", () => {
    const f = forecast({ today: "2026-01-06", weeklyMinutesTarget: 540, weeks: [], lessonsRemaining: 14, lessonsTotal: 14, plannedLessonsPerWeek: 6, starterPhaseEnd: "2026-03-06", delayedRetention: { correct: 0, total: 0 } });
    expect(f.status).toBe("insufficient_data");
  });
  it("chậm tiến độ → 3 lựa chọn, không tự đổi mục tiêu", () => {
    const f = forecast({
      today: "2026-02-20", weeklyMinutesTarget: 540, weeks: [{ weekStart: "2026-02-09", minutes: 60, lessonsCompleted: 1 }],
      lessonsRemaining: 12, lessonsTotal: 14, plannedLessonsPerWeek: 6, starterPhaseEnd: "2026-03-06", delayedRetention: { correct: 0, total: 0 },
    });
    expect(f.status).toBe("behind");
    expect(f.options.map((o) => o.key)).toEqual(["increase_time", "reduce_load", "move_target"]);
  });
});

describe("metrics", () => {
  it("N nhỏ → không hiển thị phần trăm", () => {
    expect(ratio(3, 4).percent).toBeNull();
    expect(ratio(18, 20).percent).toBe(90);
  });
  it("không có sự kiện → không có số liệu giả", () => {
    const m = computeMetrics({
      today: "2026-01-10", studyTimeByDate: {}, attempts: [], mastery: [], events: [], cardsDue: [], mistakesOpen: [],
      weeklyMinutesTarget: 540, weekStart: "2026-01-05", lessonsCompletedThisWeek: 0, plannedLessonsPerWeek: 6, curriculum: null,
    });
    expect(m.hasData).toBe(false);
    expect(m.retention.overall.percent).toBeNull();
    expect(m.coverage.status).toBe("no_curriculum");
    expect(m.seen).toEqual({ chars: 0, words: 0 });
  });
  it("nhận diện ổn định nhưng viết chưa học → hai số khác nhau", () => {
    const m = computeMetrics({
      today: "2026-01-10", studyTimeByDate: { "2026-01-10": 600 }, attempts: [], events: [], cardsDue: [], mistakesOpen: [],
      mastery: [{ itemId: "char:人", skill: "recognition", status: "stable" }, { itemId: "char:人", skill: "writing", status: "unseen" }],
      weeklyMinutesTarget: 540, weekStart: "2026-01-05", lessonsCompletedThisWeek: 0, plannedLessonsPerWeek: 6, curriculum: null,
    });
    expect(m.masteryBySkill.recognition.stable).toBe(1);
    expect(m.masteryBySkill.writing.stable).toBe(0);
  });
  it("tỷ lệ nhớ chỉ tính lần ôn có độ trễ ở trạng thái Review", () => {
    const events = [
      ...Array.from({ length: 20 }, () => ({ rating: 3, beforeState: 2, elapsedDays: 3, skill: "meaning" })),
      ...Array.from({ length: 10 }, () => ({ rating: 1, beforeState: 1, elapsedDays: 0.01, skill: "meaning" })),
    ];
    const m = computeMetrics({
      today: "2026-01-10", studyTimeByDate: {}, attempts: [], mastery: [], events, cardsDue: [], mistakesOpen: [],
      weeklyMinutesTarget: 540, weekStart: "2026-01-05", lessonsCompletedThisWeek: 0, plannedLessonsPerWeek: 6, curriculum: null,
    });
    expect(m.retention.overall).toEqual({ correct: 20, total: 20, percent: 100 });
  });
});

describe("time (múi giờ người học)", () => {
  it("ranh giới ngày theo Asia/Ho_Chi_Minh", () => {
    // 16:59Z = 23:59 VN ; 17:01Z = 00:01 VN hôm sau
    expect(localDate(new Date("2026-01-10T16:59:00Z"), "Asia/Ho_Chi_Minh")).toBe("2026-01-10");
    expect(localDate(new Date("2026-01-10T17:01:00Z"), "Asia/Ho_Chi_Minh")).toBe("2026-01-11");
    expect(startOfLocalDay("2026-01-11", "Asia/Ho_Chi_Minh").toISOString()).toBe("2026-01-10T17:00:00.000Z");
  });
  it("múi giờ khác (có DST)", () => {
    expect(localDate(new Date("2026-07-01T03:00:00Z"), "America/New_York")).toBe("2026-06-30");
    expect(startOfLocalDay("2026-07-01", "America/New_York").toISOString()).toBe("2026-07-01T04:00:00.000Z");
  });
  it("tuần bắt đầu thứ Hai", () => {
    expect(weekStart("2026-11-15")).toBe("2026-11-09"); // CN
    expect(weekStart("2026-11-10")).toBe("2026-11-09");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

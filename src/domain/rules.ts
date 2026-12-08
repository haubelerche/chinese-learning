/**
 * QUY TẮC SẢN PHẨM (product rules) — không phải chuẩn chính thức.
 * Mọi ngưỡng có id + version; UI hiển thị nhãn "Quy tắc của ứng dụng".
 * Đặc tả: docs/LEARNING_ENGINE.md
 */
export const RULES = {
  rating: { id: "rules.rating", version: "v1" },
  mastery: {
    id: "rules.mastery",
    version: "v1",
    learningStabilityDays: 7,
    stableStabilityDays: 21,
    delayedMinElapsedDays: 3,
    delayedSuccessesForStable: 2,
  },
  backlog: {
    id: "rules.backlog",
    version: "v1",
    reduceFactor: 1.5,
    pauseFactor: 3,
    defaultSecondsPerCard: 12,
    absenceDays: 3,
  },
  antiLeak: { id: "rules.antiLeak", version: "v1", minGap: 5 },
  scheduler: { id: "rules.scheduler", version: "fsrs-7/ts-fsrs-6", desiredRetention: 0.9, enableFuzz: false },
  composer: {
    id: "rules.composer",
    version: "v1",
    /** phút: [ôn, bài mới (Hán tự + từ + ngữ pháp), nghe, nói, đọc/viết] */
    allocation: {
      15: [7, 8, 0, 0, 0],
      30: [12, 12, 3, 3, 0],
      60: [15, 25, 8, 6, 6],
      90: [20, 35, 15, 10, 10],
    } as Record<number, [number, number, number, number, number]>,
    minutesPerPracticeExercise: 0.75,
    weeklyCheckFromWeekday: 4, // thứ Năm (0 = Chủ nhật)
  },
  metrics: { id: "rules.metrics", version: "v1", minSampleForPercent: 20 },
  phaseGate: {
    starter: {
      id: "rules.phaseGate.starter",
      version: "v1",
      minLessonsCompleted: 14,
      minAssessmentAccuracy: 0.8,
      minAssessmentSample: 8,
      descriptionVi:
        "Hoàn thành 14 bài nhập môn và đạt ≥ 80% ở các bài đánh giá chưa gặp (ít nhất 8 câu). Đây là quy tắc của ứng dụng, không phải chuẩn HSK.",
    },
  },
  mistakes: { id: "rules.mistakes", version: "v1", correctToResolve: 2 },
} as const;

export const RULE_LABEL_VI = "Quy tắc của ứng dụng";

/** Chỉ số dashboard — tính từ sự kiện thật. Định nghĩa: docs/LEARNING_ENGINE.md §9. */
import { RULES } from "../rules";
import type { MasteryStatus } from "../scheduling/mastery";
import { addDays } from "@/lib/time";

export const METRIC_DEFINITIONS: Record<string, string> = {
  studyTime: "Tổng thời gian có tương tác học (không tính thời gian mở tab không thao tác), theo ngày/tuần ở múi giờ của bạn.",
  seen: "Số chữ/từ đã có ít nhất một lần làm bài (ở bất kỳ năng lực nào).",
  stable: "Số chữ/từ ở trạng thái “ghi nhớ tốt” của năng lực đó: độ ổn định FSRS ≥ 21 ngày, ≥ 2 lần nhớ đúng sau ≥ 3 ngày không gợi ý, lần gần nhất không quên. (Quy tắc của ứng dụng)",
  skillResults: "Tỷ lệ đúng trên các bài đánh giá chưa gặp (pool assessment) trong 4 tuần gần nhất. Kết quả luyện tập hiển thị riêng.",
  coverage: "Số mục của đề cương đã chọn có năng lực “nghĩa” ở mức ≥ đang ôn, trên tổng số mục của đề cương. Chỉ tính khi đã nhập đề cương.",
  retention: "Trong các lần ôn thẻ đã ở trạng thái “ôn” với khoảng cách ≥ 1 ngày: tỷ lệ không chọn “Quên”.",
  mistakes: "Lỗi đang mở, sắp theo số lần lặp và thời điểm gần nhất.",
  upcoming: "Số thẻ đến hạn mỗi ngày trong 7 ngày tới (theo múi giờ của bạn).",
  planProgress: "Phút học và số bài hoàn thành trong tuần so với kế hoạch tuần.",
};

export interface Ratio {
  correct: number;
  total: number;
  /** null khi N < ngưỡng tối thiểu */
  percent: number | null;
}

export function ratio(correct: number, total: number): Ratio {
  return { correct, total, percent: total >= RULES.metrics.minSampleForPercent ? Math.round((100 * correct) / total) : null };
}

export interface MetricsInput {
  today: string;
  studyTimeByDate: Record<string, number>; // seconds
  attempts: { itemIds: string[]; targetSkill: string | null; macroSkill: string | null; pool: string; isCorrect: boolean | null; localDate: string; durationMs: number }[];
  mastery: { itemId: string; skill: string; status: MasteryStatus }[];
  events: { rating: number; beforeState: number; elapsedDays: number; skill: string }[];
  cardsDue: { dueLocalDate: string }[];
  mistakesOpen: { kind: string; itemId: string; detailVi: string; occurrences: number; lastSeenAt: string; status: string }[];
  weeklyMinutesTarget: number;
  weekStart: string;
  lessonsCompletedThisWeek: number;
  plannedLessonsPerWeek: number;
  curriculum: { versionId: string; itemIds: string[] } | null;
}

const SKILLS = ["recognition", "meaning", "reading", "listening", "writing", "usage"] as const;
const MACROS = ["listening", "speaking", "reading", "writing"] as const;

export function computeMetrics(i: MetricsInput) {
  const sum = (dates: string[]) => dates.reduce((s, d) => s + (i.studyTimeByDate[d] ?? 0), 0);
  const last7 = Array.from({ length: 7 }, (_, k) => addDays(i.today, -k));
  const thisWeek = Array.from({ length: 7 }, (_, k) => addDays(i.weekStart, k)).filter((d) => d <= i.today);
  const studyTime = {
    todaySeconds: i.studyTimeByDate[i.today] ?? 0,
    last7DaysSeconds: sum(last7),
    thisWeekSeconds: sum(thisWeek),
    totalSeconds: Object.values(i.studyTimeByDate).reduce((s, x) => s + x, 0),
    byDay: last7.reverse().map((d) => ({ date: d, seconds: i.studyTimeByDate[d] ?? 0 })),
  };

  const seenChars = new Set<string>();
  const seenWords = new Set<string>();
  for (const a of i.attempts) for (const id of a.itemIds) (id.startsWith("char:") ? seenChars : id.startsWith("word:") ? seenWords : new Set()).add(id);

  const bySkill: Record<string, Record<MasteryStatus, number>> = {};
  for (const s of SKILLS) bySkill[s] = { unseen: 0, introduced: 0, learning: 0, reviewing: 0, stable: 0 };
  for (const m of i.mastery) if (bySkill[m.skill]) bySkill[m.skill][m.status]++;

  const cutoff = addDays(i.today, -28);
  const recent = i.attempts.filter((a) => a.localDate >= cutoff && a.isCorrect !== null);
  const macroResult = (pool: string) =>
    Object.fromEntries(
      MACROS.map((m) => {
        const xs = recent.filter((a) => a.pool === pool && a.macroSkill === m);
        return [m, ratio(xs.filter((a) => a.isCorrect).length, xs.length)];
      }),
    );
  const skillResult = (pool: string) =>
    Object.fromEntries(
      SKILLS.map((s) => {
        const xs = recent.filter((a) => a.pool === pool && a.targetSkill === s);
        return [s, ratio(xs.filter((a) => a.isCorrect).length, xs.length)];
      }),
    );

  const delayed = i.events.filter((e) => e.beforeState === 2 && e.elapsedDays >= 1);
  const retention = {
    overall: ratio(delayed.filter((e) => e.rating !== 1).length, delayed.length),
    bySkill: Object.fromEntries(
      SKILLS.map((s) => {
        const xs = delayed.filter((e) => e.skill === s);
        return [s, ratio(xs.filter((e) => e.rating !== 1).length, xs.length)];
      }),
    ),
  };

  const upcoming = Array.from({ length: 7 }, (_, k) => {
    const d = addDays(i.today, k);
    return { date: d, count: i.cardsDue.filter((c) => (k === 0 ? c.dueLocalDate <= d : c.dueLocalDate === d)).length };
  });

  const weekMacroMinutes = Object.fromEntries(
    MACROS.map((m) => [m, Math.round(i.attempts.filter((a) => a.localDate >= i.weekStart && a.macroSkill === m).reduce((s, a) => s + a.durationMs, 0) / 60000)]),
  );

  let coverage: { status: "no_curriculum" } | { status: "ok"; versionId: string; covered: number; total: number } = { status: "no_curriculum" };
  if (i.curriculum) {
    const ok = new Set(i.mastery.filter((m) => m.skill === "meaning" && (m.status === "reviewing" || m.status === "stable")).map((m) => m.itemId));
    coverage = { status: "ok", versionId: i.curriculum.versionId, covered: i.curriculum.itemIds.filter((x) => ok.has(x)).length, total: i.curriculum.itemIds.length };
  }

  const mistakes = [...i.mistakesOpen].sort((a, b) => b.occurrences - a.occurrences || b.lastSeenAt.localeCompare(a.lastSeenAt)).slice(0, 20);

  return {
    hasData: i.attempts.length > 0,
    studyTime,
    seen: { chars: seenChars.size, words: seenWords.size },
    masteryBySkill: bySkill,
    results: { assessment: { byMacro: macroResult("assessment"), bySkill: skillResult("assessment") }, practice: { byMacro: macroResult("practice"), bySkill: skillResult("practice") } },
    retention,
    upcoming,
    mistakes,
    coverage,
    planProgress: {
      weekMinutes: Math.round(studyTime.thisWeekSeconds / 60),
      weeklyMinutesTarget: i.weeklyMinutesTarget,
      lessonsThisWeek: i.lessonsCompletedThisWeek,
      plannedLessonsPerWeek: i.plannedLessonsPerWeek,
      weekMacroMinutes,
    },
    definitions: METRIC_DEFINITIONS,
  };
}
export type Metrics = ReturnType<typeof computeMetrics>;

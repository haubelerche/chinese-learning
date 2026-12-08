/** Kế hoạch dài hạn + dự báo tuần. Hàm thuần. Xem docs/LEARNING_ENGINE.md §7. */
import { addDays, daysBetween } from "@/lib/time";
import { RULES } from "../rules";

export type Availability = Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", number>;

export interface PlanProfile {
  startDate: string;
  targetDate: string;
  availability: Availability;
  goal: "exam" | "communication" | "both";
}

export interface Phase {
  key: string;
  nameVi: string;
  startDate: string;
  endDate: string;
  monthLabel: string;
  goalsVi: string[];
  contentStatus: "available" | "not_available";
  scopeVi: string;
  exitCriteriaVi: string;
  exitRuleId: string | null;
}

export interface StudyPlanData {
  phases: Phase[];
  weeklyMinutesTarget: number;
  studyDaysPerWeek: number;
  disclaimerVi: string;
}

const FRAME = [
  { key: "p1", from: 0, to: 2, nameVi: "Nhập môn: phát âm, Pinyin, thanh điệu, nét cơ bản", goals: ["Đọc đúng Pinyin và 4 thanh", "Viết nét cơ bản, chữ đơn giản", "Chào hỏi, giới thiệu bản thân"] },
  { key: "p2", from: 2, to: 6, nameVi: "Củng cố nền tảng sơ cấp", goals: ["Mở rộng từ vựng và cấu trúc sơ cấp", "Nghe hội thoại ngắn", "Đọc đoạn ngắn có Pinyin hỗ trợ"] },
  { key: "p3", from: 6, to: 12, nameVi: "Trung sơ cấp: tăng nghe và đọc", goals: ["Đọc đoạn văn không Pinyin", "Nghe hội thoại đời sống", "Viết đoạn văn ngắn"] },
  { key: "p4", from: 12, to: 18, nameVi: "Mở rộng ngữ pháp, hội thoại, văn bản", goals: ["Ngữ pháp trung cấp", "Thảo luận chủ đề quen thuộc", "Đọc văn bản dài hơn"] },
  { key: "p5", from: 18, to: 24, nameVi: "Hoàn thiện phạm vi mục tiêu, luyện tổng hợp và đề", goals: ["Phủ phạm vi đề cương đã chọn", "Luyện kỹ năng tổng hợp", "Đề mô phỏng (khi đã xác minh cấu trúc)"] },
];

export function weeklyMinutes(a: Availability): number {
  return Object.values(a).reduce((s, x) => s + (x || 0), 0);
}

export function buildPlan(p: PlanProfile): StudyPlanData {
  const totalDays = Math.max(30, daysBetween(p.startDate, p.targetDate));
  const scale = totalDays / (24 * 30.44);
  const phases: Phase[] = FRAME.map((f) => {
    const startDate = addDays(p.startDate, Math.round(f.from * 30.44 * scale));
    const endDate = addDays(p.startDate, Math.round(f.to * 30.44 * scale));
    const isStarter = f.key === "p1";
    return {
      key: f.key,
      nameVi: f.nameVi,
      startDate,
      endDate,
      monthLabel: `Tháng ${Math.round(f.from * scale) + 1}–${Math.max(Math.round(f.to * scale), Math.round(f.from * scale) + 1)}`,
      goalsVi: f.goals,
      contentStatus: isStarter ? "available" : "not_available",
      scopeVi: isStarter
        ? "Nội dung nhập môn 14 ngày của ứng dụng (bản nháp) — phần đầu của giai đoạn này."
        : "Chưa có nội dung: cần nhập đề cương đã xác minh (chinesetest.cn) trước khi xây bài học.",
      exitCriteriaVi: isStarter ? RULES.phaseGate.starter.descriptionVi : "Chưa định nghĩa — phụ thuộc đề cương đã xác minh.",
      exitRuleId: isStarter ? RULES.phaseGate.starter.id : null,
    };
  });
  const studyDaysPerWeek = Object.values(p.availability).filter((x) => x > 0).length;
  return {
    phases,
    weeklyMinutesTarget: weeklyMinutes(p.availability),
    studyDaysPerWeek,
    disclaimerVi:
      "Đây là khung dự kiến. Ứng dụng không tự gán cấp HSK theo thời gian trôi qua và không cam kết đạt HSK 5. Mỗi giai đoạn chỉ có phạm vi khi đã có đề cương được xác minh.",
  };
}

export interface WeekStat {
  weekStart: string;
  minutes: number;
  lessonsCompleted: number;
}

export interface ForecastInput {
  today: string;
  weeklyMinutesTarget: number;
  weeks: WeekStat[]; // các tuần gần nhất, cũ → mới, không gồm tuần hiện tại nếu chưa hết
  lessonsRemaining: number;
  lessonsTotal: number;
  plannedLessonsPerWeek: number;
  starterPhaseEnd: string;
  delayedRetention: { correct: number; total: number };
}

export interface ForecastOption {
  key: "increase_time" | "reduce_load" | "move_target";
  titleVi: string;
  effectVi: string;
}

export interface Forecast {
  status: "insufficient_data" | "on_track" | "behind" | "ahead" | "starter_done";
  paceLessonsPerWeek: number | null;
  avgWeeklyMinutes: number | null;
  starterEta: string | null;
  messagesVi: string[];
  options: ForecastOption[];
}

export function forecast(i: ForecastInput): Forecast {
  const recent = i.weeks.slice(-4);
  const messages: string[] = [];
  if (i.lessonsRemaining === 0)
    return {
      status: "starter_done", paceLessonsPerWeek: null, avgWeeklyMinutes: null, starterEta: null, options: [],
      messagesVi: ["Bạn đã hoàn thành toàn bộ nội dung nhập môn hiện có. Nội dung tiếp theo cần đề cương đã xác minh — chưa có trong ứng dụng."],
    };
  if (recent.length < 1 || recent.every((w) => w.minutes === 0 && w.lessonsCompleted === 0))
    return {
      status: "insufficient_data", paceLessonsPerWeek: null, avgWeeklyMinutes: null, starterEta: null, options: [],
      messagesVi: ["Chưa đủ dữ liệu để dự báo. Cần ít nhất một tuần học có ghi nhận."],
    };
  const pace = recent.reduce((s, w) => s + w.lessonsCompleted, 0) / recent.length;
  const avgMin = Math.round(recent.reduce((s, w) => s + w.minutes, 0) / recent.length);
  const eta = pace > 0 ? addDays(i.today, Math.ceil((i.lessonsRemaining / pace) * 7)) : null;
  messages.push(`Theo ${recent.length} tuần gần nhất: trung bình ${avgMin} phút/tuần (kế hoạch ${i.weeklyMinutesTarget}), ${pace.toFixed(1)} bài/tuần.`);
  if (i.delayedRetention.total >= RULES.metrics.minSampleForPercent)
    messages.push(`Tỷ lệ nhớ trong các lần ôn có độ trễ: ${Math.round((100 * i.delayedRetention.correct) / i.delayedRetention.total)}% (${i.delayedRetention.total} lần).`);
  let status: Forecast["status"] = "on_track";
  if (!eta) status = "behind";
  else if (eta > i.starterPhaseEnd) status = "behind";
  else if (pace > i.plannedLessonsPerWeek * 1.2) status = "ahead";
  if (eta) messages.push(`Ước tính hoàn thành nội dung nhập môn hiện có vào khoảng ${eta} (đây là ước tính, không phải cam kết).`);

  const options: ForecastOption[] = [];
  if (status === "behind") {
    const neededPace = i.lessonsRemaining / Math.max(1, daysBetween(i.today, i.starterPhaseEnd) / 7);
    const extra = pace > 0 ? Math.round(avgMin * (neededPace / pace - 1)) : null;
    options.push({
      key: "increase_time", titleVi: "Tăng thời lượng",
      effectVi: extra != null && extra > 0 ? `Cần thêm khoảng ${extra} phút/tuần để kịp mốc ${i.starterPhaseEnd}.` : "Tăng số phút học mỗi tuần trong phần Cài đặt.",
    });
    options.push({ key: "reduce_load", titleVi: "Giảm tải", effectVi: "Giữ nhịp hiện tại, ưu tiên ôn và chấp nhận đi chậm hơn kế hoạch; mốc giai đoạn giữ nguyên." });
    options.push({
      key: "move_target", titleVi: "Điều chỉnh ngày mục tiêu",
      effectVi: eta ? `Lùi mốc nhập môn tới khoảng ${eta}; các giai đoạn sau dịch tương ứng. Chỉ thay đổi khi bạn xác nhận.` : "Lùi ngày mục tiêu cho phù hợp tốc độ thực tế.",
    });
    messages.push("Bạn đang chậm hơn kế hoạch. Hãy chọn một hướng điều chỉnh — ứng dụng không tự đổi mục tiêu của bạn.");
  }
  return { status, paceLessonsPerWeek: pace, avgWeeklyMinutes: avgMin, starterEta: eta, messagesVi: messages, options };
}

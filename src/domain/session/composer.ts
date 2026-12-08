/** Bộ soạn buổi học hôm nay + đánh giá tồn đọng. Hàm thuần. Xem docs/LEARNING_ENGINE.md §4, §6. */
import { RULES } from "../rules";
import type { MacroSkill } from "@/content/schema";

export type BacklogLevel = "normal" | "reduced" | "paused";

export interface BacklogAssessment {
  level: BacklogLevel;
  dueCount: number;
  secondsPerCard: number;
  reviewMinutesNeeded: number;
  reviewBudgetMinutes: number;
  /** hệ số lượng mục mới: 1, 0.5 hoặc 0 */
  newItemFactor: number;
  reasonVi: string | null;
}

export function assessBacklog(dueCount: number, avgSecondsPerCard: number | null, reviewBudgetMinutes: number): BacklogAssessment {
  const r = RULES.backlog;
  const secondsPerCard = avgSecondsPerCard && avgSecondsPerCard > 0 ? avgSecondsPerCard : r.defaultSecondsPerCard;
  const need = (dueCount * secondsPerCard) / 60;
  const budget = Math.max(reviewBudgetMinutes, 1);
  const base = { dueCount, secondsPerCard, reviewMinutesNeeded: Math.round(need), reviewBudgetMinutes: budget };
  if (need > r.pauseFactor * budget)
    return {
      ...base, level: "paused", newItemFactor: 0,
      reasonVi: `Bạn có ${dueCount} thẻ đến hạn (≈ ${Math.round(need)} phút), gấp hơn ${r.pauseFactor} lần thời gian ôn của buổi. Hôm nay mình tạm dừng bài mới để không quá tải.`,
    };
  if (need > r.reduceFactor * budget)
    return {
      ...base, level: "reduced", newItemFactor: 0.5,
      reasonVi: `Bạn có ${dueCount} thẻ đến hạn (≈ ${Math.round(need)} phút). Mình giảm một nửa số thẻ mới được đưa vào ôn từ bài hôm nay.`,
    };
  return { ...base, level: "normal", newItemFactor: 1, reasonVi: null };
}

export interface ComposeInput {
  minutes: number;
  weekdayIndex: number; // 0 = CN
  dueCount: number;
  avgSecondsPerCard: number | null;
  nextLesson: { id: string; titleVi: string; estimatedMinutes: number; isReviewDay: boolean; stepIndex: number; totalSteps: number } | null;
  weeklyMacroSeconds: Record<MacroSkill, number>;
  daysSinceLastStudy: number | null;
  micAvailable: boolean;
  practiceAvailable: Record<MacroSkill, number>;
  isFirstEver: boolean;
}

export type BlockKind = "review" | "lesson" | "practice";
export interface PlannedBlock {
  kind: BlockKind;
  macro?: MacroSkill;
  plannedMinutes: number;
  reasonVi: string;
  reviewLimit?: number;
  lessonId?: string;
  exerciseCount?: number;
}

export interface ComposeResult {
  minutes: number;
  headlineVi: string;
  blocks: PlannedBlock[];
  backlog: BacklogAssessment;
  notesVi: string[];
  returning: boolean;
}

const MACRO_VI: Record<MacroSkill, string> = { listening: "nghe", speaking: "nói", reading: "đọc", writing: "viết" };

function allocationFor(minutes: number): [number, number, number, number, number] {
  const table = RULES.composer.allocation;
  if (table[minutes]) return [...table[minutes]] as [number, number, number, number, number];
  // nội suy theo bảng 90 phút
  const base = table[90];
  const k = minutes / 90;
  return base.map((x) => Math.round(x * k)) as [number, number, number, number, number];
}

export function composeToday(i: ComposeInput): ComposeResult {
  const notes: string[] = [];
  const alloc = allocationFor(i.minutes);
  let [reviewMin, lessonMin, listenMin, speakMin, rwMin] = alloc;
  const returning = i.daysSinceLastStudy != null && i.daysSinceLastStudy >= RULES.backlog.absenceDays;

  // Không có thẻ đến hạn → dồn thời gian ôn sang bài mới
  const backlog = assessBacklog(i.dueCount, i.avgSecondsPerCard, reviewMin);
  if (i.dueCount === 0) {
    lessonMin += reviewMin;
    reviewMin = 0;
  } else if (backlog.reviewMinutesNeeded < reviewMin) {
    lessonMin += reviewMin - Math.max(backlog.reviewMinutesNeeded, 1);
    reviewMin = Math.max(backlog.reviewMinutesNeeded, 1);
  }
  if (backlog.reasonVi) notes.push(backlog.reasonVi);

  let lesson = i.nextLesson;
  if (lesson && backlog.level === "paused") {
    notes.push(`Bài “${lesson.titleVi}” sẽ chờ tới khi lượng ôn giảm. Bạn vẫn có thể tự mở bài ở mục Lộ trình.`);
    reviewMin += lessonMin;
    lessonMin = 0;
    lesson = null;
  }
  if (!lesson && lessonMin > 0) {
    // không có bài mới: chia cho luyện tập
    listenMin += Math.round(lessonMin / 3);
    speakMin += Math.round(lessonMin / 3);
    rwMin += lessonMin - 2 * Math.round(lessonMin / 3);
    lessonMin = 0;
  }

  if (!i.micAvailable && speakMin > 0) notes.push("Micro đang tắt: phần nói sẽ là nghe mẫu, đọc to và tự đánh giá (không thu âm).");

  // Bốn kỹ năng mỗi tuần: từ thứ Năm, kỹ năng nào vẫn = 0 thì chèn vào buổi này
  const wd = i.weekdayIndex === 0 ? 7 : i.weekdayIndex;
  const forced: MacroSkill[] = [];
  if (wd >= RULES.composer.weeklyCheckFromWeekday) {
    for (const m of ["listening", "speaking", "reading", "writing"] as MacroSkill[]) {
      if ((i.weeklyMacroSeconds[m] ?? 0) === 0 && (i.practiceAvailable[m] ?? 0) > 0) forced.push(m);
    }
  }

  const blocks: PlannedBlock[] = [];
  if (reviewMin > 0 && i.dueCount > 0) {
    const limit = Math.max(1, Math.floor((reviewMin * 60) / backlog.secondsPerCard));
    blocks.push({
      kind: "review", plannedMinutes: reviewMin, reviewLimit: limit,
      reasonVi: returning
        ? `Bạn nghỉ ${i.daysSinceLastStudy} ngày. Ôn ${Math.min(limit, i.dueCount)}/${i.dueCount} thẻ quan trọng nhất trước; phần còn lại trải ra các ngày sau.`
        : `${i.dueCount} thẻ đến hạn. Ôn trước để nhớ lại kiến thức cũ khi trí nhớ sắp phai.`,
    });
  }
  let lessonCapped = false;
  if (lesson && lessonMin > 0) {
    const remainingShare = lesson.totalSteps > 0 ? 1 - lesson.stepIndex / lesson.totalSteps : 1;
    const needed = Math.max(5, Math.ceil(lesson.estimatedMinutes * remainingShare) + 5);
    if (lessonMin > needed) {
      lessonCapped = true;
      notes.push(`Bài “${lesson.titleVi}” cần khoảng ${needed} phút. Thời gian còn lại dành cho ôn và luyện; bài kế tiếp mở khi bạn hoàn thành bài này.`);
      const spare = lessonMin - needed;
      lessonMin = needed;
      listenMin += Math.round(spare / 2);
      rwMin += spare - Math.round(spare / 2);
    }
    const resume = lesson.stepIndex > 0;
    blocks.push({
      kind: "lesson", lessonId: lesson.id, plannedMinutes: lessonMin,
      reasonVi: lesson.isReviewDay
        ? `Ngày ôn tập và kiểm tra ngắn: “${lesson.titleVi}”.`
        : resume
          ? `Tiếp tục “${lesson.titleVi}” (đã làm ${lesson.stepIndex}/${lesson.totalSteps} bước).`
          : `Bài tiếp theo theo lộ trình: “${lesson.titleVi}” (≈ ${lesson.estimatedMinutes} phút; dừng giữa chừng được).`,
    });
  }
  let unused = 0;
  const pushPractice = (m: MacroSkill, min: number, reason: string) => {
    if (min <= 0) return;
    if ((i.practiceAvailable[m] ?? 0) === 0) {
      unused += min;
      return;
    }
    const count = Math.max(2, Math.min(i.practiceAvailable[m], Math.round(min / RULES.composer.minutesPerPracticeExercise)));
    blocks.push({ kind: "practice", macro: m, plannedMinutes: min, exerciseCount: count, reasonVi: reason });
  };
  pushPractice("listening", listenMin, "Luyện nghe với nội dung đã học: nghe trước, xem chữ sau.");
  pushPractice("speaking", speakMin, "Luyện nói: nghe mẫu và nhại lại.");
  const readOrWrite: MacroSkill = (i.weeklyMacroSeconds.writing ?? 0) < (i.weeklyMacroSeconds.reading ?? 0) ? "writing" : "reading";
  pushPractice(readOrWrite, rwMin, `Luyện ${MACRO_VI[readOrWrite]}: tuần này bạn luyện ${MACRO_VI[readOrWrite]} ít hơn.`);

  // phút của phần luyện chưa có bài → dồn vào bài mới (hoặc ôn)
  if (unused > 0) {
    const target = (lessonCapped ? null : blocks.find((b) => b.kind === "lesson")) ?? blocks.find((b) => b.kind === "review");
    if (target) target.plannedMinutes += unused;
  }

  for (const m of forced) {
    if (blocks.some((b) => b.macro === m)) continue;
    const take = 5;
    const donor = blocks.find((b) => b.kind === "lesson" && b.plannedMinutes > take + 5) ?? blocks.find((b) => b.plannedMinutes > take + 3);
    if (donor) donor.plannedMinutes -= take;
    pushPractice(m, take, `Tuần này bạn chưa luyện ${MACRO_VI[m]}. Mỗi tuần nên có đủ nghe, nói, đọc, viết.`);
  }

  const total = blocks.reduce((s, b) => s + b.plannedMinutes, 0);
  let headline: string;
  if (i.isFirstEver && lesson) headline = `Hôm nay: bắt đầu bài 1 (khoảng ${total} phút). Bạn không cần biết trước Pinyin.`;
  else if (returning) headline = `Chào mừng bạn quay lại! Buổi hôm nay nhẹ nhàng: ${total} phút, ưu tiên ôn lại.`;
  else if (!blocks.length) headline = "Hôm nay chưa có gì cần làm. Bạn có thể ôn chủ động hoặc luyện thêm.";
  else headline = `Hôm nay: ${total} phút — ${blocks.map((b) => (b.kind === "review" ? "ôn tập" : b.kind === "lesson" ? "bài mới" : `luyện ${MACRO_VI[b.macro!]}`)).join(", ")}.`;

  return { minutes: i.minutes, headlineVi: headline, blocks, backlog, notesVi: notes, returning };
}

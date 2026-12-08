/** Cập nhật trạng thái lỗi từ kết quả bài làm (rules.mistakes.v1). Hàm thuần. */
import { RULES } from "../rules";
import type { MistakeSignal } from "./grade";

export interface MistakeRecord {
  id: string;
  kind: string;
  itemId: string;
  detailVi: string;
  exampleAttemptIds: string[];
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  status: "open" | "improving" | "resolved";
  correctStreak: number;
  resolvedByAttemptId: string | null;
}

/** Áp lỗi mới (tạo hoặc tăng occurrences, mở lại nếu đã resolved). */
export function applyMistake(existing: MistakeRecord | null, sig: MistakeSignal, attemptId: string, at: string, newId: () => string): MistakeRecord {
  if (!existing) {
    return {
      id: newId(), kind: sig.kind, itemId: sig.itemId, detailVi: sig.detailVi, exampleAttemptIds: [attemptId],
      occurrences: 1, firstSeenAt: at, lastSeenAt: at, status: "open", correctStreak: 0, resolvedByAttemptId: null,
    };
  }
  return {
    ...existing,
    detailVi: sig.detailVi,
    exampleAttemptIds: [...existing.exampleAttemptIds, attemptId].slice(-5),
    occurrences: existing.occurrences + 1,
    lastSeenAt: at,
    status: "open",
    correctStreak: 0,
    resolvedByAttemptId: null,
  };
}

/** Một lần làm đúng cùng item: open → improving → resolved sau N lần đúng liên tiếp. */
export function applyCorrect(existing: MistakeRecord, attemptId: string): MistakeRecord {
  if (existing.status === "resolved") return existing;
  const streak = existing.correctStreak + 1;
  if (streak >= RULES.mistakes.correctToResolve) return { ...existing, correctStreak: streak, status: "resolved", resolvedByAttemptId: attemptId };
  return { ...existing, correctStreak: streak, status: "improving" };
}

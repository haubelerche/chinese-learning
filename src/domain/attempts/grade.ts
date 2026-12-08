/** Chấm bài theo luật (không dùng AI). Trả về đúng/sai, đáp án, lỗi phân loại. */
import type { Exercise } from "@/content/types";
import { pinyinEquals, pinyinLettersEqual, pinyinKey } from "@/lib/pinyin";
import { hanOnly, isHan } from "@/lib/zh";
import type { SelfRating } from "../scheduling/rating";

export type MistakeKind =
  | "tone"
  | "initial_final"
  | "confusable_char"
  | "stroke"
  | "meaning"
  | "listening"
  | "grammar"
  | "word_order"
  | "measure_word"
  | "other";

export interface MistakeSignal {
  kind: MistakeKind;
  itemId: string;
  detailVi: string;
}

export interface GradeResult {
  isCorrect: boolean | null;
  score: number | null;
  correctAnswer: unknown;
  explanationVi?: string;
  mistakes: MistakeSignal[];
  /** item & skill được ghi nhận đúng/sai — dùng để cập nhật trạng thái lỗi */
  evidenceItemIds: string[];
}

export interface ExerciseResponse {
  choiceIndex?: number;
  tone?: number;
  order?: string[];
  text?: string;
  selfRating?: SelfRating;
  /** chế độ viết: trace | guided | memory */
  writingMode?: "trace" | "guided" | "memory";
  strokeMistakes?: number;
  recorded?: boolean;
}

export function gradeExercise(ex: Exercise, r: ExerciseResponse): GradeResult {
  const a = ex.answer as Record<string, any>;
  const mistakes: MistakeSignal[] = [];
  const opts = ex.options ?? [];
  const chose = r.choiceIndex != null ? opts[r.choiceIndex] : undefined;
  const mcCorrect = r.choiceIndex != null && r.choiceIndex === a.index;
  const item = ex.itemIds[0];

  switch (ex.type) {
    case "tone_identify": {
      const ok = r.tone === a.tone;
      if (!ok) mistakes.push({ kind: "tone", itemId: `tone:${a.tone}>${r.tone}`, detailVi: `Nghe thanh ${a.tone} nhưng chọn thanh ${r.tone} (${a.pinyin})` });
      return { isCorrect: ok, score: ok ? 1 : 0, correctAnswer: { tone: a.tone, pinyin: a.pinyin }, mistakes, evidenceItemIds: [] };
    }
    case "word_reading":
    case "pinyin_choose": {
      if (!mcCorrect && chose && item) {
        const tonal = pinyinLettersEqual(chose, a.text);
        mistakes.push({
          kind: tonal ? "tone" : "initial_final",
          itemId: item,
          detailVi: tonal ? `Đúng âm nhưng sai thanh: chọn ${chose}, đúng là ${a.text}` : `Sai âm: chọn ${chose}, đúng là ${a.text}`,
        });
      }
      return { isCorrect: mcCorrect, score: mcCorrect ? 1 : 0, correctAnswer: a, mistakes, evidenceItemIds: item ? [item] : [] };
    }
    case "word_meaning":
      if (!mcCorrect && item) mistakes.push({ kind: "meaning", itemId: item, detailVi: `Nhầm nghĩa: chọn “${chose}”, đúng là “${a.text}”` });
      return { isCorrect: mcCorrect, score: mcCorrect ? 1 : 0, correctAnswer: a, mistakes, evidenceItemIds: [item] };
    case "word_listening":
      if (!mcCorrect && item) mistakes.push({ kind: "listening", itemId: item, detailVi: `Nghe ${a.text} (${a.pinyin}) nhưng chọn ${chose}` });
      return { isCorrect: mcCorrect, score: mcCorrect ? 1 : 0, correctAnswer: a, mistakes, evidenceItemIds: [item] };
    case "char_recognition":
      if (!mcCorrect && item) mistakes.push({ kind: "confusable_char", itemId: item, detailVi: `Nhầm ${a.text} với ${chose}` });
      return { isCorrect: mcCorrect, score: mcCorrect ? 1 : 0, correctAnswer: a, mistakes, evidenceItemIds: [item] };
    case "cloze":
    case "translate_choose": {
      if (!mcCorrect) {
        const kind: MistakeKind = /个|口/.test(String(a.text)) && /个|口/.test(String(chose)) ? "measure_word" : "grammar";
        mistakes.push({ kind, itemId: item ?? ex.id, detailVi: `Chọn “${chose}”, đúng là “${a.text}”` });
      }
      return { isCorrect: mcCorrect, score: mcCorrect ? 1 : 0, correctAnswer: a, mistakes, evidenceItemIds: item ? [item] : [] };
    }
    case "reading_comprehension":
      return { isCorrect: mcCorrect, score: mcCorrect ? 1 : 0, correctAnswer: a, mistakes, evidenceItemIds: [] };
    case "sentence_order": {
      const ok = hanOnly((r.order ?? []).join("")) === a.han;
      if (!ok) mistakes.push({ kind: "word_order", itemId: ex.id, detailVi: `Sắp xếp “${(r.order ?? []).join("")}”, đúng là “${a.sentence}”` });
      return { isCorrect: ok, score: ok ? 1 : 0, correctAnswer: a, mistakes, evidenceItemIds: [] };
    }
    case "stroke": {
      // Chỉ chế độ memory + tự đánh giá mới là bằng chứng viết từ trí nhớ.
      if (r.writingMode !== "memory") return { isCorrect: null, score: null, correctAnswer: a, mistakes, evidenceItemIds: [item] };
      const ok = r.selfRating ? r.selfRating !== "again" : null;
      if (ok === false) mistakes.push({ kind: "stroke", itemId: item, detailVi: `Chưa viết lại được ${a.hanzi} từ trí nhớ` });
      return { isCorrect: ok, score: ok == null ? null : ok ? 1 : 0, correctAnswer: a, mistakes, evidenceItemIds: [item] };
    }
    case "shadowing":
      return { isCorrect: null, score: null, correctAnswer: ex.prompt, mistakes, evidenceItemIds: [] };
    case "free_sentence": {
      const text = r.text ?? "";
      const missing = ((ex.prompt.mustUse as string[]) ?? []).filter((m) => !text.includes(m));
      const hasChinese = [...text].some(isHan);
      return {
        isCorrect: null,
        score: null,
        correctAnswer: a,
        explanationVi: !hasChinese
          ? "Câu trả lời chưa có chữ Hán."
          : missing.length
            ? `Câu chưa dùng: ${missing.join(", ")}.`
            : "Đã ghi nhận. Hãy so với câu mẫu hoặc nhờ gia sư AI nhận xét.",
        mistakes,
        evidenceItemIds: [],
      };
    }
  }
}

/** Chấm thẻ ôn theo cardType. */
export function gradeCard(
  cardType: string,
  expected: { text: string; pinyin?: string; options?: string[]; answerIndex?: number },
  r: ExerciseResponse,
  itemId: string,
): GradeResult {
  const mistakes: MistakeSignal[] = [];
  switch (cardType) {
    case "hanzi_to_meaning":
    case "meaning_to_hanzi_write": {
      // tự nhớ rồi tự đánh giá
      const ok = r.selfRating ? r.selfRating !== "again" : null;
      if (ok === false)
        mistakes.push(
          cardType === "hanzi_to_meaning"
            ? { kind: "meaning", itemId, detailVi: `Quên nghĩa của ${expected.text}` }
            : { kind: "stroke", itemId, detailVi: `Chưa viết lại được ${expected.text} từ trí nhớ` },
        );
      return { isCorrect: ok, score: ok == null ? null : ok ? 1 : 0, correctAnswer: expected, mistakes, evidenceItemIds: [itemId] };
    }
    case "hanzi_to_reading": {
      const typed = r.text ?? "";
      const ok = typed.trim().length > 0 && pinyinEquals(typed, expected.pinyin ?? "");
      if (!ok && typed.trim()) {
        const tonal = pinyinKey(typed).letters === pinyinKey(expected.pinyin ?? "").letters;
        mistakes.push({
          kind: tonal ? "tone" : "initial_final",
          itemId,
          detailVi: tonal ? `Đúng âm, sai thanh: gõ ${typed}, đúng là ${expected.pinyin}` : `Gõ ${typed}, đúng là ${expected.pinyin}`,
        });
      }
      return { isCorrect: ok, score: ok ? 1 : 0, correctAnswer: expected, mistakes, evidenceItemIds: [itemId] };
    }
    default: {
      // các thẻ trắc nghiệm: audio_to_meaning, meaning_to_hanzi_select, cloze
      const ok = r.choiceIndex != null && r.choiceIndex === expected.answerIndex;
      if (!ok && r.choiceIndex != null) {
        const chose = expected.options?.[r.choiceIndex];
        const kind: MistakeKind = cardType === "audio_to_meaning" ? "listening" : cardType === "meaning_to_hanzi_select" ? "confusable_char" : "grammar";
        mistakes.push({ kind, itemId, detailVi: `Chọn “${chose}”, đúng là “${expected.text}”` });
      }
      return { isCorrect: ok, score: ok ? 1 : 0, correctAnswer: expected, mistakes, evidenceItemIds: [itemId] };
    }
  }
}

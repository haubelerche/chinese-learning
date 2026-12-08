import { describe, it, expect } from "vitest";
import { gradeExercise, gradeCard } from "./grade";
import { applyMistake, applyCorrect } from "./mistakes";
import type { Exercise } from "@/content/types";

const mc = (type: Exercise["type"], answerIndex: number, options: string[], extra: Partial<Exercise> = {}): Exercise => ({
  id: "ex:t", lessonId: "lesson:d01", type, targetSkill: "reading", macroSkill: "reading", itemIds: ["word:你好"], relatedItemIds: [],
  pool: "practice", prompt: {}, answer: { index: answerIndex, text: options[answerIndex] }, options, hints: [], ...extra,
});

describe("gradeExercise", () => {
  it("chọn pinyin sai thanh → lỗi tone", () => {
    const g = gradeExercise(mc("word_reading", 0, ["nǐ hǎo", "ní hāo"]), { choiceIndex: 1 });
    expect(g.isCorrect).toBe(false);
    expect(g.mistakes[0].kind).toBe("tone");
  });
  it("đồ nét (trace) không phải bằng chứng viết từ trí nhớ", () => {
    const ex = mc("stroke", 0, [], { targetSkill: "writing", answer: { hanzi: "人" }, options: undefined, itemIds: ["char:人"] });
    expect(gradeExercise(ex, { writingMode: "trace", selfRating: "easy" }).isCorrect).toBeNull();
    expect(gradeExercise(ex, { writingMode: "guided", selfRating: "easy" }).isCorrect).toBeNull();
    expect(gradeExercise(ex, { writingMode: "memory", selfRating: "good" }).isCorrect).toBe(true);
  });
  it("sắp xếp câu bỏ qua dấu câu", () => {
    const ex = mc("sentence_order", 0, [], { answer: { han: "他是我爸爸", sentence: "他是我爸爸。" } });
    expect(gradeExercise(ex, { order: ["他", "是", "我", "爸爸"] }).isCorrect).toBe(true);
    expect(gradeExercise(ex, { order: ["我", "是", "他", "爸爸"] }).isCorrect).toBe(false);
  });
});

describe("gradeCard", () => {
  it("gõ pinyin bằng số hoặc dấu đều được chấp nhận", () => {
    expect(gradeCard("hanzi_to_reading", { text: "你好", pinyin: "nǐ hǎo" }, { text: "ni3 hao3" }, "word:你好").isCorrect).toBe(true);
    expect(gradeCard("hanzi_to_reading", { text: "你好", pinyin: "nǐ hǎo" }, { text: "nǐhǎo" }, "word:你好").isCorrect).toBe(true);
    expect(gradeCard("hanzi_to_reading", { text: "爸爸", pinyin: "bàba" }, { text: "ba4ba" }, "word:爸爸").isCorrect).toBe(true);
    const wrong = gradeCard("hanzi_to_reading", { text: "你好", pinyin: "nǐ hǎo" }, { text: "ni2 hao3" }, "word:你好");
    expect(wrong.isCorrect).toBe(false);
    expect(wrong.mistakes[0].kind).toBe("tone");
  });
  it("thẻ tự đánh giá: Quên = sai", () => {
    expect(gradeCard("hanzi_to_meaning", { text: "你" }, { selfRating: "again" }, "word:你").isCorrect).toBe(false);
    expect(gradeCard("hanzi_to_meaning", { text: "你" }, { selfRating: "hard" }, "word:你").isCorrect).toBe(true);
  });
});

describe("mistakes", () => {
  let n = 0;
  const id = () => `m${++n}`;
  it("lỗi lặp lại tăng occurrences; 2 lần đúng liên tiếp → resolved; sai lại → open", () => {
    let m = applyMistake(null, { kind: "tone", itemId: "word:你好", detailVi: "x" }, "a1", "2026-01-01", id);
    m = applyMistake(m, { kind: "tone", itemId: "word:你好", detailVi: "y" }, "a2", "2026-01-02", id);
    expect(m.occurrences).toBe(2);
    m = applyCorrect(m, "a3");
    expect(m.status).toBe("improving");
    m = applyCorrect(m, "a4");
    expect(m.status).toBe("resolved");
    m = applyMistake(m, { kind: "tone", itemId: "word:你好", detailVi: "z" }, "a5", "2026-01-03", id);
    expect(m.status).toBe("open");
    expect(m.occurrences).toBe(3);
  });
});

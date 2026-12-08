import type { ItemSkill, MacroSkill, HanziFact, NotebookWord } from "./schema";

export type ItemId = string; // "char:人" | "word:你好"

export type ExerciseType =
  | "tone_identify"
  | "pinyin_choose"
  | "word_meaning"
  | "word_reading"
  | "word_listening"
  | "char_recognition"
  | "stroke"
  | "cloze"
  | "sentence_order"
  | "translate_choose"
  | "reading_comprehension"
  | "shadowing"
  | "free_sentence";

export interface Hint {
  level: number;
  textVi: string;
}

export interface Exercise {
  id: string;
  lessonId: string | null;
  type: ExerciseType;
  targetSkill: ItemSkill | null;
  macroSkill: MacroSkill;
  itemIds: ItemId[];
  relatedItemIds: ItemId[];
  pool: "practice" | "assessment";
  /** Dữ liệu hiển thị (không chứa đáp án) */
  prompt: Record<string, unknown>;
  /** Đáp án — chỉ server dùng để chấm; client nhận sau khi nộp */
  answer: Record<string, unknown>;
  options?: string[];
  hints: Hint[];
}

export interface CharacterEntry {
  id: ItemId;
  hanzi: string;
  meaningsVi: string[];
  readings: { pinyin: string; words: string[] }[];
  confusables: { hanzi: string; differenceVi: string }[];
  mnemonics: { textVi: string; author: "editor" | "ai" | "user" }[];
  facts: HanziFact | null;
  lessonId: string | null;
  contentStatus: "draft" | "reviewed";
}

export interface WordEntry {
  id: ItemId;
  simplified: string;
  pinyin: string;
  spokenAs?: string;
  meaningsVi: string[];
  pos?: string;
  noteVi?: string;
  characterIds: ItemId[];
  sentenceIds: string[];
  lessonId: string | null;
  contentStatus: "draft" | "reviewed";
}

export interface SentenceEntry {
  id: string;
  zh: string;
  pinyin: string;
  vi: string;
  wordIds: ItemId[];
  glossedNewWords: { zh: string; pinyin: string; vi: string }[];
  lessonId: string | null;
}

export interface GrammarEntry {
  id: string;
  titleVi: string;
  pattern: string;
  explanationVi: string;
  exampleSentenceIds: string[];
  commonMistakesVi: string[];
  lessonId: string | null;
}

export type LessonStep =
  | { kind: "info"; key: string; titleVi: string; bodyVi: string[]; examples: { hanzi: string; pinyin: string; vi?: string }[] }
  | { kind: "word"; key: string; wordId: ItemId }
  | { kind: "char"; key: string; charId: ItemId }
  | { kind: "grammar"; key: string; grammarId: string }
  | { kind: "exercise"; key: string; exerciseId: string; phase: LessonPhase; isExitCheck: boolean };

export type LessonPhase =
  | "see_hear"
  | "understand"
  | "discriminate"
  | "recall_sound_meaning"
  | "recall_form"
  | "write"
  | "use"
  | "exit_check";

export interface LessonEntry {
  id: string;
  day: number;
  titleVi: string;
  objectivesVi: string[];
  prerequisites: string[];
  estimatedMinutes: number;
  isReviewDay: boolean;
  charIds: ItemId[];
  wordIds: ItemId[];
  grammarIds: string[];
  steps: LessonStep[];
  exitCheckExerciseIds: string[];
}

export interface ContentBundle {
  versionHash: string;
  notebook: Map<ItemId, NotebookWord>;
  characters: Map<ItemId, CharacterEntry>;
  words: Map<ItemId, WordEntry>;
  sentences: Map<string, SentenceEntry>;
  grammar: Map<string, GrammarEntry>;
  lessons: LessonEntry[];
  exercises: Map<string, Exercise>;
  /** Hán tự chỉ xuất hiện để so sánh (chữ dễ nhầm), chưa được dạy */
  extraFacts: Map<string, HanziFact>;
}

export const charId = (h: string) => `char:${h}`;
export const wordId = (w: string) => `word:${w}`;
export const itemText = (id: ItemId) => id.slice(id.indexOf(":") + 1);

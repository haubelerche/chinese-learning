/**
 * Schema cho file nội dung trong content/ (nguồn sự thật của nội dung).
 * Dùng chung cho scripts (validate/import) và app.
 */
import { z } from "zod";

export const ContentStatus = z.enum(["draft", "reviewed"]);
export const VerificationStatus = z.enum(["unverified", "partially_verified", "verified", "rejected"]);

export const ItemSkill = z.enum(["recognition", "meaning", "reading", "listening", "writing", "usage"]);
export type ItemSkill = z.infer<typeof ItemSkill>;
export const MacroSkill = z.enum(["listening", "speaking", "reading", "writing"]);
export type MacroSkill = z.infer<typeof MacroSkill>;

export const ContentSourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  publisher: z.string().nullable(),
  url: z.string().url().nullable(),
  version: z.string().nullable(),
  license: z.string(),
  checkedAt: z.string().nullable(),
  verificationStatus: VerificationStatus,
  notes: z.string(),
  sha256: z.record(z.string(), z.string()).optional(),
});
export const SourcesFileSchema = z.object({ _note: z.string().optional(), sources: z.array(ContentSourceSchema) });

export const CharacterSchema = z.object({
  hanzi: z.string().length(1),
  meaningsVi: z.array(z.string()).min(1),
  readings: z.array(z.object({ pinyin: z.string(), words: z.array(z.string()).min(1) })).min(1),
  confusables: z.array(z.object({ hanzi: z.string().length(1), differenceVi: z.string() })).default([]),
  mnemonics: z.array(z.object({ textVi: z.string(), author: z.enum(["editor", "ai", "user"]) })).default([]),
  contentStatus: ContentStatus.default("draft"),
});
export type CharacterInput = z.infer<typeof CharacterSchema>;

export const WordSchema = z.object({
  simplified: z.string().min(1),
  pinyin: z.string().min(1),
  /** Cách đọc thực tế khi khác cách viết (biến điệu), vd 你好 → ní hǎo */
  spokenAs: z.string().optional(),
  meaningsVi: z.array(z.string()).min(1),
  pos: z.string().optional(),
  noteVi: z.string().optional(),
  contentStatus: ContentStatus.default("draft"),
});
export type WordInput = z.infer<typeof WordSchema>;

/** Từ tra cứu độc lập với từ đã được giới thiệu trong bài học. */
export const NotebookWordSchema = WordSchema.extend({
  traditional: z.string().min(1),
  topicId: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  topicVi: z.string().min(1),
  sourceId: z.string().min(1),
  sourceEntry: z.string().min(1),
  sourcePinyin: z.string().min(1),
});
export type NotebookWord = z.infer<typeof NotebookWordSchema> & { id: string };

export const SentenceSchema = z.object({
  id: z.string().regex(/^sent:/),
  zh: z.string(),
  pinyin: z.string(),
  vi: z.string(),
  /** Từ chưa học được phép xuất hiện, kèm nghĩa */
  glossedNewWords: z.array(z.object({ zh: z.string(), pinyin: z.string(), vi: z.string() })).default([]),
  contentStatus: ContentStatus.default("draft"),
});
export type SentenceInput = z.infer<typeof SentenceSchema>;

export const GrammarSchema = z.object({
  id: z.string().regex(/^gram:/),
  titleVi: z.string(),
  pattern: z.string(),
  explanationVi: z.string(),
  exampleSentenceIds: z.array(z.string()).min(1),
  commonMistakesVi: z.array(z.string()).default([]),
  contentStatus: ContentStatus.default("draft"),
});
export type GrammarInput = z.infer<typeof GrammarSchema>;

const Hint = z.object({ level: z.number().int().min(1), textVi: z.string() });

/** Bài tập soạn tay trong bài học (các dạng chuẩn theo item được sinh tự động khi import). */
export const AuthoredExerciseSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("tone_identify"),
    key: z.string(),
    hanzi: z.string(),
    pinyin: z.string(),
    tone: z.number().int().min(1).max(5),
    hints: z.array(Hint).default([]),
  }),
  z.object({
    type: z.literal("pinyin_choose"),
    key: z.string(),
    hanzi: z.string(),
    answer: z.string(),
    options: z.array(z.string()).min(2),
    promptVi: z.string(),
    hints: z.array(Hint).default([]),
  }),
  z.object({
    type: z.literal("sentence_order"),
    key: z.string(),
    sentenceId: z.string(),
    tiles: z.array(z.string()).min(2),
    hints: z.array(Hint).default([]),
  }),
  z.object({
    type: z.literal("cloze"),
    key: z.string(),
    sentenceId: z.string(),
    blank: z.string(),
    options: z.array(z.string()).min(2),
    targetWord: z.string(),
    hints: z.array(Hint).default([]),
  }),
  z.object({
    type: z.literal("reading_comprehension"),
    key: z.string(),
    passage: z.array(z.string()).min(1),
    questionVi: z.string(),
    options: z.array(z.string()).min(2),
    answerIndex: z.number().int(),
    pool: z.enum(["practice", "assessment"]).default("practice"),
    hints: z.array(Hint).default([]),
  }),
  z.object({
    type: z.literal("shadowing"),
    key: z.string(),
    sentenceId: z.string(),
    tipVi: z.string().optional(),
  }),
  z.object({
    type: z.literal("free_sentence"),
    key: z.string(),
    promptVi: z.string(),
    mustUse: z.array(z.string()).default([]),
    sampleAnswer: z.string(),
  }),
  z.object({
    type: z.literal("translate_choose"),
    key: z.string(),
    promptVi: z.string(),
    options: z.array(z.string()).min(2),
    answerIndex: z.number().int(),
    pool: z.enum(["practice", "assessment"]).default("practice"),
    targetWord: z.string().optional(),
    hints: z.array(Hint).default([]),
  }),
]);
export type AuthoredExercise = z.infer<typeof AuthoredExerciseSchema>;

export const InfoCardSchema = z.object({
  key: z.string(),
  titleVi: z.string(),
  bodyVi: z.array(z.string()).min(1),
  /** Ví dụ có thể bấm nghe: hanzi dùng để TTS đọc, pinyin hiển thị */
  examples: z.array(z.object({ hanzi: z.string(), pinyin: z.string(), vi: z.string().optional() })).default([]),
});

export const LessonSchema = z.object({
  id: z.string().regex(/^lesson:/),
  day: z.number().int().min(1),
  titleVi: z.string(),
  objectivesVi: z.array(z.string()).min(1),
  prerequisites: z.array(z.string()).default([]),
  estimatedMinutes: z.number().int().min(5),
  isReviewDay: z.boolean().default(false),
  intro: z.array(InfoCardSchema).default([]),
  chars: z.array(z.string()).default([]),
  words: z.array(z.string()).default([]),
  grammar: z.array(z.string()).default([]),
  exercises: z.array(AuthoredExerciseSchema).default([]),
  /** Bài kiểm tra cuối bài: key của exercise (soạn tay hoặc sinh tự động dạng `auto:<type>:<item>`) */
  exitCheck: z.array(z.string()).default([]),
});
export type LessonInput = z.infer<typeof LessonSchema>;

/** Dữ kiện Hán tự trích từ nguồn (content/derived/hanzi-facts.json) */
export const HanziFactSchema = z.object({
  hanzi: z.string(),
  strokeCount: z.number().int().nullable(),
  mandarin: z.string().nullable(),
  radical: z.string().nullable(),
  decomposition: z.string().nullable(),
  etymology: z
    .object({
      type: z.string(),
      hint: z.string().nullable().optional(),
      semantic: z.string().nullable().optional(),
      phonetic: z.string().nullable().optional(),
    })
    .nullable(),
  hanViet: z.string().nullable(),
  hanVietVia: z.string().nullable(),
  hasStrokeData: z.boolean(),
  sources: z.array(z.string()),
});
export type HanziFact = z.infer<typeof HanziFactSchema>;

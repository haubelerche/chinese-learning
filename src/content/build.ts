/**
 * Build nội dung: đọc file trong content/, validate, sinh bài tập chuẩn theo item và các bước bài học.
 * Dùng bởi scripts/content-validate.ts, scripts/content-import.ts và test.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pinyin as pinyinPro } from "pinyin-pro";
import {
  CharacterSchema,
  WordSchema,
  SentenceSchema,
  GrammarSchema,
  LessonSchema,
  SourcesFileSchema,
  HanziFactSchema,
  NotebookWordSchema,
  type HanziFact,
  type AuthoredExercise,
} from "./schema";
import {
  charId,
  wordId,
  type CharacterEntry,
  type ContentBundle,
  type Exercise,
  type GrammarEntry,
  type LessonEntry,
  type LessonStep,
  type SentenceEntry,
  type WordEntry,
  type ItemId,
} from "./types";
import { segment, hanOnly, isHan } from "@/lib/zh";
import { pinyinEquals, toneVariants, pinyinLettersEqual } from "@/lib/pinyin";
import { shuffle, pickDistinct } from "@/lib/random";
import { z } from "zod";

export interface Issue {
  level: "error" | "warning";
  where: string;
  message: string;
}

export interface RawContent {
  notebook?: unknown;
  characters: unknown;
  words: unknown;
  sentences: unknown;
  grammar: unknown;
  lessons: unknown;
  sources: unknown;
  facts: unknown;
}

export function loadRawContent(root = process.cwd()): RawContent {
  const read = (p: string) => JSON.parse(fs.readFileSync(path.join(root, "content", p), "utf8"));
  const factsPath = path.join(root, "content", "derived", "hanzi-facts.json");
  return {
    notebook: fs.existsSync(path.join(root, "content/notebook/words.json")) ? read("notebook/words.json") : [],
    characters: read("starter/characters.json"),
    words: read("starter/words.json"),
    sentences: read("starter/sentences.json"),
    grammar: read("starter/grammar.json"),
    lessons: read("starter/lessons.json"),
    sources: read("sources.json"),
    facts: fs.existsSync(factsPath) ? JSON.parse(fs.readFileSync(factsPath, "utf8")).facts : {},
  };
}

export function buildContent(raw: RawContent): { bundle: ContentBundle | null; issues: Issue[] } {
  const issues: Issue[] = [];
  const err = (where: string, message: string) => issues.push({ level: "error", where, message });
  const warn = (where: string, message: string) => issues.push({ level: "warning", where, message });

  const parse = <T>(schema: z.ZodType<T>, data: unknown, where: string): T | null => {
    const r = schema.safeParse(data);
    if (!r.success) {
      for (const i of r.error.issues) err(where, `${i.path.join(".")}: ${i.message}`);
      return null;
    }
    return r.data;
  };

  const chars = parse(CharacterSchema.array(), raw.characters, "characters.json");
  const words = parse(WordSchema.array(), raw.words, "words.json");
  const sentences = parse(SentenceSchema.array(), raw.sentences, "sentences.json");
  const grammar = parse(GrammarSchema.array(), raw.grammar, "grammar.json");
  const lessons = parse(LessonSchema.array(), raw.lessons, "lessons.json");
  const sources = parse(SourcesFileSchema, raw.sources, "sources.json");
  const factsRaw = parse(z.record(z.string(), HanziFactSchema), raw.facts, "derived/hanzi-facts.json");
  const notebookWords = parse(NotebookWordSchema.array(), raw.notebook ?? [], "notebook/words.json");
  if (!chars || !words || !sentences || !grammar || !lessons || !sources || !factsRaw || !notebookWords) return { bundle: null, issues };
  const facts = new Map<string, HanziFact>(Object.entries(factsRaw));
  const sourceIds = new Set(sources.sources.map((s) => s.id));
  const notebook = new Map(notebookWords.map(w => [wordId(w.simplified), { ...w, id: wordId(w.simplified) }]));
  if (notebook.size !== notebookWords.length) err("notebook/words.json", "trùng mục từ");
  for (const w of notebook.values()) {
    if (!sourceIds.has(w.sourceId)) err(w.id, "nguồn từ tra cứu không tồn tại");
    if (!/^[\p{Script=Han}]+$/u.test(w.simplified)) err(w.id, "mục từ phải là chữ Hán");
    if (/[0-9]/.test(w.pinyin)) err(w.id, "Pinyin hiển thị còn chữ số");
    for (const h of w.simplified) if (!facts.has(h)) err(w.id, `chưa có dữ kiện chữ ${h} cho sổ tay (chạy content:extract)`);
  }
  for (const f of facts.values()) for (const s of f.sources) if (!sourceIds.has(s)) err(`facts:${f.hanzi}`, `nguồn "${s}" không có trong sources.json`);

  // ---- maps & uniqueness
  const charMap = new Map<ItemId, CharacterEntry>();
  for (const c of chars) {
    const id = charId(c.hanzi);
    if (charMap.has(id)) err("characters.json", `trùng chữ ${c.hanzi}`);
    const f = facts.get(c.hanzi) ?? null;
    if (!f) warn(`char:${c.hanzi}`, "chưa có dữ kiện nguồn (chạy scripts/extract-hanzi-facts.ts)");
    if (f && !f.hasStrokeData) warn(`char:${c.hanzi}`, "không có dữ liệu thứ tự nét");
    charMap.set(id, { id, ...c, facts: f, lessonId: null });
  }
  const wordMap = new Map<ItemId, WordEntry>();
  for (const w of words) {
    const id = wordId(w.simplified);
    if (wordMap.has(id)) err("words.json", `trùng từ ${w.simplified}`);
    const characterIds = [...w.simplified].filter(isHan).map(charId);
    for (const cid of characterIds) if (!charMap.has(cid)) warn(id, `chữ ${cid} chưa có trong characters.json`);
    // Đối chiếu pinyin với pinyin-pro (không biến điệu) — bắt lỗi gõ
    const auto = pinyinPro(w.simplified, { toneSandhi: false, type: "string" });
    if (!pinyinEquals(auto, w.pinyin)) {
      if (pinyinLettersEqual(auto, w.pinyin)) warn(id, `pinyin "${w.pinyin}" khác thanh với pinyin-pro "${auto}" (kiểm tra thanh nhẹ/đa âm)`);
      else err(id, `pinyin "${w.pinyin}" khác pinyin-pro "${auto}"`);
    }
    wordMap.set(id, { id, ...w, characterIds, sentenceIds: [], lessonId: null });
  }
  for (const c of charMap.values()) {
    for (const r of c.readings) for (const w of r.words) if (!wordMap.has(wordId(w))) warn(c.id, `từ ngữ cảnh "${w}" chưa có trong words.json`);
  }

  // ---- lesson ordering & introduced items
  const lessonsSorted = [...lessons].sort((a, b) => a.day - b.day);
  const lessonIds = new Set<string>();
  const exerciseKeys = new Set<string>();
  for (const l of lessonsSorted) {
    if (lessonIds.has(l.id)) err(l.id, "trùng id bài học");
    lessonIds.add(l.id);
    for (const p of l.prerequisites) {
      const pl = lessonsSorted.find((x) => x.id === p);
      if (!pl) err(l.id, `điều kiện tiên quyết ${p} không tồn tại`);
      else if (pl.day >= l.day) err(l.id, `điều kiện tiên quyết ${p} không nằm trước bài này (vòng lặp/thứ tự sai)`);
    }
    for (const h of l.chars) {
      const c = charMap.get(charId(h));
      if (!c) err(l.id, `chữ ${h} không có trong characters.json`);
      else if (c.lessonId) err(l.id, `chữ ${h} đã được giới thiệu ở ${c.lessonId}`);
      else c.lessonId = l.id;
    }
    for (const w of l.words) {
      const e = wordMap.get(wordId(w));
      if (!e) err(l.id, `từ ${w} không có trong words.json`);
      else if (e.lessonId) err(l.id, `từ ${w} đã được giới thiệu ở ${e.lessonId}`);
      else e.lessonId = l.id;
    }
  }
  for (const c of charMap.values()) if (!c.lessonId) warn(c.id, "chưa được bài học nào giới thiệu");
  for (const w of wordMap.values()) if (!w.lessonId) warn(w.id, "chưa được bài học nào giới thiệu");

  const dayOf = (lessonId: string | null) => lessonsSorted.find((l) => l.id === lessonId)?.day ?? Infinity;
  const knownBy = (day: number) => {
    const set = new Set<string>();
    for (const w of wordMap.values()) if (dayOf(w.lessonId) <= day) set.add(w.simplified);
    for (const c of charMap.values()) if (dayOf(c.lessonId) <= day) set.add(c.hanzi);
    return set;
  };
  const allDict = new Set<string>([...[...wordMap.values()].map((w) => w.simplified), ...[...charMap.values()].map((c) => c.hanzi)]);

  // ---- sentences
  const sentMap = new Map<string, SentenceEntry>();
  for (const s of sentences) {
    if (sentMap.has(s.id)) err(s.id, "trùng id câu");
    const glossed = new Set(s.glossedNewWords.map((g) => g.zh));
    const dict = new Set([...allDict, ...glossed]);
    const tokens = segment(s.zh, dict);
    const wordIds = tokens.filter((t) => t.known && wordMap.has(wordId(t.token))).map((t) => wordId(t.token));
    const unknown = tokens.filter((t) => !t.known).map((t) => t.token);
    if (unknown.length) err(s.id, `chứa chữ chưa có trong nội dung: ${unknown.join(" ")}`);
    const auto = pinyinPro(hanOnly(s.zh), { toneSandhi: false, type: "string" });
    if (!pinyinLettersEqual(auto, s.pinyin)) warn(s.id, `pinyin câu khác pinyin-pro: "${auto}"`);
    else if (!pinyinEquals(auto, s.pinyin)) warn(s.id, `thanh trong pinyin câu khác pinyin-pro: "${auto}" (thanh nhẹ/đa âm?)`);
    // câu "thuộc" bài muộn nhất trong số các từ nó dùng
    const day = Math.max(0, ...wordIds.map((w) => dayOf(wordMap.get(w)!.lessonId)));
    const lesson = lessonsSorted.find((l) => l.day === day) ?? null;
    sentMap.set(s.id, { ...s, wordIds: [...new Set(wordIds)], lessonId: lesson?.id ?? null });
    for (const w of new Set(wordIds)) wordMap.get(w)!.sentenceIds.push(s.id);
  }

  const checkKnown = (text: string, day: number, where: string, extra: string[] = []) => {
    const dict = new Set([...knownBy(day), ...extra]);
    const unknown = segment(text, dict)
      .filter((t) => !t.known)
      .map((t) => t.token);
    if (unknown.length) err(where, `dùng chữ/từ chưa học tính đến ngày ${day}: ${[...new Set(unknown)].join(" ")}`);
  };
  const checkSentenceForDay = (sid: string, day: number, where: string) => {
    const s = sentMap.get(sid);
    if (!s) return err(where, `câu ${sid} không tồn tại`);
    checkKnown(s.zh, day, `${where} → ${sid}`, s.glossedNewWords.map((g) => g.zh));
  };

  // ---- grammar
  const gramMap = new Map<string, GrammarEntry>();
  for (const g of grammar) {
    const lesson = lessonsSorted.find((l) => l.grammar.includes(g.id)) ?? null;
    if (!lesson) warn(g.id, "chưa được bài học nào giới thiệu");
    for (const sid of g.exampleSentenceIds) {
      if (!sentMap.has(sid)) err(g.id, `câu ví dụ ${sid} không tồn tại`);
      else if (lesson) checkSentenceForDay(sid, lesson.day, g.id);
    }
    gramMap.set(g.id, { ...g, lessonId: lesson?.id ?? null });
  }

  // ---- exercises & steps
  const exercises = new Map<string, Exercise>();
  const addExercise = (e: Exercise) => {
    if (exercises.has(e.id)) err(e.id, "trùng id bài tập");
    exercises.set(e.id, e);
  };

  const builtLessons: LessonEntry[] = [];
  for (const l of lessonsSorted) {
    const known = knownBy(l.day);
    const knownWords = [...wordMap.values()].filter((w) => dayOf(w.lessonId) <= l.day);
    const knownChars = [...charMap.values()].filter((c) => dayOf(c.lessonId) <= l.day);
    const lessonWords = l.words.map((w) => wordMap.get(wordId(w))).filter(Boolean) as WordEntry[];
    const lessonChars = l.chars.map((h) => charMap.get(charId(h))).filter(Boolean) as CharacterEntry[];

    // auto exercises
    const autoIds: Record<string, string> = {};
    const makeWordMeaning = (w: WordEntry, suffix = "") => {
      const pool = knownWords.filter((x) => x.id !== w.id && x.meaningsVi[0] !== w.meaningsVi[0]);
      const sameLesson = pool.filter((x) => x.lessonId === l.id);
      const distract = [...pickDistinct(sameLesson, 3, w.id + suffix), ...pickDistinct(pool, 3, w.id + "m" + suffix)]
        .filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i)
        .slice(0, 3);
      const options = shuffle([w.meaningsVi[0], ...distract.map((d) => d.meaningsVi[0])], w.id + "opt" + suffix);
      return {
        id: `ex:auto:meaning:${w.id}${suffix}`, lessonId: l.id, type: "word_meaning" as const,
        targetSkill: "meaning" as const, macroSkill: "reading" as const,
        itemIds: [w.id], relatedItemIds: w.characterIds, pool: "practice" as const,
        prompt: { wordId: w.id, hanzi: w.simplified, showPinyin: l.day <= 3 },
        answer: { index: options.indexOf(w.meaningsVi[0]), text: w.meaningsVi[0] },
        options,
        hints: [{ level: 1, textVi: `Pinyin: ${w.pinyin}` }],
      };
    };
    const makeWordReading = (w: WordEntry, suffix = "") => {
      const variants = toneVariants(w.pinyin, 2);
      const other = pickDistinct(knownWords, 1, w.id + "r" + suffix, (x) => x.id === w.id || pinyinEquals(x.pinyin, w.pinyin));
      const opts = [...new Set([w.pinyin, ...variants, ...other.map((o) => o.pinyin)])].slice(0, 4);
      const options = shuffle(opts, w.id + "ropt" + suffix);
      return {
        id: `ex:auto:reading:${w.id}${suffix}`, lessonId: l.id, type: "word_reading" as const,
        targetSkill: "reading" as const, macroSkill: "reading" as const,
        itemIds: [w.id], relatedItemIds: w.characterIds, pool: "practice" as const,
        prompt: { wordId: w.id, hanzi: w.simplified },
        answer: { index: options.indexOf(w.pinyin), text: w.pinyin, spokenAs: w.spokenAs ?? null },
        options,
        hints: [{ level: 1, textVi: `Nghĩa: ${w.meaningsVi[0]}` }],
      };
    };
    const makeWordListening = (w: WordEntry, suffix = "") => {
      const distract = pickDistinct(knownWords, 3, w.id + "l" + suffix, (x) => x.id === w.id || x.simplified === w.simplified);
      const options = shuffle([w.simplified, ...distract.map((d) => d.simplified)], w.id + "lopt" + suffix);
      return {
        id: `ex:auto:listening:${w.id}${suffix}`, lessonId: l.id, type: "word_listening" as const,
        targetSkill: "listening" as const, macroSkill: "listening" as const,
        itemIds: [w.id], relatedItemIds: w.characterIds, pool: "practice" as const,
        prompt: { wordId: w.id, audioText: w.simplified },
        answer: { index: options.indexOf(w.simplified), text: w.simplified, pinyin: w.pinyin },
        options,
        hints: [{ level: 1, textVi: `Nghĩa: ${w.meaningsVi[0]}` }, { level: 2, textVi: `Pinyin: ${w.pinyin}` }],
      };
    };
    const makeCharRecognition = (c: CharacterEntry, suffix = "") => {
      const conf = c.confusables.map((x) => x.hanzi);
      const fill = pickDistinct(knownChars.map((x) => x.hanzi), 4, c.id + "c" + suffix, (h) => h === c.hanzi || conf.includes(h));
      const opts = [...new Set([c.hanzi, ...conf, ...fill])].slice(0, 4);
      const options = shuffle(opts, c.id + "copt" + suffix);
      const r = c.readings[0];
      return {
        id: `ex:auto:recognition:${c.id}${suffix}`, lessonId: l.id, type: "char_recognition" as const,
        targetSkill: "recognition" as const, macroSkill: "reading" as const,
        itemIds: [c.id], relatedItemIds: conf.map(charId), pool: "practice" as const,
        prompt: { charId: c.id, meaningVi: c.meaningsVi[0], pinyin: r.pinyin, contextWord: r.words[0] === c.hanzi ? null : r.words[0].replace(c.hanzi, "＿") },
        answer: { index: options.indexOf(c.hanzi), text: c.hanzi },
        options,
        hints: c.facts?.radical ? [{ level: 1, textVi: `Bộ thủ tra cứu: ${c.facts.radical}` }] : [],
      };
    };
    const makeStroke = (c: CharacterEntry) => ({
      id: `ex:auto:stroke:${c.id}`, lessonId: l.id, type: "stroke" as const,
      targetSkill: "writing" as const, macroSkill: "writing" as const,
      itemIds: [c.id], relatedItemIds: [], pool: "practice" as const,
      prompt: { charId: c.id, hanzi: c.hanzi, meaningVi: c.meaningsVi[0], pinyin: c.readings[0].pinyin },
      answer: { hanzi: c.hanzi },
      hints: [],
    });

    for (const w of lessonWords) {
      for (const [k, mk] of [["meaning", makeWordMeaning], ["reading", makeWordReading], ["listening", makeWordListening]] as const) {
        const e = mk(w);
        addExercise(e as Exercise);
        autoIds[`auto:${k}:${w.simplified}`] = e.id;
      }
    }
    for (const c of lessonChars) {
      const r = makeCharRecognition(c);
      addExercise(r as Exercise);
      autoIds[`auto:recognition:${c.hanzi}`] = r.id;
      const s = makeStroke(c);
      addExercise(s as Exercise);
      autoIds[`auto:stroke:${c.hanzi}`] = s.id;
    }

    // authored exercises
    const authoredIds: Record<string, string> = {};
    for (const a of l.exercises) {
      if (exerciseKeys.has(a.key)) err(l.id, `trùng key bài tập ${a.key}`);
      exerciseKeys.add(a.key);
      const e = authoredToExercise(a, l.id, l.day, { wordMap, charMap, sentMap, checkSentenceForDay, checkKnown, err });
      if (e) {
        addExercise(e);
        authoredIds[a.key] = e.id;
      }
    }

    // exit check
    const exitIds: string[] = [];
    for (const key of l.exitCheck) {
      if (authoredIds[key]) exitIds.push(authoredIds[key]);
      else if (key.startsWith("auto:")) {
        const [, kind, text] = key.split(":");
        const w = wordMap.get(wordId(text));
        const c = charMap.get(charId(text));
        let e: Exercise | null = null;
        if (kind === "meaning" && w) e = makeWordMeaning(w, ":exit") as Exercise;
        if (kind === "reading" && w) e = makeWordReading(w, ":exit") as Exercise;
        if (kind === "listening" && w) e = makeWordListening(w, ":exit") as Exercise;
        if (kind === "recognition" && c) e = makeCharRecognition(c, ":exit") as Exercise;
        if (!e) err(l.id, `exitCheck "${key}" không tạo được bài`);
        else if (!l.words.includes(text) && !l.chars.includes(text) && dayOf((w ?? c)!.lessonId) > l.day)
          err(l.id, `exitCheck "${key}" dùng mục chưa học`);
        else {
          addExercise(e);
          exitIds.push(e.id);
        }
      } else err(l.id, `exitCheck "${key}" không tồn tại`);
    }

    // steps theo chu trình 8 bước
    const steps: LessonStep[] = [];
    for (const i of l.intro) steps.push({ kind: "info", key: i.key, titleVi: i.titleVi, bodyVi: i.bodyVi, examples: i.examples });
    const exStep = (id: string, phase: LessonStep extends infer S ? (S extends { phase: infer P } ? P : never) : never) =>
      steps.push({ kind: "exercise", key: id, exerciseId: id, phase, isExitCheck: false });
    const authoredOf = (types: AuthoredExercise["type"][]) =>
      l.exercises.filter((a) => types.includes(a.type) && !l.exitCheck.includes(a.key)).map((a) => authoredIds[a.key]).filter(Boolean);

    authoredOf(["tone_identify", "pinyin_choose"]).forEach((id) => exStep(id, "see_hear"));
    for (const w of lessonWords) steps.push({ kind: "word", key: `w:${w.id}`, wordId: w.id });
    for (const c of lessonChars) steps.push({ kind: "char", key: `c:${c.id}`, charId: c.id });
    for (const g of l.grammar) {
      if (!gramMap.has(g)) err(l.id, `ngữ pháp ${g} không tồn tại`);
      steps.push({ kind: "grammar", key: `g:${g}`, grammarId: g });
    }
    lessonChars.forEach((c) => exStep(`ex:auto:recognition:${c.id}`, "discriminate"));
    lessonWords.forEach((w) => exStep(`ex:auto:meaning:${w.id}`, "recall_sound_meaning"));
    lessonWords.forEach((w) => exStep(`ex:auto:reading:${w.id}`, "recall_sound_meaning"));
    shuffle(lessonWords, l.id).forEach((w) => exStep(`ex:auto:listening:${w.id}`, "recall_form"));
    lessonChars.forEach((c) => exStep(`ex:auto:stroke:${c.id}`, "write"));
    authoredOf(["cloze", "sentence_order", "translate_choose", "reading_comprehension", "shadowing", "free_sentence"]).forEach((id) => exStep(id, "use"));
    for (const id of exitIds) steps.push({ kind: "exercise", key: `exit:${id}`, exerciseId: id, phase: "exit_check", isExitCheck: true });

    // Tránh hai bài cùng item liền kề ở cùng phase: xáo nhẹ trong phase đã làm qua shuffle listening.
    void known;
    builtLessons.push({
      id: l.id, day: l.day, titleVi: l.titleVi, objectivesVi: l.objectivesVi, prerequisites: l.prerequisites,
      estimatedMinutes: l.estimatedMinutes, isReviewDay: l.isReviewDay,
      charIds: lessonChars.map((c) => c.id), wordIds: lessonWords.map((w) => w.id), grammarIds: l.grammar,
      steps, exitCheckExerciseIds: exitIds,
    });
  }

  // ---- tái sử dụng: mục mới cần xuất hiện lại trong ≥ 2 bài sau
  for (const w of wordMap.values()) {
    if (!w.lessonId) continue;
    const d = dayOf(w.lessonId);
    const laterLessons = new Set<string>();
    for (const e of exercises.values()) {
      if (!e.lessonId || dayOf(e.lessonId) <= d) continue;
      const text = JSON.stringify(e.prompt) + JSON.stringify(e.options ?? []);
      if (text.includes(w.simplified)) laterLessons.add(e.lessonId);
    }
    for (const s of sentMap.values()) if (s.wordIds.includes(w.id) && s.lessonId && dayOf(s.lessonId) > d) laterLessons.add(s.lessonId);
    if (laterLessons.size < 2) warn(w.id, `chỉ được dùng lại trong ${laterLessons.size} bài sau (khuyến nghị ≥ 2)`);
  }

  const extraFacts = new Map<string, HanziFact>();
  for (const [h, f] of facts) if (!charMap.has(charId(h))) extraFacts.set(h, f);

  const versionHash = crypto.createHash("sha256").update(JSON.stringify(raw)).digest("hex").slice(0, 16);
  if (issues.some((i) => i.level === "error")) return { bundle: null, issues };
  return {
    bundle: { versionHash, notebook, characters: charMap, words: wordMap, sentences: sentMap, grammar: gramMap, lessons: builtLessons, exercises, extraFacts },
    issues,
  };
}

interface Ctx {
  wordMap: Map<ItemId, WordEntry>;
  charMap: Map<ItemId, CharacterEntry>;
  sentMap: Map<string, SentenceEntry>;
  checkSentenceForDay: (sid: string, day: number, where: string) => void;
  checkKnown: (text: string, day: number, where: string, extra?: string[]) => void;
  err: (where: string, message: string) => void;
}

function authoredToExercise(a: AuthoredExercise, lessonId: string, day: number, ctx: Ctx): Exercise | null {
  const id = `ex:${a.key}`;
  const where = `${lessonId}/${a.key}`;
  const base = { id, lessonId, relatedItemIds: [] as ItemId[], pool: "practice" as const };
  switch (a.type) {
    case "tone_identify":
      return {
        ...base, type: "tone_identify", targetSkill: null, macroSkill: "listening", itemIds: [],
        prompt: { audioText: a.hanzi, syllable: a.pinyin.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC"), hanzi: a.hanzi },
        answer: { tone: a.tone, pinyin: a.pinyin }, options: ["1", "2", "3", "4"], hints: a.hints,
      };
    case "pinyin_choose": {
      if (!a.options.includes(a.answer)) ctx.err(where, "đáp án không nằm trong options");
      const w = ctx.wordMap.get(wordId(a.hanzi));
      const options = shuffle(a.options, id);
      return {
        ...base, type: "pinyin_choose", targetSkill: w ? "reading" : null, macroSkill: "listening",
        itemIds: w ? [w.id] : [], relatedItemIds: w?.characterIds ?? [],
        prompt: { hanzi: a.hanzi, promptVi: a.promptVi, audioText: a.hanzi },
        answer: { index: options.indexOf(a.answer), text: a.answer }, options, hints: a.hints,
      };
    }
    case "cloze": {
      const s = ctx.sentMap.get(a.sentenceId);
      ctx.checkSentenceForDay(a.sentenceId, day, where);
      if (!s) return null;
      if (!s.zh.includes(a.blank)) ctx.err(where, `"${a.blank}" không có trong câu`);
      if (!a.options.includes(a.blank)) ctx.err(where, "đáp án không nằm trong options");
      const w = ctx.wordMap.get(wordId(a.targetWord));
      if (!w) ctx.err(where, `targetWord ${a.targetWord} không có`);
      const options = shuffle(a.options, id);
      return {
        ...base, type: "cloze", targetSkill: w ? "usage" : null, macroSkill: "reading",
        itemIds: w ? [w.id] : [], relatedItemIds: s.wordIds,
        prompt: { sentenceId: s.id, before: s.zh.slice(0, s.zh.indexOf(a.blank)), after: s.zh.slice(s.zh.indexOf(a.blank) + a.blank.length), vi: s.vi },
        answer: { index: options.indexOf(a.blank), text: a.blank, sentence: s.zh, pinyin: s.pinyin }, options, hints: a.hints,
      };
    }
    case "sentence_order": {
      const s = ctx.sentMap.get(a.sentenceId);
      ctx.checkSentenceForDay(a.sentenceId, day, where);
      if (!s) return null;
      if ([...hanOnly(a.tiles.join(""))].sort().join("") !== [...hanOnly(s.zh)].sort().join("")) ctx.err(where, "tiles không khớp với câu");
      return {
        ...base, type: "sentence_order", targetSkill: null, macroSkill: "writing", itemIds: [], relatedItemIds: s.wordIds,
        prompt: { tiles: shuffle(a.tiles, id), vi: s.vi },
        answer: { sentence: s.zh, han: hanOnly(s.zh), pinyin: s.pinyin }, hints: a.hints,
      };
    }
    case "translate_choose": {
      if (a.answerIndex >= a.options.length) ctx.err(where, "answerIndex vượt số options");
      ctx.checkKnown(a.options[a.answerIndex] ?? "", day, where);
      const w = a.targetWord ? ctx.wordMap.get(wordId(a.targetWord)) : undefined;
      if (a.targetWord && !w) ctx.err(where, `targetWord ${a.targetWord} không có`);
      const correct = a.options[a.answerIndex];
      const options = shuffle(a.options, id);
      return {
        ...base, pool: a.pool, type: "translate_choose", targetSkill: w ? "usage" : null, macroSkill: "reading",
        itemIds: w ? [w.id] : [], relatedItemIds: [],
        prompt: { promptVi: a.promptVi }, answer: { index: options.indexOf(correct), text: correct }, options, hints: a.hints,
      };
    }
    case "reading_comprehension": {
      a.passage.forEach((p) => ctx.checkKnown(p, day, where));
      if (a.answerIndex >= a.options.length) ctx.err(where, "answerIndex vượt số options");
      const correct = a.options[a.answerIndex];
      const options = shuffle(a.options, id);
      return {
        ...base, pool: a.pool, type: "reading_comprehension", targetSkill: null, macroSkill: "reading", itemIds: [],
        prompt: { passage: a.passage, questionVi: a.questionVi }, answer: { index: options.indexOf(correct), text: correct }, options, hints: a.hints,
      };
    }
    case "shadowing": {
      const s = ctx.sentMap.get(a.sentenceId);
      ctx.checkSentenceForDay(a.sentenceId, day, where);
      if (!s) return null;
      return {
        ...base, type: "shadowing", targetSkill: null, macroSkill: "speaking", itemIds: [], relatedItemIds: s.wordIds,
        prompt: { sentenceId: s.id, zh: s.zh, pinyin: s.pinyin, vi: s.vi, tipVi: a.tipVi ?? null }, answer: {}, hints: [],
      };
    }
    case "free_sentence": {
      a.mustUse.forEach((m) => ctx.checkKnown(m, day, where));
      return {
        ...base, type: "free_sentence", targetSkill: null, macroSkill: "writing", itemIds: [], relatedItemIds: [],
        prompt: { promptVi: a.promptVi, mustUse: a.mustUse }, answer: { sample: a.sampleAnswer }, hints: [],
      };
    }
  }
}

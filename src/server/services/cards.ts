/** Thẻ ôn: tạo từ bài học, hiển thị (không lộ đáp án), đáp án để chấm. */
import type { AppCtx } from "../context";
import { json, parse } from "../db/sqlite";
import { newId } from "@/lib/ids";
import { getScheduler, newCardState, type FsrsState } from "@/domain/scheduling/fsrs";
import type { CharacterEntry, WordEntry } from "@/content/types";
import { charId } from "@/content/types";
import { pickDistinct, shuffle } from "@/lib/random";
import { stripTones } from "@/lib/pinyin";
import { formatDecomposition } from "@/lib/ids-format";
import { addDays, startOfLocalDay, localDate } from "@/lib/time";
import type { Profile } from "./profile";

export type CardType =
  | "hanzi_to_meaning"
  | "hanzi_to_reading"
  | "audio_to_meaning"
  | "cloze"
  | "meaning_to_hanzi_select"
  | "meaning_to_hanzi_write";

export const CARD_SKILL: Record<CardType, string> = {
  hanzi_to_meaning: "meaning",
  hanzi_to_reading: "reading",
  audio_to_meaning: "listening",
  cloze: "usage",
  meaning_to_hanzi_select: "recognition",
  meaning_to_hanzi_write: "writing",
};

export interface CardRow {
  id: string;
  itemId: string;
  skill: string;
  cardType: CardType;
  fsrs: FsrsState;
  dueAt: string;
  state: number;
  reps: number;
  lapses: number;
  suspended: boolean;
  sourceLessonId: string | null;
  createdAt: string;
}

export function rowToCard(r: any): CardRow {
  return {
    id: r.id, itemId: r.item_id, skill: r.skill, cardType: r.card_type, fsrs: parse(r.fsrs), dueAt: r.due_at, state: r.state,
    reps: r.reps, lapses: r.lapses, suspended: !!r.suspended, sourceLessonId: r.source_lesson_id, createdAt: r.created_at,
  };
}

export function getCard(ctx: AppCtx, id: string): CardRow | null {
  const r = ctx.db.prepare("SELECT * FROM review_cards WHERE id = ?").get(id);
  return r ? rowToCard(r) : null;
}

export function allCards(ctx: AppCtx): CardRow[] {
  return (ctx.db.prepare("SELECT * FROM review_cards").all() as any[]).map(rowToCard);
}

/** Từ/chữ đã "mở" (bài học đã hoàn thành) — dùng làm phương án nhiễu. */
export function learnedItems(ctx: AppCtx) {
  const done = new Set((ctx.db.prepare("SELECT lesson_id FROM lesson_progress WHERE status = 'completed'").all() as any[]).map((r) => r.lesson_id));
  const words = [...ctx.content.words.values()].filter((w) => w.lessonId && done.has(w.lessonId));
  const chars = [...ctx.content.characters.values()].filter((c) => c.lessonId && done.has(c.lessonId));
  return { words, chars, done };
}

function sentenceFor(ctx: AppCtx, w: WordEntry, seed: string) {
  const candidates = w.sentenceIds.map((id) => ctx.content.sentences.get(id)!).filter((s) => s && s.zh.includes(w.simplified));
  return candidates.length ? shuffle(candidates, seed)[0] : null;
}

/** Thẻ nào được tạo cho item này */
export function cardTypesFor(ctx: AppCtx, itemId: string, profile: Profile): CardType[] {
  if (itemId.startsWith("word:")) {
    const w = ctx.content.words.get(itemId)!;
    const types: CardType[] = ["hanzi_to_meaning", "hanzi_to_reading", "audio_to_meaning"];
    if (w.sentenceIds.some((sid) => ctx.content.sentences.get(sid)?.zh.includes(w.simplified))) types.push("cloze");
    return types;
  }
  const types: CardType[] = ["meaning_to_hanzi_select"];
  if (profile.handwritingPriority !== "low") types.push("meaning_to_hanzi_write");
  return types;
}

/**
 * Tạo thẻ cho các mục của bài (idempotent nhờ UNIQUE(item_id, skill, card_type)).
 * Hạn đầu tiên: đầu ngày hôm sau (local). Khi tồn đọng ở mức "reduced", một nửa thẻ dời thêm 2 ngày.
 */
export async function createCardsForLesson(ctx: AppCtx, lessonId: string, profile: Profile, newItemFactor = 1): Promise<number> {
  const lesson = ctx.content.lessons.find((l) => l.id === lessonId);
  if (!lesson) return 0;
  const s = await getScheduler();
  const now = ctx.now();
  const today = localDate(now, profile.timezone);
  const dueDay1 = startOfLocalDay(addDays(today, 1), profile.timezone);
  const dueLater = startOfLocalDay(addDays(today, 3), profile.timezone);
  const items = [...lesson.wordIds, ...lesson.charIds];
  let created = 0;
  const insert = ctx.db.prepare(
    "INSERT OR IGNORE INTO review_cards (id, item_id, skill, card_type, fsrs, due_at, state, reps, lapses, suspended, source_lesson_id, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?)",
  );
  items.forEach((itemId, idx) => {
    for (const t of cardTypesFor(ctx, itemId, profile)) {
      const deferred = newItemFactor < 1 && idx % 2 === 1;
      const due = deferred ? dueLater : dueDay1;
      const st = newCardState(s, now, due);
      const r = insert.run(newId(), itemId, CARD_SKILL[t], t, json(st), due.toISOString(), lessonId, now.toISOString());
      created += Number(r.changes);
    }
  });
  return created;
}

/** item liên quan để chống lộ đáp án */
export function relatedItemIds(ctx: AppCtx, itemId: string): string[] {
  if (itemId.startsWith("word:")) return ctx.content.words.get(itemId)?.characterIds ?? [];
  const c = ctx.content.characters.get(itemId);
  if (!c) return [];
  const words = [...ctx.content.words.values()].filter((w) => w.characterIds.includes(itemId)).map((w) => w.id);
  return [...c.confusables.map((x) => charId(x.hanzi)), ...words];
}

export interface CardView {
  cardId: string;
  cardType: CardType;
  skill: string;
  itemId: string;
  variantSeed: string;
  prompt: Record<string, unknown>;
  options?: string[];
  inputMode: "self_rate" | "pinyin_text" | "choice" | "handwriting";
  hints: { level: number; textVi: string }[];
}

export interface CardExpected {
  text: string;
  pinyin?: string;
  options?: string[];
  answerIndex?: number;
  reveal: Record<string, unknown>;
}

/** Sinh nội dung thẻ + đáp án một cách tất định từ (card, seed). */
export function buildCard(ctx: AppCtx, card: CardRow, seed: string): { view: CardView; expected: CardExpected } {
  const { words, chars } = learnedItems(ctx);
  const base = { cardId: card.id, cardType: card.cardType, skill: card.skill, itemId: card.itemId, variantSeed: seed };
  if (card.itemId.startsWith("word:")) {
    const w = ctx.content.words.get(card.itemId)!;
    const sent = sentenceFor(ctx, w, seed);
    const reveal = { hanzi: w.simplified, pinyin: w.pinyin, spokenAs: w.spokenAs ?? null, meaningVi: w.meaningsVi.join("; "), noteVi: w.noteVi ?? null, example: sent ? { zh: sent.zh, pinyin: sent.pinyin, vi: sent.vi } : null };
    switch (card.cardType) {
      case "hanzi_to_meaning":
        return {
          view: { ...base, prompt: { hanzi: w.simplified, reveal }, inputMode: "self_rate", hints: sent ? [{ level: 1, textVi: `Trong câu: ${sent.zh}` }] : [] },
          expected: { text: w.simplified, reveal },
        };
      case "hanzi_to_reading": {
        const syll = w.pinyin.split(/\s+/).length;
        return {
          view: {
            ...base, prompt: { hanzi: w.simplified }, inputMode: "pinyin_text",
            hints: [
              { level: 1, textVi: `Âm đầu: ${w.pinyin.trim()[0].toLowerCase()}… (${[...w.simplified].length} âm tiết${syll > 1 ? "" : ""})` },
              { level: 2, textVi: `Không dấu: ${stripTones(w.pinyin)}` },
            ],
          },
          expected: { text: w.simplified, pinyin: w.pinyin, reveal },
        };
      }
      case "audio_to_meaning": {
        const distract = pickDistinct(words, 3, seed, (x) => x.id === w.id || x.meaningsVi[0] === w.meaningsVi[0]).map((x) => x.meaningsVi[0]);
        const fallback = pickDistinct([...ctx.content.words.values()], 3, seed + "f", (x) => x.id === w.id || distract.includes(x.meaningsVi[0])).map((x) => x.meaningsVi[0]);
        const options = shuffle([w.meaningsVi[0], ...[...distract, ...fallback].slice(0, 3)], seed + "o");
        return {
          view: { ...base, prompt: { audioText: w.simplified }, options, inputMode: "choice", hints: [{ level: 1, textVi: `Pinyin: ${w.pinyin}` }] },
          expected: { text: w.meaningsVi[0], options, answerIndex: options.indexOf(w.meaningsVi[0]), reveal },
        };
      }
      case "cloze": {
        const s = sent ?? { zh: w.simplified, vi: "", pinyin: "" };
        const pool = words.length >= 4 ? words : [...ctx.content.words.values()];
        const distract = pickDistinct(pool, 3, seed, (x) => x.id === w.id || s.zh.includes(x.simplified) || x.simplified.includes(w.simplified)).map((x) => x.simplified);
        const options = shuffle([w.simplified, ...distract], seed + "o");
        const at = s.zh.indexOf(w.simplified);
        return {
          view: {
            ...base, prompt: { before: s.zh.slice(0, at), after: s.zh.slice(at + w.simplified.length), vi: s.vi }, options, inputMode: "choice",
            hints: [{ level: 1, textVi: `Từ cần điền nghĩa là: ${w.meaningsVi[0]}` }],
          },
          expected: { text: w.simplified, options, answerIndex: options.indexOf(w.simplified), reveal },
        };
      }
    }
  }
  const c = ctx.content.characters.get(card.itemId) as CharacterEntry;
  const r = c.readings[0];
  const ctxWord = r.words.find((x) => x !== c.hanzi) ?? null;
  const reveal = { hanzi: c.hanzi, pinyin: r.pinyin, meaningVi: c.meaningsVi.join("; "), contextWord: ctxWord, radical: c.facts?.radical ?? null, decomposition: formatDecomposition(c.facts?.decomposition)?.parts ?? null };
  const prompt = { meaningVi: c.meaningsVi[0], pinyin: r.pinyin, contextWord: ctxWord ? ctxWord.replace(c.hanzi, "＿") : null };
  if (card.cardType === "meaning_to_hanzi_select") {
    const conf = c.confusables.map((x) => x.hanzi);
    const fill = pickDistinct(chars.map((x) => x.hanzi), 4, seed, (h) => h === c.hanzi || conf.includes(h));
    const options = shuffle([...new Set([c.hanzi, ...conf, ...fill])].slice(0, 4), seed + "o");
    return {
      view: { ...base, prompt, options, inputMode: "choice", hints: c.facts?.radical ? [{ level: 1, textVi: `Bộ thủ tra cứu: ${c.facts.radical}` }] : [] },
      expected: { text: c.hanzi, options, answerIndex: options.indexOf(c.hanzi), reveal },
    };
  }
  return {
    view: {
      ...base, prompt, inputMode: "handwriting",
      hints: formatDecomposition(c.facts?.decomposition) ? [{ level: 1, textVi: `Cấu tạo: ${formatDecomposition(c.facts?.decomposition)!.parts}` }] : [],
    },
    expected: { text: c.hanzi, reveal },
  };
}

import type { AppCtx } from "../context";
import { charId, wordId } from "@/content/types";
import { HttpError } from "./profile";
import { allMastery, masteryOf } from "./mastery";
import { lessonProgressMap } from "./lessons";

/** Kho tra cứu không ghi vào hồ sơ hoặc lịch ôn của người học. */
export function notebookList(ctx: AppCtx) {
  const mastery = new Map<string, Record<string, string>>();
  for (const m of allMastery(ctx)) mastery.set(m.itemId, { ...mastery.get(m.itemId), [m.skill]: m.status });
  const words = [...ctx.content.notebook.values()].map(w => ({
    id: w.id, simplified: w.simplified, traditional: w.traditional, pinyin: w.pinyin,
    meaningsVi: w.meaningsVi, topicId: w.topicId, topicVi: w.topicVi,
    inCourse: ctx.content.words.has(w.id), encountered: Object.values(mastery.get(w.id) ?? {}).some(s => s !== "unseen"),
  }));
  const examples = new Map<string, string>();
  for (const w of words) for (const ch of w.simplified) if (!examples.has(ch)) examples.set(ch, `${w.simplified}: ${w.meaningsVi[0]}`);
  const facts = new Map([...ctx.content.extraFacts]);
  for (const c of ctx.content.characters.values()) if (c.facts) facts.set(c.hanzi, c.facts);
  const characters = [...facts].map(([hanzi, f]) => {
    const taught = ctx.content.characters.get(charId(hanzi));
    return { id: charId(hanzi), hanzi, pinyin: taught?.readings.map(r => r.pinyin).join(", ") ?? f.mandarin ?? "",
      meaningVi: taught?.meaningsVi[0] ?? "", exampleVi: examples.get(hanzi) ?? "", hanViet: f.hanViet ?? "",
      inCourse: !!taught, encountered: Object.values(mastery.get(charId(hanzi)) ?? {}).some(s => s !== "unseen"),
      mastery: mastery.get(charId(hanzi)) ?? {},
    };
  }).sort((a, b) => Number(b.inCourse) - Number(a.inCourse) || a.pinyin.localeCompare(b.pinyin));
  const topics = [...new Map(words.map(w => [w.topicId, { id: w.topicId, label: w.topicVi }])).values()];
  return { words, characters, topics };
}

function referenceWords(ctx: AppCtx, hanzi: string) {
  return [...ctx.content.notebook.values()].filter(w => w.simplified.includes(hanzi)).map(w => ({
    id: w.id, simplified: w.simplified, pinyin: w.pinyin, meaningsVi: w.meaningsVi,
  }));
}

export function hanziList(ctx: AppCtx) {
  const done = lessonProgressMap(ctx);
  return [...ctx.content.characters.values()]
    .sort((a, b) => (a.lessonId ?? "").localeCompare(b.lessonId ?? ""))
    .map((c) => ({
      id: c.id, hanzi: c.hanzi, pinyin: c.readings.map((r) => r.pinyin).join(", "), meaningVi: c.meaningsVi[0], hanViet: c.facts?.hanViet ?? null,
      lessonId: c.lessonId, unlocked: c.lessonId ? done.get(c.lessonId)?.status === "completed" || done.get(c.lessonId)?.status === "in_progress" : false,
      mastery: masteryOf(ctx, c.id),
    }));
}

export function hanziDetail(ctx: AppCtx, hanzi: string) {
  const c = ctx.content.characters.get(charId(hanzi));
  if (!c) {
    const f = ctx.content.extraFacts.get(hanzi);
    if (f) return { kind: "reference" as const, hanzi, facts: f, words: referenceWords(ctx, hanzi), noteVi: "Chữ tra cứu mở rộng, chưa có trong bài học. Xem và luyện viết ở đây không thay đổi điểm hoặc lịch ôn." };
    throw new HttpError(404, "Chưa có chữ này trong nội dung");
  }
  const words = [...ctx.content.words.values()].filter((w) => w.characterIds.includes(c.id));
  const sentences = [...new Set(words.flatMap((w) => w.sentenceIds))].map((id) => ctx.content.sentences.get(id)!).filter(Boolean).slice(0, 6);
  const user = ctx.db.prepare("SELECT text_vi, author, updated_at FROM user_mnemonics WHERE char_id = ?").get(c.id) as any;
  const mistakes = ctx.db.prepare("SELECT kind, detail_vi, occurrences, status FROM mistakes WHERE item_id = ? ORDER BY last_seen_at DESC").all(c.id) as any[];
  return {
    kind: "taught" as const,
    char: c,
    referenceWords: referenceWords(ctx, hanzi),
    words: words.map((w) => ({ ...w, mastery: masteryOf(ctx, w.id) })),
    sentences,
    confusables: c.confusables.map((x) => ({ ...x, taught: ctx.content.characters.has(charId(x.hanzi)), facts: ctx.content.characters.get(charId(x.hanzi))?.facts ?? ctx.content.extraFacts.get(x.hanzi) ?? null })),
    userMnemonic: user ? { textVi: user.text_vi, author: user.author, updatedAt: user.updated_at } : null,
    mastery: masteryOf(ctx, c.id),
    mistakes,
    lesson: ctx.content.lessons.find((l) => l.id === c.lessonId) ? { id: c.lessonId, day: ctx.content.lessons.find((l) => l.id === c.lessonId)!.day } : null,
  };
}

export function saveUserMnemonic(ctx: AppCtx, hanzi: string, textVi: string, author: "user" | "ai") {
  const id = charId(hanzi);
  if (!ctx.content.characters.has(id)) throw new HttpError(404, "Chưa có chữ này");
  const t = textVi.trim().slice(0, 300);
  if (!t) {
    ctx.db.prepare("DELETE FROM user_mnemonics WHERE char_id = ?").run(id);
    return null;
  }
  ctx.db
    .prepare("INSERT INTO user_mnemonics (char_id, text_vi, author, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(char_id) DO UPDATE SET text_vi = excluded.text_vi, author = excluded.author, updated_at = excluded.updated_at")
    .run(id, t, author, ctx.now().toISOString());
  return { textVi: t, author };
}

export function wordDetail(ctx: AppCtx, simplified: string) {
  const taught = ctx.content.words.get(wordId(simplified));
  const reference = ctx.content.notebook.get(wordId(simplified));
  const w = reference ?? taught;
  if (!w) throw new HttpError(404, "Chưa có từ này");
  return { word: w, inCourse: !!taught, lessonId: taught?.lessonId ?? null,
    mastery: masteryOf(ctx, w.id), sentences: (taught?.sentenceIds ?? []).map((id) => ctx.content.sentences.get(id)).filter(Boolean),
    characters: [...new Set([...simplified])].map(hanzi => ({ hanzi,
      available: ctx.content.characters.has(charId(hanzi)) || ctx.content.extraFacts.has(hanzi),
    })),
    source: reference ? ctx.content.sources.find(s => s.id === reference.sourceId) ?? null : null,
  };
}

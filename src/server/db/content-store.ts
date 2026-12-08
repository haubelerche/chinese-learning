/** Ghi/đọc content.db. App chỉ đọc; script import ghi. */
import type { Db } from "./sqlite";
import type { ContentBundle } from "@/content/types";
import type { HanziFact } from "@/content/schema";

const TABLES = ["characters", "words", "notebook", "sentences", "grammar", "lessons", "exercises", "extra_facts", "sources"] as const;

export function writeContentDb(db: Db, bundle: ContentBundle, sources: unknown[]) {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    for (const t of TABLES) {
      db.exec(`DROP TABLE IF EXISTS ${t}`);
      db.exec(`CREATE TABLE ${t} (id TEXT PRIMARY KEY, data TEXT NOT NULL)`);
    }
    const put = (t: string, id: string, data: unknown) => db.prepare(`INSERT INTO ${t} (id, data) VALUES (?, ?)`).run(id, JSON.stringify(data));
    bundle.characters.forEach((v, k) => put("characters", k, v));
    bundle.words.forEach((v, k) => put("words", k, v));
    bundle.notebook.forEach((v, k) => put("notebook", k, v));
    bundle.sentences.forEach((v, k) => put("sentences", k, v));
    bundle.grammar.forEach((v, k) => put("grammar", k, v));
    bundle.lessons.forEach((v) => put("lessons", v.id, v));
    bundle.exercises.forEach((v, k) => put("exercises", k, v));
    bundle.extraFacts.forEach((v, k) => put("extra_facts", k, v));
    (sources as { id: string }[]).forEach((s) => put("sources", s.id, s));
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('versionHash', ?)").run(bundle.versionHash);
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('importedAt', ?)").run(new Date().toISOString());
    db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('scope', ?)").run(
      "Nội dung nhập môn 14 ngày (bản nháp). Chưa phải giáo trình HSK đầy đủ. Chưa nhập đề cương HSK.",
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export interface LoadedContent extends ContentBundle {
  sources: any[];
  meta: Record<string, string>;
}

export function readContentDb(db: Db): LoadedContent {
  const all = (t: string) => (db.prepare(`SELECT id, data FROM ${t}`).all() as { id: string; data: string }[]).map((r) => [r.id, JSON.parse(r.data)] as const);
  const meta = Object.fromEntries((db.prepare("SELECT key, value FROM meta").all() as { key: string; value: string }[]).map((r) => [r.key, r.value]));
  const lessons = all("lessons").map(([, v]) => v).sort((a: any, b: any) => a.day - b.day);
  return {
    versionHash: meta.versionHash,
    meta,
    characters: new Map(all("characters")),
    words: new Map(all("words")),
    notebook: db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'notebook'").get() ? new Map(all("notebook")) : new Map(),
    sentences: new Map(all("sentences")),
    grammar: new Map(all("grammar")),
    lessons,
    exercises: new Map(all("exercises")),
    extraFacts: new Map(all("extra_facts")) as Map<string, HanziFact>,
    sources: all("sources").map(([, v]) => v),
  };
}

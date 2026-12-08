import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export type Db = DatabaseSync;

export function openDb(file: string, opts: { readOnly?: boolean } = {}): Db {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file, { readOnly: opts.readOnly ?? false });
  if (!opts.readOnly) {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec("PRAGMA busy_timeout = 5000;");
  }
  return db;
}

let depth = 0;
/** Transaction đồng bộ (BEGIN IMMEDIATE). Hỗ trợ lồng bằng SAVEPOINT. */
export function tx<T>(db: Db, fn: () => T): T {
  const sp = `sp${depth}`;
  if (depth === 0) db.exec("BEGIN IMMEDIATE");
  else db.exec(`SAVEPOINT ${sp}`);
  depth++;
  try {
    const r = fn();
    depth--;
    if (depth === 0) db.exec("COMMIT");
    else db.exec(`RELEASE ${sp}`);
    return r;
  } catch (e) {
    depth--;
    if (depth === 0) db.exec("ROLLBACK");
    else db.exec(`ROLLBACK TO ${sp}`);
    throw e;
  }
}

export const json = (v: unknown) => JSON.stringify(v ?? null);
export const parse = <T = any>(v: unknown): T => (v == null ? (null as T) : (JSON.parse(String(v)) as T));

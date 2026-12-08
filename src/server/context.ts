/** Ngữ cảnh ứng dụng: DB người học + nội dung (cache trong process). */
import fs from "node:fs";
import { openDb, type Db } from "./db/sqlite";
import { migrate } from "./db/migrations";
import { readContentDb, type LoadedContent } from "./db/content-store";
import { env } from "./env";

export interface AppCtx {
  db: Db;
  content: LoadedContent;
  now: () => Date;
}

export class ContentMissingError extends Error {
  constructor(path: string) {
    super(`Chưa có ${path}. Chạy: npm run setup`);
  }
}

const g = globalThis as unknown as { __appCtx?: AppCtx; __contentMtime?: number };

export function getCtx(): AppCtx {
  const e = env();
  if (!fs.existsSync(e.contentDbPath)) throw new ContentMissingError(e.contentDbPath);
  const mtime = fs.statSync(e.contentDbPath).mtimeMs;
  if (!g.__appCtx) {
    const db = openDb(e.learnerDbPath);
    migrate(db);
    const cdb = openDb(e.contentDbPath, { readOnly: true });
    const content = readContentDb(cdb);
    cdb.close();
    g.__appCtx = { db, content, now: () => new Date() };
    g.__contentMtime = mtime;
  } else if (g.__contentMtime !== mtime) {
    const cdb = openDb(e.contentDbPath, { readOnly: true });
    g.__appCtx.content = readContentDb(cdb);
    cdb.close();
    g.__contentMtime = mtime;
  }
  return g.__appCtx;
}

/** Dùng cho test: tạo ctx với DB tạm. */
export function makeCtx(db: Db, content: LoadedContent, now: () => Date = () => new Date()): AppCtx {
  migrate(db);
  return { db, content, now };
}

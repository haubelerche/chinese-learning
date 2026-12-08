import fs from "node:fs";
import path from "node:path";
import { buildContent, loadRawContent } from "../src/content/build";
import { openDb } from "../src/server/db/sqlite";
import { writeContentDb } from "../src/server/db/content-store";

const raw = loadRawContent();
const { bundle, issues } = buildContent(raw);
const errors = issues.filter((i) => i.level === "error");
if (!bundle || errors.length) {
  for (const e of errors) console.error(`❌ [${e.where}] ${e.message}`);
  console.error("Không import vì nội dung còn lỗi. Chạy npm run content:validate.");
  process.exit(1);
}
const file = process.env.CONTENT_DB_PATH ?? "./data/content.db";
const tmp = file + ".tmp";
fs.mkdirSync(path.dirname(file), { recursive: true });
for (const f of [tmp, tmp + "-wal", tmp + "-shm"]) if (fs.existsSync(f)) fs.rmSync(f);
const db = openDb(tmp);
writeContentDb(db, bundle, (raw.sources as { sources: unknown[] }).sources);
db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
db.close();
for (const f of [tmp + "-wal", tmp + "-shm"]) if (fs.existsSync(f)) fs.rmSync(f);
fs.renameSync(tmp, file);
console.log(`Đã build ${file} (version ${bundle.versionHash}): ${bundle.lessons.length} bài, ${bundle.exercises.size} bài tập.`);

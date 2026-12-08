/**
 * Trích dữ kiện Hán tự từ nguồn gốc (không sửa tay):
 *  - content/raw/makemeahanzi/dictionary.txt  → bộ thủ, phân tích cấu tạo, etymology (LGPL)
 *  - content/raw/unihan/*.txt                  → số nét, âm Hán Việt (kVietnamese), biến thể phồn thể
 *  - node_modules/hanzi-writer-data            → có dữ liệu nét hay không (Arphic PL)
 * Kết quả: content/derived/hanzi-facts.json (được commit; raw có thể bị gitignore).
 *
 * Chạy: npx tsx scripts/extract-hanzi-facts.ts
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CharacterSchema, NotebookWordSchema, type HanziFact } from "../src/content/schema";

const root = process.cwd();
const raw = (...p: string[]) => path.join(root, "content", "raw", ...p);

function sha256(file: string) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

const chars = CharacterSchema.array().parse(JSON.parse(fs.readFileSync(path.join(root, "content/starter/characters.json"), "utf8")));
const wanted = new Set<string>();
for (const c of chars) {
  wanted.add(c.hanzi);
  c.confusables.forEach((x) => wanted.add(x.hanzi));
}

// Make Me a Hanzi
const notebookPath = path.join(root, "content/notebook/words.json");
if (fs.existsSync(notebookPath)) {
  const words = NotebookWordSchema.array().parse(JSON.parse(fs.readFileSync(notebookPath, "utf8")));
  for (const word of words) for (const ch of word.simplified) wanted.add(ch);
}

// Make Me a Hanzi
const mmah = new Map<string, any>();
for (const line of fs.readFileSync(raw("makemeahanzi", "dictionary.txt"), "utf8").split("\n")) {
  if (!line.trim()) continue;
  const o = JSON.parse(line);
  if (wanted.has(o.character)) mmah.set(o.character, o);
}

// Unihan
const cp = (ch: string) => "U+" + ch.codePointAt(0)!.toString(16).toUpperCase();
const fromCp = (s: string) => String.fromCodePoint(parseInt(s.slice(2), 16));
const unihan = new Map<string, Record<string, string>>();
function loadUnihan(file: string, fields: string[], filter?: (ch: string) => boolean) {
  for (const line of fs.readFileSync(raw("unihan", file), "utf8").split("\n")) {
    if (!line.startsWith("U+")) continue;
    const [code, field, value] = line.split("\t");
    if (!fields.includes(field)) continue;
    const ch = fromCp(code);
    if (filter && !filter(ch)) continue;
    const rec = unihan.get(ch) ?? {};
    rec[field] = value.trim();
    unihan.set(ch, rec);
  }
}
loadUnihan("Unihan_IRGSources.txt", ["kTotalStrokes", "kRSUnicode"], (c) => wanted.has(c));
loadUnihan("Unihan_Variants.txt", ["kTraditionalVariant"], (c) => wanted.has(c));
const tradNeeded = new Set<string>();
for (const ch of wanted) {
  const t = unihan.get(ch)?.kTraditionalVariant;
  if (t) t.split(" ").map(fromCp).forEach((x) => tradNeeded.add(x));
}
loadUnihan("Unihan_Readings.txt", ["kVietnamese", "kMandarin"], (c) => wanted.has(c) || tradNeeded.has(c));

const writerDir = path.join(root, "node_modules", "hanzi-writer-data");

const facts: Record<string, HanziFact> = {};
for (const ch of [...wanted].sort()) {
  const m = mmah.get(ch);
  const u = unihan.get(ch) ?? {};
  let hanViet: string | null = u.kVietnamese ?? null;
  let hanVietVia: string | null = null;
  if (!hanViet && u.kTraditionalVariant) {
    for (const t of u.kTraditionalVariant.split(" ").map(fromCp)) {
      const v = unihan.get(t)?.kVietnamese;
      if (t !== ch && v) {
        hanViet = v;
        hanVietVia = t;
        break;
      }
    }
  }
  const sources: string[] = [];
  if (m) sources.push("makemeahanzi");
  if (Object.keys(u).length) sources.push("unihan");
  const hasStrokeData = fs.existsSync(path.join(writerDir, `${ch}.json`));
  if (hasStrokeData) sources.push("hanzi-writer-data");
  facts[ch] = {
    hanzi: ch,
    strokeCount: u.kTotalStrokes ? Number(u.kTotalStrokes.split(" ")[0]) : null,
    mandarin: u.kMandarin ?? null,
    radical: m?.radical ?? null,
    decomposition: m?.decomposition && m.decomposition !== "？" ? m.decomposition : null,
    etymology: m?.etymology ?? null,
    hanViet,
    hanVietVia,
    hasStrokeData,
    sources,
  };
  void cp;
}

const outDir = path.join(root, "content", "derived");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, "hanzi-facts.json"),
  JSON.stringify(
    {
      _note: "Sinh tự động bởi scripts/extract-hanzi-facts.ts. Không sửa tay.",
      generatedFrom: {
        "makemeahanzi/dictionary.txt": sha256(raw("makemeahanzi", "dictionary.txt")),
        "unihan/Unihan_Readings.txt": sha256(raw("unihan", "Unihan_Readings.txt")),
        "unihan/Unihan_IRGSources.txt": sha256(raw("unihan", "Unihan_IRGSources.txt")),
        "unihan/Unihan_Variants.txt": sha256(raw("unihan", "Unihan_Variants.txt")),
      },
      facts,
    },
    null,
    1,
  ),
);
const missing = [...wanted].filter((c) => !facts[c].hasStrokeData);
console.log(`Đã trích ${Object.keys(facts).length} chữ. Thiếu dữ liệu nét: ${missing.join(" ") || "không"}`);

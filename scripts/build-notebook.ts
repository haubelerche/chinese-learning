/** Build kho tra cứu từ danh sách biên soạn + snapshot CC-CEDICT. Không tạo thẻ ôn. */
import fs from "node:fs";
import crypto from "node:crypto";
import { gunzipSync } from "node:zlib";
import { convert, pinyin } from "pinyin-pro";
import { NotebookWordSchema, WordSchema } from "../src/content/schema";
import { pinyinEquals } from "../src/lib/pinyin";

const snapshot = fs.readFileSync("content/raw/cedict/cedict.txt.gz");
const sha256 = crypto.createHash("sha256").update(snapshot).digest("hex");
const sources = JSON.parse(fs.readFileSync("content/sources.json", "utf8"));
const pinned = sources.sources.find((s: { id: string }) => s.id === "cc-cedict")?.sha256?.["cedict.txt.gz"];
if (sha256 !== pinned) throw new Error("Snapshot CC-CEDICT khác checksum đã khai báo; cần rà soát nguồn trước khi build.");
const text = gunzipSync(snapshot).toString("utf8");
if (!text.includes("Attribution-ShareAlike 4.0")) throw new Error("Kiểm lại giấy phép snapshot CC-CEDICT.");
type Entry = { traditional: string; simplified: string; pinyin: string; numeric: string; row: string };
const dictionary = new Map<string, Entry[]>();
for (const row of text.split(/\r?\n/)) {
  const match = row.match(/^(\S+) (\S+) \[([^\]]+)\] \/(.+)\/$/);
  if (!match) continue;
  const [, traditional, simplified, numeric] = match;
  const entry = { traditional, simplified, numeric, pinyin: convert(numeric.toLowerCase().replace(/u:/g, "v").replace(/[05]\b/g, "")), row };
  dictionary.set(simplified, [...(dictionary.get(simplified) ?? []), entry]);
}
const starters = WordSchema.array().parse(JSON.parse(fs.readFileSync("content/starter/words.json", "utf8")));
const groups: { id: string; label: string; items: { zh: string; vi: string }[] }[] = [];
for (const line of fs.readFileSync("content/notebook/selection.txt", "utf8").split(/\r?\n/)) {
  if (!line.trim()) continue;
  if (line.startsWith("#")) {
    const [id, label] = line.slice(1).split("|").map(value => value.trim());
    groups.push({ id, label, items: [] });
  } else for (const pair of line.split(";")) {
    const [zh, vi] = pair.split("|").map(x => x.trim());
    if (!zh || !vi || !groups.length) throw new Error(`Mục không hợp lệ: ${pair}`);
    groups.at(-1)!.items.push({ zh, vi });
  }
}
// Âm đọc theo nghĩa đã chọn; không dùng âm mặc định của chữ để quyết định nghĩa.
const readings: Record<string, string> = {
  "只": "zhī", "还": "hái", "长": "cháng", "种": "zhǒng", "教": "jiāo", "背": "bèi",
  "得": "de", "地": "de", "着": "zhe", "薄": "báo", "干": "gān", "空": "kōng",
  "重": "zhòng", "了": "le", "行李": "xíng li", "地方": "dì fang", "东西": "dōng xi", "便宜": "pián yi",
  "还是": "hái shi", "谢谢": "xiè xie", "认识": "rèn shi", "时候": "shí hou", "明白": "míng bai",
};
// Giản thể có thể gộp nhiều chữ phồn thể khác nghĩa dù cùng âm đọc.
const traditionalForms: Record<string, string> = {
  "家": "家", "只": "隻", "后": "後", "回": "回", "里": "裡",
  "球": "球", "云": "雲", "周": "週", "药": "藥", "钟": "鐘",
};
const meanings: Record<string, string> = {
  "只": "lượng từ đếm một số động vật (zhī)", "干": "khô (gān)", "地": "trợ từ nối trạng ngữ với động từ (de)",
  "得": "trợ từ dẫn bổ ngữ (de)", "背": "lưng (bèi)", "薄": "mỏng (báo)",
};
const candidates: { zh: string; vi: string; topicId: string; topicVi: string }[] = [];
for (const w of starters) candidates.push({ zh: w.simplified, vi: w.meaningsVi.join("; "), topicId: "nhap-mon", topicVi: "Nhập môn" });
// Luân phiên chủ đề để giới hạn 1.000 mục không làm mất các chủ đề ở cuối file.
for (let i = 0; i < Math.max(...groups.map(g => g.items.length)); i++)
  for (const group of groups) if (group.items[i]) candidates.push({ ...group.items[i], topicId: group.id, topicVi: group.label });
const words: ReturnType<typeof NotebookWordSchema.parse>[] = [];
const seen = new Set<string>();
const missing: string[] = [];
const readingReview: unknown[] = [];
for (const candidate of candidates) {
  if (seen.has(candidate.zh) || words.length === 1000) continue;
  seen.add(candidate.zh);
  const entries = dictionary.get(candidate.zh) ?? [];
  if (!entries.length) {
    const starter = starters.find(w => w.simplified === candidate.zh);
    if (starter) words.push(NotebookWordSchema.parse({ ...starter, traditional: starter.simplified,
      topicId: candidate.topicId, topicVi: candidate.topicVi, sourceId: "starter-authored",
      sourceEntry: `content/starter/words.json#${starter.simplified}`, sourcePinyin: starter.pinyin }));
    else missing.push(candidate.zh);
    continue;
  }
  const desired = readings[candidate.zh] ?? starters.find(w => w.simplified === candidate.zh)?.pinyin ?? pinyin(candidate.zh, { toneSandhi: false });
  const matches = entries.filter(e => pinyinEquals(e.pinyin, desired));
  const ranked = (matches.length ? matches : entries).slice().sort((a, b) => {
    const penalty = (e: Entry) => Number(/[A-Z]/.test(e.numeric)) * 10
      + Number(/\] \/(?:surname |variant of |old variant|used in )/i.test(e.row)) * 20
      + Number(!!traditionalForms[candidate.zh] && e.traditional !== traditionalForms[candidate.zh]) * 100;
    return penalty(a) - penalty(b);
  });
  const chosen = ranked[0];
  if (!pinyinEquals(chosen.pinyin, desired)) readingReview.push({ word: candidate.zh, wanted: desired, selected: chosen.pinyin, row: chosen.row });
  words.push(NotebookWordSchema.parse({
    simplified: candidate.zh, traditional: chosen.traditional, pinyin: chosen.pinyin,
    meaningsVi: [meanings[candidate.zh] ?? candidate.vi], topicId: candidate.topicId, topicVi: candidate.topicVi,
    contentStatus: "draft", sourceId: "cc-cedict", sourceEntry: chosen.row, sourcePinyin: chosen.numeric,
  }));
}
if (words.length !== 1000) throw new Error(`Chỉ có ${words.length} mục; cần thêm ứng viên.`);
fs.writeFileSync("content/notebook/words.json", JSON.stringify(words, null, 2) + "\n");
fs.writeFileSync("content/notebook/build-report.json", JSON.stringify({ sha256, words: words.length, missing, readingReview }, null, 2) + "\n");
console.log(JSON.stringify({ words: words.length, topics: new Set(words.map(w => w.topicId)).size, missing, readingReviewCount: readingReview.length }, null, 2));

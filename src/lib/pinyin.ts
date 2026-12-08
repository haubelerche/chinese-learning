/** So sánh pinyin không phụ thuộc cách gõ: dấu thanh (nǐ hǎo) hoặc số (ni3 hao3). */

const MARKS: Record<string, [string, number]> = {};
const table: [string, string][] = [
  ["a", "āáǎà"], ["e", "ēéěè"], ["i", "īíǐì"], ["o", "ōóǒò"], ["u", "ūúǔù"], ["ü", "ǖǘǚǜ"],
];
for (const [base, marks] of table) {
  [...marks].forEach((m, i) => (MARKS[m] = [base, i + 1]));
}

export interface PinyinKey {
  letters: string;
  tones: number[];
}

/** Chuẩn hóa thành chuỗi chữ cái (không dấu, không khoảng trắng) + danh sách thanh theo thứ tự. */
export function pinyinKey(input: string): PinyinKey {
  const s = input.normalize("NFC").toLowerCase().replace(/v/g, "ü").replace(/u:/g, "ü");
  let letters = "";
  const tones: number[] = [];
  for (const ch of s) {
    if (MARKS[ch]) {
      letters += MARKS[ch][0];
      tones.push(MARKS[ch][1]);
    } else if (/[1-4]/.test(ch)) {
      tones.push(Number(ch));
    } else if (/[a-zü]/.test(ch)) {
      letters += ch;
    }
    // bỏ qua khoảng trắng, dấu nháy, 0/5 (thanh nhẹ), dấu câu
  }
  return { letters, tones };
}

export function pinyinEquals(a: string, b: string): boolean {
  const ka = pinyinKey(a);
  const kb = pinyinKey(b);
  return ka.letters === kb.letters && ka.tones.join(",") === kb.tones.join(",");
}

/** Chỉ so phần chữ cái (bỏ thanh) — dùng để phân loại lỗi "đúng âm, sai thanh". */
export function pinyinLettersEqual(a: string, b: string): boolean {
  return pinyinKey(a).letters === pinyinKey(b).letters;
}

/** Tạo các phương án nhiễu bằng cách đổi thanh của một âm tiết. */
export function toneVariants(pinyin: string, count: number): string[] {
  const chars = [...pinyin.normalize("NFC")];
  const markedIdx = chars.map((c, i) => (MARKS[c] ? i : -1)).filter((i) => i >= 0);
  const out = new Set<string>();
  for (const idx of markedIdx) {
    const [base, tone] = MARKS[chars[idx]];
    const marks = table.find(([b]) => b === base)![1];
    for (let t = 1; t <= 4; t++) {
      if (t === tone) continue;
      const copy = [...chars];
      copy[idx] = [...marks][t - 1];
      out.add(copy.join(""));
      if (out.size >= count) return [...out];
    }
  }
  return [...out].slice(0, count);
}

export function toneOfSyllable(pinyin: string): number {
  const k = pinyinKey(pinyin);
  return k.tones[0] ?? 5;
}

/** Bỏ dấu thanh: "mā" -> "ma" */
export function stripTones(pinyin: string): string {
  return [...pinyin.normalize("NFC")].map((c) => (MARKS[c] ? MARKS[c][0] : c)).join("");
}

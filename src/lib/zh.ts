/** Tiện ích chữ Hán: nhận diện, bỏ dấu câu, tách từ theo từ điển (max-match). */

export function isHan(ch: string): boolean {
  return /\p{Script=Han}/u.test(ch);
}

export function hanOnly(text: string): string {
  return [...text].filter(isHan).join("");
}

export function hasHan(text: string): boolean {
  return [...text].some(isHan);
}

/**
 * Tách từ tham lam từ trái sang phải theo từ điển `dict`.
 * Ký tự Hán không có trong từ điển trả về token `known: false`.
 * Ký tự không phải chữ Hán bị bỏ qua.
 */
export function segment(text: string, dict: Set<string>, maxLen = 6): { token: string; known: boolean }[] {
  const chars = [...text];
  const out: { token: string; known: boolean }[] = [];
  let i = 0;
  while (i < chars.length) {
    if (!isHan(chars[i])) {
      i++;
      continue;
    }
    let matched = "";
    for (let len = Math.min(maxLen, chars.length - i); len >= 1; len--) {
      const cand = chars.slice(i, i + len).join("");
      if ([...cand].every(isHan) && dict.has(cand)) {
        matched = cand;
        break;
      }
    }
    if (matched) {
      out.push({ token: matched, known: true });
      i += [...matched].length;
    } else {
      out.push({ token: chars[i], known: false });
      i++;
    }
  }
  return out;
}

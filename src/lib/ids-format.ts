/** Đổi chuỗi IDS (vd "⿰女子") thành dạng dễ đọc "女 + 子" — ký tự ⿰ thường không có font trên điện thoại. */
const LAYOUT: Record<string, string> = {
  "⿰": "trái–phải", "⿱": "trên–dưới", "⿲": "trái–giữa–phải", "⿳": "trên–giữa–dưới", "⿴": "bao quanh", "⿵": "bao trên",
  "⿶": "bao dưới", "⿷": "bao trái", "⿸": "bao trên-trái", "⿹": "bao trên-phải", "⿺": "bao dưới-trái", "⿻": "chồng lên nhau",
};

export function formatDecomposition(ids: string | null | undefined): { parts: string; layoutVi: string | null } | null {
  if (!ids) return null;
  const chars = [...ids];
  const layoutVi = LAYOUT[chars[0]] ?? null;
  const parts = chars.filter((c) => !(c >= "⿰" && c <= "⿿") && c !== "？");
  if (!parts.length) return null;
  return { parts: parts.join(" + "), layoutVi };
}

/** Tìm không dấu; chấp nhận pinyin có số thanh và ü/u:/v. */
export function notebookSearchKey(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/u\u0308/g, "v")
    .replace(/u:/g, "v").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/[0-5\s'’\-]/g, "");
}

export function notebookMatches(query: string, fields: string[]): boolean {
  const q = notebookSearchKey(query.trim());
  return !q || fields.some(field => notebookSearchKey(field).includes(q));
}

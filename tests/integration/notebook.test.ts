import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { content, newCtx, onboard } from "./helpers";
import { buildContent, loadRawContent } from "@/content/build";
import { hanziDetail, notebookList, wordDetail } from "@/server/services/hanzi";
import { exportAll } from "@/server/services/backup";
import { getLessonView } from "@/server/services/lessons";
import { openDb } from "@/server/db/sqlite";
import { readContentDb, writeContentDb } from "@/server/db/content-store";
import { notebookMatches } from "@/lib/notebook-search";
import { convert } from "pinyin-pro";

describe("sổ tay mở rộng", () => {
  it("1.000 từ có nguồn, Pinyin đúng bản ghi gốc và dữ liệu nét cho mọi chữ", () => {
    const c = content();
    expect(c.notebook.size).toBe(1000);
    expect(new Set([...c.notebook.values()].map(w => w.topicId)).size).toBe(23);
    for (const w of c.notebook.values()) {
      expect(w.meaningsVi.every(v => v.trim().length > 0)).toBe(true);
      expect(c.sources.some(s => s.id === w.sourceId)).toBe(true);
      if (w.sourceId === "cc-cedict") {
        const row = w.sourceEntry.match(/^(\S+) (\S+) \[([^\]]+)\] \/(.+)\/$/)!;
        expect(row).not.toBeNull();
        expect(row[1]).toBe(w.traditional);
        expect(row[2]).toBe(w.simplified);
        expect(row[3]).toBe(w.sourcePinyin);
        expect(convert(w.sourcePinyin.toLowerCase().replace(/u:/g, "v").replace(/[05]\b/g, ""))).toBe(w.pinyin);
      }
      for (const ch of w.simplified) {
        const f = c.characters.get(`char:${ch}`)?.facts ?? c.extraFacts.get(ch);
        expect(f?.hasStrokeData, ch).toBe(true);
        expect(fs.existsSync(`node_modules/hanzi-writer-data/${ch}.json`)).toBe(true);
      }
    }
  });

  it("chọn đúng nghĩa của chữ đa âm và các chữ phồn thể gộp chung giản thể", () => {
    const cases = [
      ["了", "le", "completed action"], ["只", "zhī", "classifier for birds"],
      ["后", "hòu", "after"], ["家", "jiā", "home"], ["坐", "zuò", "to sit"],
      ["左", "zuǒ", "left"], ["回", "huí", "to return"], ["云", "yún", "cloud"],
      ["药", "yào", "medicine"], ["钟", "zhōng", "clock"], ["书", "shū", "book"],
      ["资源", "zī yuán", "resource"], ["友好", "yǒu hǎo", "friendly"],
    ];
    for (const [zh, py, gloss] of cases) {
      const w = content().notebook.get(`word:${zh}`)!;
      expect(w.pinyin, zh).toBe(py);
      expect(w.sourceEntry, zh).toContain(gloss);
    }
  });

  it("không mở rộng bài tập hoặc vốn từ đã học khi thêm kho tra cứu", () => {
    const raw = loadRawContent();
    const before = buildContent({ ...raw, notebook: [] }).bundle!;
    const after = content();
    expect(after.words).toEqual(before.words);
    expect(after.characters).toEqual(before.characters);
    expect(after.exercises).toEqual(before.exercises);
    expect(after.lessons).toEqual(before.lessons);
    expect(after.words.size).toBe(50);
  });

  it("duyệt kho, xem từ mới và chữ thành phần giữ nguyên dữ liệu người học", () => {
    const { ctx } = newCtx();
    try {
      onboard(ctx);
      getLessonView(ctx, "lesson:d02");
      const before = exportAll(ctx);
      const list = notebookList(ctx);
      expect(list.words.length).toBe(1000);
      expect(list.characters.length).toBe(868);
      const w = wordDetail(ctx, "咖啡");
      expect(w.inCourse).toBe(false);
      expect(w.mastery).toEqual({});
      expect(w.characters.every(c => c.available)).toBe(true);
      const c = hanziDetail(ctx, "咖");
      expect(c.kind).toBe("reference");
      expect(c.words.some(w => w.simplified === "咖啡")).toBe(true);
      expect(() => wordDetail(ctx, "不存在的测试词")).toThrow();
      expect(exportAll(ctx)).toEqual(before);
    } finally { ctx.db.close(); }
  });

  it("lưu và đọc lại kho từ; đọc được DB cũ chưa có bảng notebook", () => {
    const db = openDb(":memory:");
    try {
      const c = content();
      writeContentDb(db, c, c.sources);
      expect(readContentDb(db).notebook).toEqual(c.notebook);
      db.exec("DROP TABLE notebook");
      const old = readContentDb(db);
      expect(old.notebook.size).toBe(0);
      expect(old.words).toEqual(c.words);
    } finally { db.close(); }
  });

  it("tìm bằng nghĩa Việt không dấu, pinyin số thanh và các cách gõ ü", () => {
    for (const q of ["cà phê", "ca phe", "ka1 fei1", "kāfēi", "咖啡"]) expect(notebookMatches(q, ["咖啡", "kā fēi", "cà phê"])).toBe(true);
    for (const q of ["nv", "nu:3", "nǚ"]) expect(notebookMatches(q, ["nǚ"])).toBe(true);
    expect(notebookMatches("duong", ["đường"])).toBe(true);
    expect(notebookMatches("xyz", ["咖啡", "cà phê"])).toBe(false);
  });
});

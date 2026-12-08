import { buildContent, loadRawContent } from "../src/content/build";

const { bundle, issues } = buildContent(loadRawContent());
const errors = issues.filter((i) => i.level === "error");
const warnings = issues.filter((i) => i.level === "warning");
for (const i of warnings) console.log(`⚠️  [${i.where}] ${i.message}`);
for (const i of errors) console.log(`❌ [${i.where}] ${i.message}`);
if (bundle) {
  console.log("\nBáo cáo phạm vi (nội dung nhập môn, KHÔNG phải đề cương HSK):");
  console.log(`  Bài học: ${bundle.lessons.length} · Hán tự: ${bundle.characters.size} · Từ: ${bundle.words.size} · Câu: ${bundle.sentences.size} · Ngữ pháp: ${bundle.grammar.size} · Bài tập: ${bundle.exercises.size}`);
  console.log("  Đề cương HSK đã import: chưa có (xem docs/CURRICULUM_AND_SOURCES.md)");
  console.log(`  Sổ tay độc lập: ${bundle.notebook.size} mục từ · ${bundle.characters.size + bundle.extraFacts.size} chữ có dữ kiện`);
}
console.log(`\n${errors.length} lỗi, ${warnings.length} cảnh báo.`);
process.exit(errors.length ? 1 : 0);

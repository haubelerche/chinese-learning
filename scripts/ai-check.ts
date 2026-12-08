/** Kiểm tra AI local: Ollama, model, % GPU, một lượt sinh JSON có schema. */
import { z } from "zod";
import { OllamaAdapter } from "../src/server/ai/llm";
import { env } from "../src/server/env";

const e = env();
const llm = new OllamaAdapter(e.ollamaBaseUrl, e.llmModel, e.llmNumCtx, e.llmKeepAlive, 120000);
const st = await llm.status();
console.log(`Ollama: ${st.status} — ${st.detail}`);
if (st.status !== "ready" && st.status !== "busy") process.exit(1);

const schema = z.object({ replyVi: z.string(), example: z.object({ zh: z.string(), vi: z.string() }) });
for (const label of ["lần 1 (nạp model)", "lần 2 (đã nạp)"]) {
  const r = await llm.generate({
    task: "check", promptVersion: "check.v1", schema, temperature: 0.2,
    system: "Bạn là gia sư tiếng Trung cho người Việt. Trả lời JSON đúng schema, giải thích bằng tiếng Việt.",
    messages: [{ role: "user", content: "Giải thích ngắn: 你好 nghĩa là gì? Cho 1 câu ví dụ chỉ dùng 你, 好, 我, 是." }],
  });
  if (!r.ok) {
    console.log(`❌ ${label}: ${r.reason} ${r.message}`);
    process.exit(1);
  }
  console.log(`✅ ${label}: ${r.meta.latencyMs} ms, ${r.meta.tokensIn}→${r.meta.tokensOut} token, ${r.meta.attempts} lượt`);
  console.log("   ", JSON.stringify(r.data));
}
const st2 = await llm.status();
console.log(`Bộ nhớ: ${st2.gpu ?? "không rõ"} (mục tiêu: 100% GPU; nếu thấp hơn, giảm LLM_NUM_CTX hoặc dùng qwen3.5:4b)`);

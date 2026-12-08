---
name: local-ai-tutor
description: Use when writing code that calls the local LLM (Ollama, Qwen) - tutor chat, hints, explanations, writing feedback, mnemonics, mistake classification, prompts, AI output schemas, AI budget or caching, AI error handling, demo mode, or the ai:eval / ai:check scripts in this project
---

# Gia sư AI chạy local

## Tổng quan
LLM là Qwen3.5-9B qua Ollama, trên một GPU 8 GB. AI là **tùy chọn và không đáng tin mặc định**: mọi output phải qua schema và hậu kiểm, và không bao giờ ghi vào tiến trình. Đặc tả: `docs/AI_LOCAL_STACK.md`.

## Mẫu gọi bắt buộc
```ts
const ctx = await buildLearnerContext(db, { lessonId, question });   // dữ liệu có cấu trúc, ≤ ~1.5k token
const res = await llm.generate({
  task: "hint", promptVersion: "hint.v1",
  system: SYSTEM_PROMPTS.hint, messages: [...recentTurns(6), userMsg(ctx, question)],
  schema: HintSchema, timeoutMs: env.LLM_TIMEOUT_MS,
});
if (!res.ok) return showUnavailable(res.reason);        // UI: trạng thái rõ ràng, không có output thô
const checked = postCheckChinese(res.data, ctx.knownWords, dictionary); // tra pinyin từ điển, đánh dấu từ ngoài tập đã biết
await aiInteractions.insert(db, { ...res.meta, parsedOutput: checked, validationStatus: checked.status });
```

## Luật cứng
1. Luôn có `schema` (Zod), truyền vào Ollama qua `format`. Sai schema thì retry 1 lần; vẫn sai thì `invalid`.
2. Pinyin hiển thị cho người học lấy từ từ điển, không lấy từ chữ LLM viết.
3. AI không ghi Attempt, ReviewCard, SkillMastery, Mistake. Riêng `classify_mistake` thì kết quả đi qua service Mistake và phải gắn `attemptId`.
4. Ghi tiến trình trước, gọi AI sau. Lỗi AI hoặc timeout không làm mất dữ liệu.
5. Không có Ollama thì `NullAdapter` trả `unavailable`. Mọi luồng học/ôn vẫn chạy. `AI_MODE=demo` thì mọi output có nhãn **DEMO**.
6. Concurrency 1, có hàng đợi và hủy được. Kiểm ngân sách `AiUsage` trước khi gọi.
7. Mẹo nhớ từ AI có `kind: "mnemonic"` và nhãn "Mẹo nhớ (AI tạo)". Câu hỏi nguồn gốc chữ mà không có nguồn trong context thì trả lời rằng không có dữ liệu nguồn.
8. Đổi prompt thì tăng `promptVersion`, chạy `npm run ai:eval`, ghi kết quả.

## Hành vi sư phạm (đặt vào system prompt và kiểm trong eval)
Giải thích tiếng Việt vừa sức · gợi ý từng bậc trước khi đưa đáp án · ví dụ dùng từ đã biết · cho bài luyện đúng lỗi vừa gặp · hỏi lại bằng biến thể · câu ngoài bài thì trả lời ngắn rồi mời quay lại. Phản hồi bài viết tách: nội dung / ngữ pháp / diễn đạt. Mỗi lỗi gồm: lỗi, lý do, sửa tối thiểu (giữ ý), bản tự nhiên hơn.

## Kiểm tra môi trường
`ollama ps` phải báo `100% GPU`. Nếu không, giảm `LLM_NUM_CTX` hoặc chuyển sang `qwen3.5:4b`. Test tự động dùng Fake adapter, không gọi Ollama.

## Red flags
- Hiển thị `rawOutput` khi parse lỗi.
- Đưa toàn bộ lịch sử chat vào prompt thay vì snapshot có cấu trúc.
- "Model nói người học đã hiểu, nên tăng mastery".
- Gọi LLM trong transaction nộp bài.
- Chọn hoặc đổi model mà không chạy eval.

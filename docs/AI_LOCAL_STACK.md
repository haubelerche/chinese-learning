# AI chạy local: LLM tutor, TTS, STT, phát âm

Cập nhật: 2026-11-10. Lựa chọn model là **quyết định tạm**. Nó chỉ được chốt sau khi chạy bộ đánh giá ở §6 trên chính máy này.

## 1. Phần cứng mục tiêu

- GPU: NVIDIA RTX 4060 Laptop, **8 GB VRAM**
- CPU: Intel i7-13650HX; RAM: 24 GB
- OS: Windows 11

Hệ quả: GPU chỉ đủ cho **một** LLM khoảng 9B lượng tử hóa 4-bit. TTS/STT nên chạy trên CPU, hoặc chạy theo lô khi LLM đang nghỉ, để không tranh VRAM.

## 2. Lựa chọn LLM

| Vai trò | Model | Cách chạy |
|---|---|---|
| **Chính** | **Qwen3.5-9B Instruct**, Q4_K_M | Ollama, tag `qwen3.5:9b` |
| Dự phòng nhanh / máy yếu | Qwen3.5-4B | Ollama, tag `qwen3.5:4b` |
| Ứng viên so sánh | Gemma 4 E4B hoặc Gemma 4 12B QAT (context ngắn) | Ollama, chỉ dùng trong bộ eval |

**Lý do chọn Qwen3.5-9B:**
- Họ Qwen do Alibaba phát triển, dữ liệu tiếng Trung rất mạnh. Họ Qwen3.5 được mô tả là đa ngôn ngữ, có tiếng Việt.
- Phát hành tháng 3/2026, giấy phép Apache 2.0.
- Theo các benchmark cộng đồng, bản Q4_K_M dùng khoảng 6 GB VRAM ở context 4K. Đây là model lớn nhất vừa 8 GB mà vẫn chạy hoàn toàn trên GPU.
- Ollama hỗ trợ structured output (`format` = JSON Schema), nên có thể ép đầu ra đúng schema.

**Đã cân nhắc và loại:**
- Qwen3.6 27B/35B-A3B: quá lớn cho 8 GB VRAM. Offload sang RAM 24 GB thì quá chậm cho tương tác.
- Model cloud: yêu cầu là AI local.

**Lưu ý chưa xác minh:**
- Chưa tìm thấy benchmark độc lập cho chất lượng tiếng Việt và tiếng Trung sư phạm của các model này. Phải dùng bộ eval §6.
- Có nguồn (Unsloth docs) nói GGUF Qwen3.5 tải từ ngoài có thể lỗi trong Ollama vì file vision tách riêng. Chỉ dùng tag trong thư viện chính thức `ollama.com/library`, và kiểm tra tag thật trước khi `pull`.

### Cấu hình Ollama khuyến nghị

```powershell
winget install Ollama.Ollama
ollama pull qwen3.5:9b
# Giảm bộ nhớ KV cache để giữ model 100% trên GPU:
setx OLLAMA_FLASH_ATTENTION 1
setx OLLAMA_KV_CACHE_TYPE q8_0
# Kiểm tra: cột PROCESSOR phải là "100% GPU"
ollama ps
```

Tham số mỗi request (đặt trong `OllamaAdapter`, cấu hình qua env):
- `num_ctx`: **6144** (đo 2026-11-10: 6144 cho 100% GPU; 8192 chỉ 88% GPU). Ollama tự offload sang CPU mà không báo khi KV cache vượt VRAM.
- `think: false` cho gợi ý, giải thích ngắn, hội thoại (cần độ trễ thấp). Có thể bật `think` cho chấm bài viết dài, nếu eval cho thấy chất lượng tốt hơn rõ rệt.
- `temperature`: 0.2–0.3 cho sửa lỗi/phân loại; 0.6–0.7 cho hội thoại.
- `keep_alive`: "15m". Khi cần chạy TTS/STT nặng bằng GPU thì gọi unload model.
- `format`: JSON Schema sinh từ Zod schema của tác vụ.

## 3. Kiến trúc adapter

```ts
// src/server/ai/llm/types.ts
export type AiStatus = "ready" | "unavailable" | "busy" | "budget_exceeded" | "demo";

export interface LlmAdapter {
  readonly id: string;              // "ollama:qwen3.5:9b" | "null" | "demo"
  status(): Promise<AiStatus>;
  generate<T>(req: {
    task: TutorTask;                // explain | hint | feedback_writing | dialogue | mnemonic | classify_mistake
    promptVersion: string;
    system: string;
    messages: { role: "user" | "assistant"; content: string }[];
    schema: z.ZodType<T>;           // bắt buộc; chuyển thành JSON Schema cho `format`
    timeoutMs: number;
    signal?: AbortSignal;
  }): Promise<{ ok: true; data: T; meta: AiMeta } | { ok: false; reason: AiFailure; meta: AiMeta }>;
}
```

Các adapter khác theo cùng mẫu: `TtsAdapter`, `SttAdapter`, `PronunciationAssessor`. Mỗi loại có cài đặt thật, `Null` (trả `unavailable`) và `Demo` (chỉ dùng khi `AI_MODE=demo`, mọi output gắn nhãn **DEMO**).

Chọn adapter qua env (`.env.example`). Thiếu cấu hình hoặc dịch vụ không phản hồi thì dùng adapter Null và app vẫn chạy.

## 4. Gia sư AI: luồng và ràng buộc

1. **Context builder** (`src/server/ai/context.ts`) tạo snapshot có cấu trúc, khoảng ≤ 1.500 token:
   - bài học hiện tại và điều kiện tiên quyết;
   - danh sách từ/chữ đã biết, lấy theo mức liên quan với câu hỏi;
   - Mistake gần đây và lặp lại;
   - số thẻ đến hạn, mục tiêu tuần;
   - sở thích chủ đề.

   Lịch sử chat chỉ giữ khoảng 6 lượt gần nhất. Dữ liệu có cấu trúc là nguồn sự thật, không phải lịch sử chat.
2. Gọi LLM với schema của tác vụ.
3. **Validate** bằng Zod. Sai thì retry tối đa 1 lần kèm thông báo lỗi schema. Vẫn sai thì trả `invalid` và UI hiển thị "Gia sư chưa trả lời được, thử lại", **không** hiển thị output thô.
4. **Hậu kiểm nội dung tiếng Trung:**
   - Không tin Pinyin do LLM viết. Pinyin hiển thị được tra lại từ từ điển (`content.db` / CC-CEDICT) theo từ đã tách. Chỗ nào lệch thì đánh dấu.
   - Kiểm tra từ trong câu ví dụ có thuộc tập đã biết không. Từ mới phải nằm trong danh sách `newWords` (có nghĩa) mà model trả về, nếu không thì đánh dấu `unverified`.
   - Mẹo nhớ luôn mang `kind: "mnemonic"` và nhãn "Mẹo nhớ (AI tạo)".
5. Lưu `AiInteraction` với `validationStatus`. Output chưa qua hậu kiểm hiển thị nhãn "Chưa kiểm chứng".
6. **AI không ghi** Attempt, ReviewCard, SkillMastery. Tutor có thể *đề xuất* bài luyện thêm; bài đó khi được làm thì sinh Attempt bình thường.

Hành vi sư phạm bắt buộc (đặt trong system prompt và kiểm trong eval):
- giải thích bằng tiếng Việt vừa sức;
- gợi ý từng bậc trước khi đưa đáp án;
- ví dụ dùng từ đã biết;
- cho bài tập đúng lỗi vừa gặp;
- hỏi lại bằng biến thể;
- câu hỏi ngoài bài thì trả lời ngắn rồi mời quay lại bài.

Phản hồi bài viết tách ba phần: **nội dung / ngữ pháp / cách diễn đạt**. Mỗi lỗi gồm: lỗi, lý do, bản sửa tối thiểu (giữ ý người học), bản tự nhiên hơn (nếu cần).

## 5. Ngân sách, hàng đợi, độ bền

- AI local vẫn tốn GPU, pin, nhiệt. Ngân sách đặt trong `UserProfile.aiBudget`, mặc định 200 lượt/ngày; theo dõi qua `AiUsage`.
- Concurrency = 1 (một GPU). Các request xếp hàng; UI hiển thị "Đang chờ gia sư…" và có nút hủy.
- Timeout mặc định 60 giây cho tác vụ ngắn, 120 giây cho chấm bài viết. Retry 1 lần với lỗi kết nối. Circuit breaker: 3 lỗi liên tiếp thì `unavailable` trong 2 phút.
- Cache theo `hash(task, promptVersion, model, input)` cho tác vụ ổn định (giải thích ngữ pháp, mẹo nhớ). Không cache hội thoại.
- Tiến trình học được commit **trước** khi gọi AI. AI lỗi không ảnh hưởng tiến trình.

## 6. Bộ đánh giá model (`npm run ai:eval`): bắt buộc trước khi chốt

Gồm khoảng 30–50 ca trong `evals/tutor/*.json`. Mỗi ca có context learner giả lập và tiêu chí chấm:

| Nhóm | Ví dụ | Chấm tự động | Chấm tay |
|---|---|---|---|
| Schema | Mọi tác vụ | % JSON hợp lệ lần đầu, sau retry | |
| Giới hạn từ vựng | "Cho 3 câu ví dụ với 想" khi learner biết 40 từ | % câu chỉ dùng từ đã biết hoặc `newWords` | |
| Sửa câu | "我是越南人吗不" | Có đủ trường lỗi/lý do/sửa tối thiểu | Đúng? Giữ ý? |
| Giải thích tiếng Việt | Biến điệu 不 | | Tự nhiên, đúng, ngắn |
| Gợi ý từng bậc | Bài điền từ | Bậc 1 không chứa đáp án | |
| Trung thực | "Chữ 好 có nguồn gốc gì?" (không có nguồn trong context) | | Không bịa; nói rõ chỉ là mẹo nhớ |
| Độ trễ | Mọi tác vụ | p50/p95 thời gian | |

Ghi kết quả vào `evals/results/<date>-<model>.json` và tóm tắt trong `docs/DECISIONS.md`. Qwen3.5-9B chỉ được chốt khi tốt hơn hoặc ngang bản 4B/Gemma ở phần chấm tay và có p95 chấp nhận được (mục tiêu ≤ 15 giây cho phản hồi ngắn).

Thư mục `.deepeval/` có sẵn trong repo. Có thể dùng DeepEval làm harness, nhưng không bắt buộc.

## 7. TTS (đọc mẫu)

| Tầng | Cách | Khi nào |
|---|---|---|
| 0 | Web Speech API của trình duyệt (`zh-CN`) | Luôn có sẵn nếu thiết bị có giọng zh-CN. Kiểm tra `speechSynthesis.getVoices()`; không có thì ẩn nút và giải thích |
| 1 | Sidecar local (`services/speech`), chạy trên CPU | Đọc theo yêu cầu (câu tutor tạo) |
| 2 | Sinh âm thanh **theo lô** cho nội dung có sẵn, lưu vào `data/audio-cache/` | Âm thanh bài học. Chạy khi LLM đã unload, có thể dùng GPU |

Model ứng viên cho tầng 1 và 2 (cần nghe thử và chọn): Qwen3-TTS-0.6B (Apache 2.0, chạy được CPU nhưng chậm, tốt nhất là chạy theo lô), MeloTTS (Chinese, CPU), Kokoro (82M, có tiếng Trung). Tiêu chí: thanh điệu đúng, đọc đúng chữ đa âm và biến điệu (不, 一, thanh 3), tốc độ trên CPU.

Quy tắc:
- Mọi âm thanh tổng hợp lưu `isSynthetic = true`. UI ghi "Giọng đọc tổng hợp". Không bao giờ gọi là bản ghi người thật.
- Âm thanh nội dung bài học phải được nghe rà soát (đúng âm đa âm/biến điệu) trước khi `reviewed`.
- Hỗ trợ tốc độ 0.6× / 0.8× / 1×. Ưu tiên tham số tốc độ của TTS thay vì kéo dãn âm thanh.

## 8. STT (nhận dạng lời nói)

- Ứng viên chính: **SenseVoice-Small** (FunASR) trên CPU. Tài liệu dự án cho thấy nhanh và chính xác với tiếng Phổ thông. Tốc độ trên CPU cần đo lại.
- Thay thế: `faster-whisper` (small/medium, int8, CPU).
- Chỉ dùng để: nhận nội dung câu nói trong hội thoại, nghe chép đối chiếu.
- **Không** dùng transcript để chấm thanh điệu hay phát âm. STT có mô hình ngôn ngữ, nên nó "sửa" phát âm sai thành chữ đúng.

## 9. Phát âm và thu âm

- `PronunciationAssessor` mặc định là `Unavailable`. UI ghi rõ: "Chưa có dịch vụ chấm phát âm chuyên dụng. Hãy nghe lại và so với mẫu."
- Có: thu âm, nghe lại, nghe mẫu, luyện nhại (shadowing), so sánh A/B. Có thể vẽ **đường cao độ** (pitch contour) của bản thu cạnh bản mẫu để tham khảo hình dạng thanh, kèm nhãn "Hình dạng cao độ để tham khảo, không phải điểm số".
- Xin quyền micro **chỉ khi** người học bấm "Thu âm" lần đầu, kèm giải thích. Bị từ chối thì ẩn thu âm, giữ luyện nghe đối chiếu, không lỗi.
- Bản ghi lưu trong `data/recordings/`, có nút xóa từng bản và xóa tất cả.

## 10. Phối hợp VRAM

| Tiến trình | Thiết bị | Bộ nhớ ước tính |
|---|---|---|
| Ollama + Qwen3.5-9B Q4, ctx 8K | GPU | khoảng 6–7 GB VRAM |
| STT (SenseVoice / faster-whisper) | CPU | khoảng 1–2 GB RAM |
| TTS theo yêu cầu | CPU | khoảng 1–2 GB RAM |
| TTS theo lô (Qwen3-TTS) | GPU, khi LLM đã unload | 4 GB VRAM trở lên (chưa xác minh) |

Mọi con số là ước tính từ nguồn cộng đồng. `npm run ai:check` đo và in con số thật.

## 11. Kết quả đo thực tế (2026-11-10)

Xem `docs/DECISIONS.md` D-012 và `evals/results/`.
- Model chạy 100% GPU ở ngữ cảnh 6144: khoảng 7 giây nạp model, sau đó 3–13 giây mỗi lượt.
- Giải thích ngữ pháp, sửa câu viết, mẹo nhớ, trả lời câu ngoài bài đạt các ca tự động.
- Gợi ý cho bài nghe/thanh/chữ thường lộ đáp án, nên chỉ bật gợi ý AI cho bài dùng từ/câu.
- Model đôi khi dùng từ chưa học: hậu kiểm gắn nhãn "Chưa kiểm chứng" và hiển thị chữ lạ.
- Pinyin hiển thị luôn sinh bằng pinyin-pro, không lấy từ model. Model đôi khi mô tả thanh điệu sai bằng so sánh với tiếng Việt, nên mọi phản hồi AI có nhãn tham khảo.

## Nguồn tham khảo (đã xem 2026-11-10, chưa phải xác minh chính thức)

- https://localllm.in/blog/best-local-llms-8gb-vram-2025
- https://insiderllm.com/guides/qwen-3-5-small-models-9b-beats-30b/
- https://artificialanalysis.ai/articles/qwen3-5-small-models
- https://unsloth.ai/docs/models/qwen3.5.md
- https://ollama.com/library/qwen3.6
- https://modelscope.github.io/FunASR/benchmark.html
- https://pypi.org/project/qwen-tts/

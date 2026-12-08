# Nhật ký quyết định

Mỗi quyết định ghi: ngày, quyết định, lý do, phương án đã loại, trạng thái (tạm / chốt). Thêm mục mới ở cuối.

## D-001 · 2026-11-10 · Stack web (tạm)
Chọn Next.js (App Router) + TypeScript + Tailwind, chạy trên Node 24 có sẵn trên máy.
Lý do: UI và API cùng repo; secrets chỉ ở server; phổ biến.
Đã loại: SPA thuần + backend riêng. Phương án này có thêm một tiến trình phải chạy mà không có lợi ích rõ cho ứng dụng một người dùng.

## D-002 · 2026-11-10 · SQLite hai file (tạm)
`content.db` (build từ `content/`) và `learner.db` (người học). Dùng better-sqlite3 + Drizzle.
Lý do: bền, một file, transaction đồng bộ giúp idempotency đơn giản, dễ backup/export. Tách rõ nội dung và người học.
Đã loại: Postgres/Supabase, vì quá nặng cho app local một người.

## D-003 · 2026-11-10 · FSRS qua ts-fsrs (chốt)
PLAN yêu cầu ưu tiên FSRS dùng thư viện đã kiểm thử. `ts-fsrs` là bản TypeScript chính thức của nhóm open-spaced-repetition.

## D-004 · 2026-11-10 · LLM local: Qwen3.5-9B Q4 qua Ollama (tạm, chờ eval)
Máy có RTX 4060 Laptop 8 GB VRAM và 24 GB RAM. Qwen3.5-9B Q4_K_M được ước tính dùng khoảng 6 GB VRAM, mạnh tiếng Trung, đa ngôn ngữ, Apache 2.0, Ollama hỗ trợ structured output.
Dự phòng: Qwen3.5-4B. Ứng viên so sánh: Gemma 4 E4B / 12B QAT.
Đã loại: Qwen3.6 27B/35B-A3B (không vừa VRAM), mọi model cloud (yêu cầu chạy local).
Điều kiện chốt: bộ eval ở AI_LOCAL_STACK §6.

## D-005 · 2026-11-10 · TTS/STT trên CPU qua sidecar Python (tạm)
Để GPU cho LLM. STT: SenseVoice-Small (ứng viên), faster-whisper (thay thế). TTS: chọn giữa Qwen3-TTS-0.6B (theo lô), MeloTTS, Kokoro sau khi nghe thử. Tầng 0: Web Speech API.

## D-006 · 2026-11-10 · Không chấm phát âm tự động (chốt cho tới khi có dịch vụ chuyên dụng)
STT không phải bằng chứng đủ để chấm thanh điệu. Chỉ cung cấp nghe đối chiếu và đường cao độ tham khảo.

## D-007 · 2026-11-10 · Truy cập từ điện thoại qua HTTPS (tạm)
Micro cần secure context. Ưu tiên Tailscale serve, sau đó tới Caddy + mkcert. Có passcode vì app lộ ra LAN.

## D-008 · 2026-11-10 · node:sqlite thay cho better-sqlite3 + Drizzle (chốt, thay D-002 phần thư viện)
Node 24 có sẵn `node:sqlite` (DatabaseSync). Không cần build module native trên Windows. SQL viết tay, migration trong `src/server/db/migrations.ts`. Vẫn giữ hai file `content.db` và `learner.db`.
Đánh đổi: module còn gắn nhãn experimental (in cảnh báo; các script tắt bằng `--disable-warning=ExperimentalWarning`).

## D-009 · 2026-11-10 · Vitest 4 + chuẩn hóa ký tự ổ đĩa (chốt)
Vitest 5.1.0 và 4.x đều lỗi "failed to find the current suite" khi cwd là `c:\...` (chữ thường, như terminal VS Code/Git Bash), do module bị nạp hai lần. `scripts/run-vitest.mjs` và `scripts/serve.mjs` đổi cwd sang `C:\...` trước khi chạy.

## D-010 · 2026-11-10 · ts-fsrs 6 với FSRS-7, không fuzz (chốt)
Dùng `DefaultScheduler` (FSRS-7), `desiredRetention 0.9`, `enableFuzz: false` để kết quả tất định (phát lại sự kiện khi import phải khớp). Card lưu dạng JSON (ngày ISO), chuyển ngược về `Date` trước khi review.

## D-011 · 2026-11-10 · Thẻ ôn và bài học
- Mỗi từ có 4 thẻ (nghĩa, cách đọc, nghe, dùng trong câu nếu có câu). Mỗi chữ có thẻ nhận diện, cộng thẻ viết nếu ưu tiên viết tay khác "low".
- Thẻ được tạo khi **hoàn thành bài**, hạn đầu là 0h ngày hôm sau (theo múi giờ người học).
- Bài tập trong bài học là giai đoạn học: chỉ ghi bằng chứng + mastery `introduced`, không cập nhật FSRS.
- Chống lộ đáp án dùng khoảng cách thích ứng: thử từ 5 giảm dần, chọn khoảng lớn nhất xếp được hết thẻ; chỉ dời khi không tránh được.

## D-012 · 2026-11-10 · Kết quả ai:eval và giới hạn gợi ý AI (chốt tạm)
`qwen3.5:9b` Q4_K_M, `num_ctx 6144`, đo trên RTX 4060 Laptop:
- 100% GPU; khoảng 7 giây nạp model; lần đo cuối (15 ca) trung vị 7,8 giây, chậm nhất 13,5 giây mỗi lượt.
- Gia sư giải thích (sau khi đưa kiến thức ngữ pháp của ứng dụng vào ngữ cảnh) và sửa câu viết đạt các ca kiểm tra.

Gợi ý bài tập: ở bài nghe/thanh/âm/chữ, model nêu thẳng đáp án ở phần lớn ca, kể cả khi bị cấm và không được biết đáp án. Lần đo cuối: kể cả với bài điền từ, 4/5 gợi ý vẫn lộ đáp án (đều bị chặn). Vì vậy:
0. **Gợi ý AI mặc định TẮT** (`AI_HINTS=off`); gợi ý có sẵn của bài là nguồn chính. Chỉ bật lại khi một model khác qua được `ai:eval`.
1. Khi bật, gợi ý AI chỉ mở cho `cloze, translate_choose, sentence_order, reading_comprehension, word_meaning`.
2. Gợi ý vẫn qua bộ lọc lộ đáp án (chứa đáp án hoặc nêu thanh của đáp án thì bị ẩn).
3. Gợi ý có sẵn của bài là nguồn chính.

Model từng gọi thanh 3 là "thanh huyền", thanh 2 là "thanh hỏi", nên system prompt giờ chứa mô tả thanh điệu chuẩn của ứng dụng.
Gia sư không tự sửa khi dùng từ chưa học (lượt sửa làm câu trả lời lạc đề); chỉ gắn nhãn "Chưa kiểm chứng". Hội thoại được tự sửa một lần.
Chi tiết: `evals/results/`.

## D-013 · 2026-11-10 · Giao diện
"Giấy luyện chữ": nền xanh ngọc nhạt, mực xanh đen, màu hành động ngọc bích; ô 米字格 là điểm nhấn duy nhất. Font Be Vietnam Pro (tự host qua @fontsource, đầy đủ dấu tiếng Việt); chữ Hán lớn dùng kiểu Khải (KaiTi…), chữ Hán trong giao diện dùng YaHei/PingFang/Noto Sans SC.

# Lộ trình triển khai

Ưu tiên **một luồng học hoàn chỉnh** trước khi mở rộng. Chỉ đánh dấu một mốc là xong khi các tiêu chí liên quan trong TESTING_AND_ACCEPTANCE đã pass.

Trạng thái 2026-11-11: `[x]` xong và có test; `[~]` làm một phần; `[ ]` chưa làm.

## Giai đoạn 1: Luồng học lõi (không phụ thuộc AI)

- [x] M1.1 Khởi tạo: Next.js + TS strict + Tailwind + Vitest + Playwright; node:sqlite + 2 file SQLite (D-008); `.env.example`; passcode truy cập.
- [x] M1.2 Schema content + learner, migration; Zod schema cho file nội dung; `content:validate` và `content:import`.
- [x] M1.3 `content/sources.json` có các nguồn ứng viên; Make Me a Hanzi, Unihan 18.0 và hanzi-writer-data đã nhập, ghi giấy phép và sha256 (`partially_verified`).
- [x] M1.4 Domain: rating mapping, wrapper FSRS, mastery, ghi Attempt idempotent (A3–A6, A13).
- [x] M1.5 Onboarding → UserProfile + StudyPlan v1 (A1, A9).
- [x] M1.6 Nội dung ngày 1–14 (`draft`): 44 chữ, 50 từ, 35 câu, 13 điểm ngữ pháp, 373 bài tập; validator 0 lỗi.
- [x] M1.7 Màn hình Bài học (chu trình 8 bước) + canvas viết (trace/guided/memory).
- [x] M1.8 Màn hình Ôn tập + chống lộ đáp án + backlog.
- [x] M1.9 Hôm nay (composer, cursor, tạm dừng/tiếp tục) (A2).
- [x] M1.10 Sổ tay Hán tự.
- [x] M1.11 Dashboard từ sự kiện + sổ lỗi (A10, A12).
- [x] M1.12 Export/import + backup tự động (A11).
- [x] M1.13 Kiểm tra tuần 1 (ngày 7) và đánh giá cuối (ngày 14) bằng câu chưa gặp. **Rà soát nội dung bởi người: chưa làm.**
- [x] M1.14 Âm thanh tầng 0 (Web Speech); thu âm/nghe lại/xóa; từ chối micro (A8); không có giọng zh-CN thì bỏ qua bài nghe. (Cache audio: không cần với Web Speech.)

## Giai đoạn 2: AI local và kỹ năng

- [x] M2.1 Cài Ollama + `qwen3.5:9b`; `ai:check`; bộ `ai:eval` và chốt model (ghi vào DECISIONS).
- [x] M2.2 LlmAdapter + context builder + schema + hậu kiểm + ngân sách + cache (A7, A14).
- [x] M2.3 Gia sư: giải thích, gợi ý từng bậc, bài luyện theo lỗi, hỏi biến thể.
- [ ] M2.4 (chưa làm) Sidecar speech: STT (SenseVoice/faster-whisper), TTS (chọn sau khi nghe thử), TTS theo lô cho nội dung.
- [~] M2.5 Hội thoại theo tình huống bằng gõ phím (4 tình huống, mở theo bài). Chưa có STT nên chưa nói trực tiếp; phát âm = giới hạn + nghe đối chiếu.
- [x] M2.6 Đọc: bài đọc kiểm soát độ khó, bấm từ, ẩn Pinyin dần, câu hỏi hiểu ý, tỷ lệ cần trợ giúp.
- [x] M2.7 Viết: sắp xếp câu → điền từ → tự viết câu → đoạn; phản hồi AI; làm lại bài ngắn.
- [ ] M2.8 (chưa làm) Đường cao độ so sánh (tham khảo).

## Giai đoạn 3: Đề cương và đánh giá

- [ ] M3.1 Xác minh nguồn chinesetest.cn; chọn CurriculumVersion; import danh mục; báo cáo độ phủ.
- [ ] M3.2 Ánh xạ giai đoạn 24 tháng vào phạm vi đề cương đã xác minh; exit criteria.
- [ ] M3.3 Mở rộng nội dung theo đề cương (tháng 3–6…).
- [~] M3.4 Đã có: phase gate nhập môn (quy tắc sản phẩm), dự báo tuần + 3 lựa chọn khi chậm, kiểm tra tuần (ngày 7, 14). Chưa có: đánh giá tháng (Assessment chưa được dùng).
- [ ] M3.5 Đề mô phỏng, **chỉ khi** cấu trúc đề của version đã được xác minh.
- [ ] M3.6 Tối ưu tham số FSRS khi đủ lịch sử.

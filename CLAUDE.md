# CLAUDE.md — Ứng dụng tự học tiếng Trung (0 → HSK 5, 24 tháng)

Yêu cầu sản phẩm gốc: [PLAN.md](PLAN.md). Mọi quyết định phải truy ngược được về PLAN.md; nếu tài liệu trong `docs/` mâu thuẫn với PLAN.md thì PLAN.md thắng và phải sửa tài liệu.

## Bối cảnh

- Một người học, tiếng mẹ đẻ là tiếng Việt, bắt đầu từ con số 0. Học tiếng Trung phổ thông, chữ giản thể.
- Ứng dụng web responsive, ưu tiên điện thoại. Chạy trên laptop của người học (Windows 11, RTX 4060 Laptop 8GB VRAM, RAM 24GB). Điện thoại truy cập qua mạng LAN/HTTPS.
- **Toàn bộ AI chạy local**: LLM qua Ollama, TTS/STT qua sidecar local. Không có API key cloud nào là bắt buộc. Xem [docs/AI_LOCAL_STACK.md](docs/AI_LOCAL_STACK.md).
- Giao diện, giải thích và phản hồi bằng tiếng Việt.

## Bản đồ tài liệu (đọc trước khi làm phần liên quan)

| Khi làm việc với… | Đọc |
|---|---|
| Kiến trúc, thư mục, stack, lệnh | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Bảng dữ liệu, sự kiện, idempotency | [docs/DATA_MODEL.md](docs/DATA_MODEL.md) |
| FSRS, năng lực, buổi học, chỉ số | [docs/LEARNING_ENGINE.md](docs/LEARNING_ENGINE.md) |
| Nguồn HSK, phiên bản, import | [docs/CURRICULUM_AND_SOURCES.md](docs/CURRICULUM_AND_SOURCES.md) |
| Viết bài học, Hán tự, bài tập | [docs/CONTENT_STYLE_GUIDE.md](docs/CONTENT_STYLE_GUIDE.md) |
| LLM / TTS / STT local | [docs/AI_LOCAL_STACK.md](docs/AI_LOCAL_STACK.md) |
| Giao diện, màn hình, câu chữ | [docs/UX_GUIDELINES.md](docs/UX_GUIDELINES.md) |
| Kiểm thử, nghiệm thu | [docs/TESTING_AND_ACCEPTANCE.md](docs/TESTING_AND_ACCEPTANCE.md) |
| Giai đoạn, việc tiếp theo | [docs/ROADMAP.md](docs/ROADMAP.md) |
| Lý do các lựa chọn kỹ thuật | [docs/DECISIONS.md](docs/DECISIONS.md) |

## Skills của dự án (`.claude/skills/`)

| Skill | Dùng khi |
|---|---|
| `review-scheduling` | Động vào FSRS, ReviewCard/ReviewEvent, chấm điểm, mastery |
| `attempt-recording` | Ghi bài làm, nộp bài, retry, import/export tiến trình |
| `hanzi-content-authoring` | Viết/sửa nội dung Hán tự, từ, ngữ pháp, bài học, bài tập |
| `curriculum-sources` | Nhập danh mục HSK, nguồn dữ liệu, kiểm tra phiên bản |
| `local-ai-tutor` | Gọi LLM local, prompt, schema, ngân sách, fallback |
| `speech-audio` | TTS, STT, microphone, ghi âm, phát âm |
| `learning-metrics` | Dashboard, chỉ số tiến trình, dự báo kế hoạch |
| `acceptance-check` | Trước khi tuyên bố một tính năng/giai đoạn đã xong |

Skills quy trình chung (superpowers): dùng `test-driven-development` cho logic lịch ôn, lưu dữ liệu, idempotency, tính chỉ số; `verification-before-completion` trước khi báo xong.

## Luật không được vi phạm

1. **Tiến trình chỉ đến từ sự kiện bài làm** (Attempt/ReviewEvent). Không suy ra từ số lần mở app, không từ AI, không từ số liệu minh họa.
2. **Mỗi lượt nộp được ghi đúng một lần.** Mọi API ghi đều nhận `clientSubmissionId` (UUID do client sinh) và có unique constraint. Retry/tải lại không được cập nhật lịch ôn hai lần.
3. **Năng lực tách riêng:** nhận diện mặt chữ, nhớ nghĩa, nhớ cách đọc, nhận ra khi nghe, viết từ trí nhớ, dùng trong ngữ cảnh. Đúng ở năng lực này không được cộng cho năng lực khác.
4. **Đồ nét ≠ viết từ trí nhớ.** Xem gợi ý/đáp án ≠ tự nhớ hoàn toàn (tối đa là `Hard`/`Again`, xem `review-scheduling`).
5. **Không bịa:** không bịa nguồn gốc chữ, nguồn dữ liệu, số liệu HSK, cấu trúc đề thi, điểm phát âm. Mẹo nhớ do AI tạo phải gắn nhãn "Mẹo nhớ", không phải từ nguyên.
6. **Không trộn phiên bản HSK.** Mọi mục giáo trình gắn `curriculumVersionId`. Mọi nguồn có URL, phiên bản, ngày kiểm tra, trạng thái xác minh.
7. **AI là tùy chọn.** Không có Ollama/TTS/STT thì học và ôn cơ bản vẫn chạy. Lỗi AI không bao giờ làm mất tiến trình. Không giả vờ AI đang chạy; chế độ demo phải ghi rõ "Demo".
8. **Mọi output AI qua validate schema (Zod)** trước khi hiển thị hoặc ghi. AI không được tự sửa điểm hay mastery.
9. **Không chấm thanh điệu/phát âm bằng kết quả speech-to-text.** Không có dịch vụ chấm chuyên dụng → nói rõ giới hạn, cho nghe đối chiếu.
10. **Nội dung tách khỏi dữ liệu người học** (hai database file riêng). Xem DATA_MODEL.
11. **Thời gian theo múi giờ người học** (`UserProfile.timezone`), ngày học tính theo ranh giới ngày local, không theo UTC.
12. **Không hiển thị phần trăm thành thạo tùy ý.** Mọi chỉ số có định nghĩa trong `docs/LEARNING_ENGINE.md`.
13. Không sao chép giáo trình thương mại. Không gắn nhãn "giáo trình HSK đầy đủ" cho nội dung chưa đủ hoặc AI tự sinh.

## Lệnh nhanh

`npm run setup` · `npm run dev` · `npm test` · `npm run test:e2e` · `npm run typecheck` · `npm run content:validate` · `npm run ai:check` · `npm run ai:eval`. Trên Windows, chạy Vitest/Next qua script npm (đã chuẩn hóa ký tự ổ đĩa, xem D-009).

## Cách làm việc

- Ưu tiên một luồng học hoàn chỉnh (onboarding → học → làm bài → ôn → tiến trình) trước khi mở rộng.
- Logic miền (lịch ôn, ghi bài làm, chỉ số, lập kế hoạch) nằm trong `src/domain/`, thuần TypeScript, không phụ thuộc framework, có unit test.
- Tự quyết các chi tiết có thể thay đổi sau; ghi quyết định đáng kể vào `docs/DECISIONS.md`. Chỉ hỏi người dùng khi thiếu thông tin thật sự chặn việc.
- Khi báo xong: nêu lệnh đã chạy, kết quả test thật, phần còn phụ thuộc dữ liệu/dịch vụ ngoài.
- Trả lời người dùng bằng tiếng Việt.

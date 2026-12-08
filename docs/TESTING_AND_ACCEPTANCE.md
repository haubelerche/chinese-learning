# Kiểm thử và nghiệm thu

## 1. Chiến lược

| Tầng | Công cụ | Phủ |
|---|---|---|
| Unit (domain) | Vitest | rating mapping, FSRS wrapper, mastery, chống lộ đáp án, backlog, composer, kế hoạch/dự báo, chỉ số, timezone |
| Integration | Vitest + SQLite file tạm | service nộp bài (transaction, idempotency), export/import, rebuild từ sự kiện, content validate/import |
| E2E | Playwright (viewport iPhone/Pixel + desktop) | luồng onboarding → học → làm bài → ôn → tiến trình; reload giữa chừng; từ chối micro; không có AI |
| AI eval | `npm run ai:eval` | xem AI_LOCAL_STACK §6 (không chạy trong `npm test` vì cần Ollama) |

Quy tắc:
- Domain test inject `now` và `timezone`. Không dùng đồng hồ thật. Có test cho ranh giới ngày ở `Asia/Ho_Chi_Minh` (23:59 / 00:01) và một múi giờ khác.
- Test không phụ thuộc Ollama hoặc mạng. AI dùng adapter Null/Fake.
- Không assert hằng số HSK "nhớ được". Chỉ so với dữ liệu fixture đã commit.
- Test phải có ý nghĩa: mỗi test kiểm một hành vi trong bảng dưới, hoặc một luật trong LEARNING_ENGINE.

## 2. Ma trận tiêu chí nghiệm thu (PLAN §13)

| # | Tiêu chí | Kiểm bằng |
|---|---|---|
| A1 | Người mới bắt đầu bài đầu tiên mà không cần biết Pinyin | E2E: onboarding "Hoàn toàn mới" → Ngày 1 bắt đầu bằng hướng dẫn nghe thanh, không có bài test |
| A2 | Hoàn thành bài, đóng app, mở lại vẫn giữ tiến trình | E2E: hoàn thành bài → đóng context → mở lại → trạng thái đúng. Reload giữa bài → tiếp tục đúng cursor |
| A3 | Trả lời sai làm thay đổi lịch ôn theo thuật toán | Unit: Again → `due` sớm hơn so với Good từ cùng trạng thái; `lapses` tăng; khớp kết quả `ts-fsrs` |
| A4 | Xem gợi ý không được tính như tự nhớ hoàn toàn | Unit: hint → tối đa Hard; reveal → Again |
| A5 | Nhận diện đúng không tự tăng mức viết tay | Unit + integration: Attempt `recognition` đúng → thẻ/mastery `writing` không đổi |
| A6 | Viết đồ nét không tính là viết từ trí nhớ | Unit: `isTracing` → không có ReviewEvent cho `writing`; mastery `writing` tối đa `introduced` |
| A7 | Không có API key / AI thì học và ôn vẫn dùng được | E2E chạy với `LLM_PROVIDER=none`, `SPEECH_SIDECAR_URL` rỗng: toàn bộ luồng chính pass; UI hiển thị trạng thái AI tắt |
| A8 | Từ chối microphone không làm hỏng app | E2E: deny permission → block nói chuyển sang dạng thay thế, không lỗi console |
| A9 | Đổi thời gian học thì cập nhật kế hoạch nhưng không xóa lịch sử | Integration: đổi availability → StudyPlan version mới; Attempt/ReviewEvent/Session cũ giữ nguyên số lượng |
| A10 | Dashboard tính từ sự kiện học | Unit: chỉ số tính từ fixture sự kiện. Integration: DB rỗng → dashboard hiển thị "chưa có dữ liệu", không có số giả |
| A11 | Xuất rồi nhập lại khôi phục lịch sử và lịch ôn | Integration: seed → export → wipe → import → so sánh từng bảng; phát lại ReviewEvent khớp ReviewCard |
| A12 | Thiếu dữ liệu giáo trình được hiển thị minh bạch | E2E/integration: không có CurriculumVersion verified → Lộ trình/Dashboard hiển thị thông báo phạm vi |
| A13 | Nộp trùng không cộng hai lần | Integration: gửi cùng `clientSubmissionId` 2 lần, tuần tự và song song → 1 Attempt, 1 ReviewEvent, card cập nhật 1 lần, response thứ hai có `duplicate: true` |
| A14 | Lỗi AI không làm mất tiến trình | Integration: adapter ném lỗi/timeout sau khi nộp → Attempt vẫn commit |

## 2b. Vị trí test hiện có

- `src/domain/**/*.test.ts`: rating, FSRS, mastery, hàng đợi, tồn đọng, composer, kế hoạch, chỉ số, múi giờ, chấm bài, sổ lỗi.
- `tests/integration/flow.test.ts`: A1, A2, A3–A6, A9–A13 trên SQLite thật.
- `tests/integration/ai.test.ts`: A7, A14, validate output, ngân sách, chặn gợi ý lộ đáp án (adapter giả).
- `tests/e2e/flow.spec.ts`: A1, A2, A7, A8, không tràn ngang trên Pixel 7.

## 3. Trước khi báo "xong"

1. `npm run typecheck && npm run lint && npm test`. Dán kết quả thật vào báo cáo.
2. `npm run test:e2e`, nếu phần việc chạm UI hoặc luồng.
3. `npm run content:validate`, nếu chạm `content/`.
4. Liệt kê tiêu chí A# đã pass, chưa pass, chưa kiểm được và vì sao.

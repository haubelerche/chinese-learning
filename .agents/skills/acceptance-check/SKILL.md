---
name: acceptance-check
description: Use when about to report a feature, milestone, or phase of this Chinese learning app as done, before checking off items in docs/ROADMAP.md, or when the user asks what works and what is still missing
---

# Kiểm tra nghiệm thu

**REQUIRED BACKGROUND:** superpowers:verification-before-completion. Bằng chứng phải có trước lời khẳng định.

## Quy trình
1. Xác định các tiêu chí A# trong `docs/TESTING_AND_ACCEPTANCE.md` §2 mà phần việc chạm tới.
2. Chạy và đọc output thật:
   - `npm run typecheck && npm run lint && npm test`
   - `npm run test:e2e` nếu chạm UI hoặc luồng
   - `npm run content:validate` nếu chạm `content/`
   - `npm run ai:check` nếu chạm AI (ghi rõ nếu Ollama chưa cài)
3. Với phần UI: chạy app, đi qua luồng ở viewport điện thoại (skill `run` hoặc Playwright).
4. Kiểm nhanh các luật trong AGENTS.md có liên quan, đặc biệt:
   - không có số liệu minh họa;
   - nhãn trung thực: Demo / Tổng hợp / Mẹo nhớ / Chưa xác minh / Bản nháp;
   - không AI thì vẫn học được.
5. Cập nhật checkbox trong `docs/ROADMAP.md`, chỉ cho mục đã pass.

## Mẫu báo cáo (bằng tiếng Việt)
```
Đã làm: <tóm tắt>
Lệnh đã chạy: <lệnh> → <kết quả thật: số test pass/fail>
Tiêu chí: A2 ✅ · A11 ✅ · A7 ⚠️ chưa kiểm vì <lý do>
Còn phụ thuộc: <dữ liệu đề cương chưa xác minh / Ollama chưa cài / TTS chưa chọn …>
Chạy thử: <lệnh>
```

## Red flags
- "Chắc là chạy được" mà chưa chạy test.
- Đánh dấu tiêu chí pass dựa trên việc đọc code.
- Bỏ qua test fail với lý do "không liên quan" mà không chứng minh.

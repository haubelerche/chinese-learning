# Học chữ Hán: tự học tiếng Trung từ 0, chạy trên máy của bạn

Ứng dụng web (ưu tiên điện thoại) để tự học tiếng Trung phổ thông, chữ giản thể. Có lịch ôn FSRS theo từng năng lực, luyện viết chữ, và gia sư AI chạy **local** bằng Qwen3.5-9B qua Ollama.

> Phạm vi hiện tại: **nội dung nhập môn 14 ngày** (bản nháp do ứng dụng biên soạn). Đây chưa phải giáo trình HSK. Lộ trình 24 tháng mới là khung; các giai đoạn sau cần đề cương HSK đã xác minh (xem `docs/ROADMAP.md`).

Nghiên cứu nguồn ngày 12/11/2026: [53 hồ sơ nguồn, thiết kế nội dung và gia sư](docs/CHINESE_LEARNING_RESEARCH_2026-11.md). Có khung ngày 15–90 và bài mẫu trong `content/research/`; đây là bản nháp biên soạn, chưa được nhập vào ứng dụng.

## Chạy lần đầu (Windows, PowerShell)

```powershell
npm install
npm run setup        # kiểm tra nội dung → build data/content.db → tạo data/learner.db
npm run build
npm start            # http://localhost:3000
```

Khi phát triển: `npm run dev`.

### Sổ tay 1.000 mục từ

Trang **Sổ tay Hán tự** (`/hanzi`) có 1.000 mục từ thuộc 23 chủ đề, Pinyin, nghĩa Việt và 868 chữ thành phần có dữ liệu nét. Tìm bằng chữ giản thể/phồn thể, Pinyin có hoặc không dấu (kể cả `ka1 fei1`), nghĩa Việt không dấu; lọc theo chủ đề hoặc tiến trình. Mở một từ để nghe và chọn từng chữ để xem thứ tự nét, đồ nét hoặc luyện viết từ trí nhớ.

Đây là kho tra cứu độc lập: 14 bài nhập môn vẫn gồm 50 từ, 44 chữ; tra cứu không tự tạo thẻ FSRS hoặc đánh dấu đã học. Nghĩa Việt của kho mở rộng đang là bản nháp, chưa phải danh sách HSK chính thức. [Nguồn, giấy phép và cách tái tạo dữ liệu](content/notebook/ATTRIBUTION.md).

Nếu đã cài ứng dụng: dừng server cũ, chạy `npm run content:import`, `npm run build`, rồi `npm start`. Các lệnh này giữ dữ liệu người học. Không cần tải lại từ điển để dùng kho từ đã biên soạn.

### Gia sư AI (tùy chọn)

```powershell
ollama pull qwen3.5:9b
npm run ai:check     # kiểm tra Ollama, model, % GPU, độ trễ
```

- Không có Ollama thì phần học, ôn và tiến trình vẫn chạy bình thường; gia sư báo "chưa chạy".
- Cấu hình nằm trong `.env.local` (mẫu ở `.env.example`). Mặc định `LLM_NUM_CTX=6144`: đo trên RTX 4060 8GB cho 100% GPU; giá trị 8192 chỉ được 88%.
- `AI_MODE=demo` cho phản hồi mẫu cố định, có nhãn DEMO. `AI_MODE=none` tắt hẳn AI.

### Giọng đọc mẫu

Ứng dụng dùng giọng tổng hợp có sẵn của trình duyệt/hệ điều hành (zh-CN), luôn ghi rõ là giọng tổng hợp.
- Windows: Cài đặt › Thời gian và ngôn ngữ › Giọng nói › thêm tiếng Trung (giản thể). Microsoft Edge có sẵn giọng online.
- Android: cài dữ liệu giọng tiếng Trung cho Google TTS.

Thiết bị không có giọng zh-CN thì bài nghe được bỏ qua và không tính điểm.

### Dùng trên điện thoại

- `npm start` đã mở cổng trên mạng LAN (`0.0.0.0:3000`). Nên đặt `APP_PASSCODE` trong `.env.local`.
- Micro trên điện thoại **chỉ hoạt động qua HTTPS**. Qua `http://192.168.x.x` thì vẫn học được, nhưng không thu âm được.
  - Cách gọn nhất: Tailscale trên cả hai máy, rồi `tailscale serve 3000`.
  - Hoặc dùng Caddy + mkcert.

## Kiểm thử

```powershell
npm run typecheck
npm test             # Vitest: domain + tích hợp với SQLite thật
npm run test:e2e     # Playwright, viewport Pixel 7, AI tắt
npm run ai:eval      # chất lượng gia sư với model local (cần Ollama)
npm run smoke        # gọi API trên server đang chạy (ghi dữ liệu thử vào DB đang dùng)
```

## Cấu trúc

| Phần | Vị trí |
|---|---|
| Nội dung (nguồn sự thật) | `content/starter/*.json`, `content/sources.json`, `content/derived/hanzi-facts.json` |
| Logic học thuần (FSRS, chấm, buổi học, chỉ số) | `src/domain/` |
| Service + DB (node:sqlite) | `src/server/` |
| AI local (Ollama adapter, gia sư, hậu kiểm) | `src/server/ai/` |
| Giao diện | `src/app/`, `src/components/` |
| Dữ liệu chạy (không commit) | `data/` (content.db, learner.db, backups/, recordings/) |

Tài liệu cho người phát triển và cho Claude: `CLAUDE.md`, `docs/`.

# Kiến trúc

## 1. Tổng quan

```
 Điện thoại / trình duyệt laptop (PWA, mobile-first)
        │  HTTPS (LAN hoặc Tailscale)
        ▼
 Next.js app (Node 24, chạy trên laptop)
  ├─ UI (React, App Router)
  ├─ Route handlers /api/*   ← chỉ server mới gọi DB và AI
  ├─ src/domain/*            ← logic thuần: lịch ôn, ghi bài, kế hoạch, chỉ số
  ├─ src/server/db           ← SQLite: content.db (nội dung) + learner.db (người học)
  └─ src/server/ai/*         ← adapter: LLM, TTS, STT, chấm phát âm
        │                          │
        ▼                          ▼
   Ollama (localhost:11434)    Speech sidecar (Python, tùy chọn, localhost:8765)
   Qwen3.5-9B Q4               TTS + STT tiếng Trung
```

Ứng dụng một người dùng, local-first. Không cần cloud. Mọi dịch vụ AI là tùy chọn và có thể tắt.

## 2. Stack và lý do ngắn

| Phần | Chọn | Lý do |
|---|---|---|
| Runtime | Node 24 (đã có trên máy) | Có sẵn, LTS |
| Web framework | Next.js (App Router) + TypeScript strict | Phổ biến; UI và API cùng một repo; route handler giữ mọi thứ nhạy cảm ở server |
| Giao diện | Tailwind CSS | Responsive nhanh, không cần design system nặng |
| Database | SQLite qua `node:sqlite` (có sẵn trong Node 24), SQL viết tay + migration trong `src/server/db/migrations.ts` | Không cần module native; một file, bền; transaction đồng bộ (`BEGIN IMMEDIATE`) dễ đảm bảo idempotency; export/backup bằng `VACUUM INTO` |
| Lịch ôn | `ts-fsrs` (FSRS chính thức của open-spaced-repetition) | Thuật toán có sẵn, đã kiểm thử; PLAN yêu cầu ưu tiên FSRS |
| Thứ tự nét | `hanzi-writer` + `hanzi-writer-data` (dữ liệu từ Make Me a Hanzi) | Hoạt ảnh nét, chế độ quiz đồ nét; kiểm tra giấy phép dữ liệu trước khi phát hành (xem CURRICULUM_AND_SOURCES) |
| Validate | Zod | Validate input API, file nội dung, output AI |
| Test | Vitest 4 (unit/integration), Playwright (E2E, viewport điện thoại) | Vitest chạy qua `scripts/run-vitest.mjs` để chuẩn hóa ký tự ổ đĩa (xem D-009) |
| LLM | Ollama + Qwen3.5-9B (Q4_K_M) | Xem AI_LOCAL_STACK.md |
| TTS/STT | Sidecar Python (FastAPI), tùy chọn; fallback Web Speech API của trình duyệt | Xem AI_LOCAL_STACK.md |

Ghi phiên bản cụ thể vào `package.json` khi khởi tạo; không viết số phiên bản cứng vào tài liệu.

## 3. Cấu trúc thư mục

```
CLAUDE.md, PLAN.md
docs/                      tài liệu chuẩn (file này)
.claude/skills/            skills của dự án
content/                   NGUỒN SỰ THẬT của nội dung (JSON, có version, review được qua git)
  sources.json             danh mục ContentSource
  curricula/<version-id>/  danh mục chữ/từ/ngữ pháp theo từng phiên bản đề cương
  starter/                 14 ngày nhập môn: lessons, exercises, characters, words, grammar
  schemas/                 JSON Schema / Zod sinh ra để validate file nội dung
scripts/
  content-validate.ts      kiểm tra toàn vẹn nội dung
  content-import.ts        build content.db từ content/
src/
  app/                     route UI; app/api/[...path]/route.ts là bộ định tuyến API duy nhất
  components/              UI dùng chung (HanziCard, WritingCanvas, AudioButton…)
  domain/                  logic thuần, KHÔNG import Next/DB/fetch
    scheduling/            bọc ts-fsrs, map kết quả → rating
    attempts/              chấm bài, sinh SkillEvidence
    planning/              kế hoạch 24 tháng, kế hoạch tuần, buổi học hôm nay
    metrics/               chỉ số dashboard
    session/               bộ soạn buổi học, chống lộ đáp án
  content/                 schema Zod + build nội dung (sinh bài tập theo item, các bước bài học)
  client/                  gọi API, hàng đợi nộp bài bền vững, TTS trình duyệt
  proxy.ts                 mã truy cập (APP_PASSCODE)
  server/
    db/                    node:sqlite, migrations (learner), content-store (content.db)
    repositories/
    services/              điều phối domain + db + transaction
    ai/
      llm/                 LlmAdapter, OllamaAdapter, NullAdapter
      tts/ stt/ pronunciation/
      budget.ts            giới hạn số lần gọi / token / thời gian
      schemas/             Zod schema cho từng loại output AI
  lib/                     time (timezone), ids, errors
services/speech/           sidecar Python tùy chọn (TTS + STT)
tests/e2e/                 Playwright
data/                      (gitignored) content.db, learner.db, audio-cache/, recordings/, backups/
```

## 4. Quy tắc phân lớp

- `src/domain/**` là hàm thuần: nhận dữ liệu + `now` (inject), trả kết quả. Không đọc đồng hồ hệ thống trực tiếp, không I/O. Đây là nơi test dày nhất.
- `src/server/services/**` mở transaction, gọi repository, gọi domain, ghi sự kiện. Mỗi use case ghi (nộp bài, ôn thẻ, hoàn thành buổi) là **một transaction**.
- Client component không bao giờ import `src/server/**`. API key/URL dịch vụ chỉ đọc ở server từ `process.env`.
- Nội dung (`content.db`) là read-only khi chạy; chỉ script import ghi vào. Dữ liệu người học (`learner.db`) tham chiếu nội dung bằng ID ổn định (`stableId` dạng chuỗi), không bằng rowid.

## 5. Truy cập từ điện thoại

- `getUserMedia` (microphone) chỉ chạy trong secure context. `http://192.168.x.x` **không** dùng được micro trên điện thoại.
- Phương án theo thứ tự ưu tiên:
  1. Tailscale (`tailscale serve`) → HTTPS hợp lệ, không cần mở cổng.
  2. Reverse proxy HTTPS (Caddy) với chứng chỉ local (mkcert) đã cài CA vào điện thoại.
  3. Chỉ dùng trên laptop qua `http://localhost` (localhost được coi là secure).
- Vì app lộ ra LAN, có **mã truy cập** (passcode trong `.env`, cookie httpOnly) cho mọi route trừ trang đăng nhập.

## 6. Lệnh chuẩn (khai báo trong package.json khi khởi tạo)

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy dev server (qua `scripts/serve.mjs`) |
| `npm run build && npm start` | Chạy bản production local, cổng 3000, mở LAN |
| `npm run setup` | validate + build content.db + migrate learner.db |
| `npm run content:extract` | Trích dữ kiện Hán tự từ `content/raw` (Make Me a Hanzi, Unihan) |
| `npm run smoke` | Gọi thử luồng API trên server đang chạy |
| `npm test` | Vitest unit + integration |
| `npm run test:e2e` | Playwright (viewport điện thoại + desktop) |
| `npm run typecheck` / `npm run lint` | `lint` hiện là typecheck (chưa cài ESLint) |
| `npm run db:migrate` | Áp migration cho learner.db |
| `npm run content:validate` | Kiểm tra nội dung trong `content/` |
| `npm run content:import` | Build lại content.db |
| `npm run ai:check` | Kiểm tra Ollama/model/sidecar sẵn sàng, in trạng thái |

## 7. Cấu hình (`.env.local`, không commit; mẫu ở `.env.example`)

Xem `.env.example`. Mọi biến AI có giá trị mặc định an toàn; thiếu biến → adapter ở trạng thái `unavailable`, không crash.

## 8. Xử lý lỗi và độ bền

- Ghi tiến trình trước, gọi AI sau. Phản hồi AI là phần phụ, lưu riêng, có thể thiếu.
- Gọi dịch vụ ngoài: timeout, retry có backoff (chỉ với lỗi tạm thời), circuit breaker đơn giản (đánh dấu unavailable vài phút sau N lỗi liên tiếp).
- Client lưu trạng thái buổi học đang làm (server là nguồn sự thật; client chỉ giữ `clientSubmissionId` chưa xác nhận để gửi lại).
- Backup tự động `learner.db` hằng ngày vào `data/backups/` (giữ N bản).

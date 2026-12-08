---
name: attempt-recording
description: Use when writing API routes or services that save learner answers, review results, session progress or resume state, when handling retries, double submits, page reloads, offline resend, or when implementing progress export/import, backup or restore in this project
---

# Ghi bài làm idempotent và bền

## Tổng quan
Attempt là sự kiện bất biến, và là nguồn sự thật duy nhất của tiến trình. Mỗi lượt nộp chỉ được ghi **một lần**, dù client gửi lại bao nhiêu lần. Đặc tả: `docs/DATA_MODEL.md` §C, §D.

**REQUIRED SUB-SKILL:** superpowers:test-driven-development. Test integration với SQLite file tạm.

## Mẫu bắt buộc
```ts
// src/server/services/submitAttempt.ts
export function submitAttempt(db: Db, input: SubmitInput, now: Date) {
  const parsed = SubmitInputSchema.parse(input);           // Zod, có clientSubmissionId (uuid)
  return db.transaction(() => {
    const existing = attempts.findByClientId(db, parsed.clientSubmissionId);
    if (existing) return { ...loadResult(db, existing.id), duplicate: true };

    const attempt = attempts.insert(db, toAttempt(parsed, now));       // UNIQUE(clientSubmissionId)
    if (attempt.reviewCardId) {
      const card = cards.get(db, attempt.reviewCardId);
      const { after, rating } = scheduleReview(card, attempt, now);    // domain thuần
      reviewEvents.insert(db, { attemptId: attempt.id, before: card.fsrs, after, rating });
      cards.update(db, card.id, after);
    }
    mastery.recompute(db, attempt.itemStableIds, attempt.targetSkill, now);
    mistakes.applyFromAttempt(db, attempt);
    sessions.advanceCursor(db, attempt.sessionId, attempt);
    return { ...loadResult(db, attempt.id), duplicate: false };
  })();
}
// Gọi AI (feedback) SAU khi hàm này trả về, ngoài transaction.
```
Nếu `insert` gặp lỗi UNIQUE do race: đọc lại theo `clientSubmissionId` và trả `duplicate: true`.

## Phía client
- Sinh `clientSubmissionId` (crypto.randomUUID) **một lần** cho mỗi lượt trả lời, trước khi gửi.
- Lưu lượt chưa xác nhận vào IndexedDB/localStorage. Khi reload thì gửi lại **cùng id**.
- Không bao giờ sinh id mới khi retry.

## Export / Import
- Export đủ các bảng learner, kèm `schemaVersion` (DATA_MODEL §D).
- Import: tự backup trước → validate Zod → migrate → thay thế trong một transaction → kiểm replay ReviewEvent khớp ReviewCard. Lệch thì rollback.
- Test round-trip: seed → export → wipe → import → so sánh từng bảng.

## Test tối thiểu
- Cùng id gửi 2 lần tuần tự → 1 Attempt, 1 ReviewEvent, `duplicate: true` ở lần 2.
- Cùng id gửi 2 lần song song (Promise.all) → kết quả như trên.
- Adapter AI ném lỗi sau khi nộp → Attempt vẫn còn.
- Reload giữa buổi → cursor đúng vị trí sau lượt cuối đã xác nhận.
- Đổi kế hoạch → không mất Attempt/Session cũ.

## Red flags
- UPDATE hoặc DELETE trên bảng Attempt.
- Gọi LLM bên trong transaction.
- Điểm/tiến trình cộng dồn trong state client rồi mới gửi lên server.
- Endpoint ghi không nhận `clientSubmissionId`.

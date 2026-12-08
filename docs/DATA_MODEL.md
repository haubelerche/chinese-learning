# Mô hình dữ liệu

Hai database SQLite tách biệt:

- **`content.db`**: nội dung học, build từ `content/` bằng `npm run content:import`. Read-only khi chạy.
- **`learner.db`**: hồ sơ, bài làm, lịch ôn, kế hoạch. Có migration, backup, export/import.

Dữ liệu người học tham chiếu nội dung bằng **`stableId`** (chuỗi bất biến, ví dụ `char:人`, `word:你好`, `gram:shi-sentence`, `ex:d01-l1-e03`). Không đổi `stableId` khi sửa nội dung. Nếu phải bỏ một mục thì đánh dấu `deprecated`, không xóa.

Quy ước chung: ID là UUID/ULID dạng text; thời điểm lưu ISO-8601 UTC (`...Z`); "ngày học" tính bằng `UserProfile.timezone`; JSON lưu ở cột `TEXT` có Zod schema đi kèm.

---

## A. Nội dung (`content.db`)

### ContentSource
`id, title, publisher, url, version, license, checkedAt (ngày kiểm tra), verificationStatus (unverified | partially_verified | verified | rejected), notes`

Mọi dữ kiện có tính "chính thức" (danh mục HSK, cấp độ, nguồn gốc chữ, dữ liệu nét) phải trỏ tới một `ContentSource`.

### CurriculumVersion
`id (vd hsk3.0-standard-2021, hsk2.0-2012), framework, examName, versionLabel, levels[], sourceIds[], verificationStatus, importedAt, coverageNote`

### CurriculumItem (bảng nối, đây là cách tách "từ mới từng cấp" và "tích lũy")
`curriculumVersionId, itemType (char | word | grammar), itemStableId, level, isNewAtLevel (bool), sourceId, sourceRowRef`

Số "tích lũy đến cấp N" = đếm các dòng có `level ≤ N` của cùng một version. Không lưu số đếm cứng.

### Character
- `stableId, hanzi, strokeCount, strokeDataRef` (khóa vào dữ liệu hanzi-writer).
- `lookupRadical`: bộ thủ tra cứu trong từ điển, kèm `{radical, sourceId}`.
- `components[]`: các thành phần cấu tạo `{part, role: semantic | phonetic | form | unknown, sourceId?}`. Đây là khái niệm khác với bộ thủ tra cứu; UI phải hiển thị hai mục riêng.
- `readings[]`: `{pinyin, contextWordStableIds[]}`. Chữ đa âm dạy theo từ.
- `meaningsVi[]`.
- `confusables[]`: `{hanzi, differenceVi}`.
- `etymology?`: `{textVi, sourceId}`. Chỉ có khi có nguồn; không có thì để trống.
- `mnemonics[]`: `{textVi, author: editor | ai | user, reviewStatus}`. Luôn hiển thị nhãn "Mẹo nhớ".
- `contentStatus` (draft | reviewed), `sourceIds[]`.

### Word
`stableId, simplified, pinyin (dấu thanh) + pinyinNumeric, meaningsVi[], pos, characterStableIds[], exampleSentenceIds[], audioRefs[], contentStatus, sourceIds[]`

### Sentence
`stableId, zh, pinyin, vi, wordStableIds[], grammarStableIds[], audioRefs[], difficultyNote`

### GrammarPoint
`stableId, titleVi, pattern (vd "A 是 B"), explanationVi, examples (sentence ids), commonMistakesVi[], prerequisites[], contentStatus, sourceIds[]`

### Lesson
`stableId, dayIndex?, unit, titleVi, objectivesVi[], prerequisites (lesson stableIds), introducesItems[] (char/word/grammar stableIds), steps[]` (các bước của chu trình 8 bước, xem CONTENT_STYLE_GUIDE), `exitCheckExerciseIds[], estimatedMinutes, skills[], contentStatus`

### Exercise
- `stableId, lessonStableId?, type` (xem LEARNING_ENGINE §3), `targetSkill`, `itemStableIds[]`.
- `prompt` (JSON), `answer` (JSON), `distractors?`, `hints[]` (theo bậc).
- `pool`: `practice` hoặc `assessment`. Bài thuộc pool `assessment` không xuất hiện khi luyện.
- `relatedItemStableIds[]`: dùng để chống lộ đáp án.
- `contentStatus`.

### AudioAsset
`id, text, voice, provider, isHumanRecording (bool), isSynthetic (bool), filePath, license, sourceId?`

Âm thanh do TTS tạo luôn có `isSynthetic = true`, và UI ghi rõ là giọng tổng hợp.

---

## B. Người học (`learner.db`)

### UserProfile
`id, displayName, timezone (IANA, vd Asia/Ho_Chi_Minh), startDate, targetDate, goal (exam | communication | both), priorExperience (none | …), handwritingPriority (low | balanced | high), micAvailable, aiBudget {maxCallsPerDay, maxTokensPerDay}, availability {mon..sun: minutes}, selectedCurriculumVersionId, settings JSON, createdAt, updatedAt`

### StudyPlan (có phiên bản; không ghi đè)
`id, version, createdAt, reason (onboarding | user_changed_time | weekly_review_accepted | …), phases[] {name, monthRange, goalsVi, curriculumScope, exitCriteria (tham chiếu rule id)}, weeklyMinutesTarget, isActive`

Đổi thời gian học thì tạo version mới và đặt `isActive`. Version cũ, StudySession và Attempt **không bị xóa hay sửa**.

### StudySession
`id, localDate, plannedMinutes, mode (15|30|60|90|custom), blocks[] {kind, plannedMinutes, itemRefs[], reasonVi}, status (planned | in_progress | paused | completed | abandoned), cursor {blockIndex, itemIndex}, startedAt, endedAt, activeSeconds, summary JSON`

`cursor` được cập nhật sau mỗi lượt nộp đã xác nhận, để tải lại trang là tiếp tục đúng vị trí. `activeSeconds` chỉ cộng khi có tương tác (heartbeat có giới hạn idle), không tính theo thời gian mở tab.

### Attempt (sự kiện bất biến, nguồn sự thật của tiến trình)
- `id, clientSubmissionId (UNIQUE), sessionId?, exerciseStableId?, reviewCardId?`.
- `pool` (practice | assessment), `targetSkill`.
- `response` JSON, `isCorrect`, `score?`.
- `durationMs`, `hintsUsed (int)`, `answerRevealed (bool)`, `selfRating?` (again | hard | good | easy).
- `isTracing (bool)`: viết đồ nét, khác với viết từ trí nhớ.
- `clientCreatedAt`, `serverRecordedAt`.

Không UPDATE, không DELETE (trừ khi người học yêu cầu "xóa toàn bộ dữ liệu").

### ReviewCard
`id, itemStableId, skill (recognition | meaning | reading | listening | writing | usage), cardType, fsrs {due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state, last_review}, suspended, createdAt`

UNIQUE(`itemStableId`, `skill`, `cardType`).

### ReviewEvent
`id, attemptId (UNIQUE, FK Attempt), reviewCardId, rating, reviewedAt, before (snapshot fsrs), after (snapshot fsrs), schedulerVersion, fsrsParamsVersion`

Có snapshot `before` để rebuild/kiểm tra: phát lại toàn bộ ReviewEvent theo thứ tự phải ra đúng trạng thái ReviewCard hiện tại (có test).

### SkillMastery (bảng dẫn xuất, có thể tính lại từ sự kiện)
`itemStableId, skill, status (unseen | introduced | learning | reviewing | stable), evidenceCount, lastEvidenceAt, delayedCorrect, delayedTotal, ruleVersion`

Định nghĩa trạng thái: xem LEARNING_ENGINE §5. AI không có quyền ghi bảng này.

### Mistake
`id, kind (tone | initial_final | confusable_char | stroke | meaning | grammar | word_order | measure_word | other), itemStableId?, detailVi, exampleAttemptIds[], occurrences, firstSeenAt, lastSeenAt, status (open | improving | resolved), resolvedByAttemptId?`

Mistake chỉ được tạo/cập nhật từ Attempt sai (chấm theo luật), hoặc từ phân loại AI **đã validate** và gắn `attemptId`.

### Assessment
`id, kind (weekly_quiz | monthly_review | phase_gate | mock_exam), curriculumVersionId, plannedAt, startedAt, completedAt, itemExerciseIds[], unseenOnly (bool), result JSON {bySkill, total}, ruleId (với phase_gate), passed?`

### AiInteraction
`id, kind (explain | hint | feedback_writing | dialogue | mnemonic | classify_mistake), model, promptVersion, inputRefs, rawOutput, parsedOutput, validationStatus (valid | invalid | unverified), latencyMs, tokensIn, tokensOut, createdAt, attemptId?`

### AiUsage
`localDate, calls, tokensIn, tokensOut`, dùng cho giới hạn ngân sách.

### ReadingEvent
`id, localDate, passageId, itemId?, kind (lookup | pinyin_on | read_sentence), createdAt`. Dùng tính "tỷ lệ cần trợ giúp" khi đọc.

### LessonProgress
`lessonId, status, stepIndex, startedAt, completedAt, cardsCreated`. Vị trí trong bài để tải lại tiếp tục đúng chỗ.

### Recording
`id, attemptId?, filePath, durationMs, createdAt, deletedAt?`

Người học xóa bản ghi thì xóa file thật và đặt `deletedAt`.

---

## C. Idempotency (bắt buộc)

1. Client sinh `clientSubmissionId` (UUID v4) **trước** khi gửi, lưu tạm cho tới khi server xác nhận.
2. Server trong **một transaction**:
   - Tìm Attempt theo `clientSubmissionId`. Nếu đã có thì trả lại kết quả đã lưu (HTTP 200, `duplicate: true`) và không ghi gì thêm.
   - Nếu chưa có: insert Attempt, rồi (nếu có thẻ) tính FSRS, insert ReviewEvent, update ReviewCard, update SkillMastery, Mistake, cursor của session. Sau đó commit.
3. UNIQUE constraint là lớp bảo vệ cuối. Nếu gặp lỗi UNIQUE do race thì đọc lại và trả kết quả đã lưu.
4. Gọi AI (feedback) làm **sau** commit, ngoài transaction.

## D. Export / Import

- Export: `learner-export.json`:
  `{ schemaVersion, exportedAt, appVersion, contentVersionRefs, profile, studyPlans, sessions, attempts, reviewCards, reviewEvents, mistakes, assessments, aiInteractions? }`.
  Bản ghi âm là tùy chọn, export dạng zip riêng.
- Import: validate bằng Zod; chạy migration theo `schemaVersion`; import trong một transaction; mặc định **thay thế** toàn bộ dữ liệu người học. Trước khi import thì tự backup.
- Sau import, chạy kiểm tra: phát lại ReviewEvent phải khớp ReviewCard. Lệch thì báo lỗi và rollback.

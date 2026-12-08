# Động cơ học tập: năng lực, lịch ôn, buổi học, chỉ số

Mọi ngưỡng trong file này là **quy tắc sản phẩm (product rule)**, không phải chuẩn chính thức. Các ngưỡng nằm trong `src/domain/rules.ts`, mỗi luật có `ruleId` và `ruleVersion`, cấu hình được. UI hiển thị nhãn "Quy tắc của ứng dụng" khi nhắc đến chúng.

## 1. Sáu năng lực (skill)

| skill | Nghĩa | Bằng chứng hợp lệ |
|---|---|---|
| `recognition` | Nhận diện mặt chữ | Chọn đúng chữ giữa các chữ gần giống; nhận ra chữ từ nghĩa trong danh sách |
| `meaning` | Nhớ nghĩa | Thấy chữ/từ → nhớ nghĩa (trước khi xem đáp án) |
| `reading` | Nhớ cách đọc | Thấy chữ/từ → nhớ Pinyin + thanh |
| `listening` | Nhận ra khi nghe | Nghe → nghĩa / nghe → chọn / nghe chép |
| `writing` | Viết lại từ trí nhớ | Viết tự do không có mẫu, sau đó đối chiếu |
| `usage` | Dùng trong ngữ cảnh | Điền từ vào câu, sắp xếp câu, tự đặt câu |

**Một Attempt chỉ cập nhật đúng `targetSkill` của nó.** Không lan sang năng lực khác. Đúng ở `recognition` không làm tăng `writing`.

## 2. Ba chế độ viết tay

| Chế độ | Mô tả | Ghi nhận |
|---|---|---|
| `trace` | Có nét mờ để đồ theo (hanzi-writer quiz, `showOutline: true`) | `isTracing = true`; không cập nhật thẻ `writing` |
| `guided` | Không có nét mờ, nhưng gợi ý sau khi sai nét (hanzi-writer quiz, `showOutline: false`) | `hintsUsed` = số lần gợi ý; nếu có gợi ý thì tối đa `Hard` |
| `memory` | Canvas trống: viết xong mới hiện mẫu, người học **tự đánh giá** | Bằng chứng duy nhất cho `writing` ở mức `Good`/`Easy` |

Chưa có bộ chấm chữ viết tay đáng tin cậy, nên không hiển thị "điểm AI" cho chữ viết. Màn hình chỉ có: chữ người học viết, đặt cạnh chữ mẫu và hoạt ảnh nét, rồi người học tự đánh giá (Quên / Khó / Được / Dễ).

## 3. Dạng thẻ (cardType) và dạng bài

| cardType | Gợi ý → yêu cầu | skill |
|---|---|---|
| `hanzi_to_meaning` | 字 → nghĩa | meaning |
| `hanzi_to_reading` | 字 → pinyin + thanh | reading |
| `audio_to_meaning` | 🔊 → nghĩa | listening |
| `audio_to_text` | 🔊 → gõ pinyin/chữ (nghe chép) | listening |
| `meaning_to_hanzi_select` | nghĩa + ngữ cảnh → chọn chữ trong nhóm gần giống | recognition |
| `meaning_to_hanzi_write` | nghĩa + ngữ cảnh → viết tay từ trí nhớ | writing |
| `confusable_pair` | phân biệt 己/已/巳, 人/入… | recognition |
| `cloze` | điền từ vào câu | usage |

Dạng bài trong bài học (không nhất thiết là thẻ ôn): `tone_identify`, `pinyin_build`, `listen_choose`, `stroke_trace`, `sentence_order`, `translate_vi_zh_short`, `free_sentence`, `reading_comprehension`, `shadowing` (nói, tự đánh giá).

Quy trình ôn: **luôn che đáp án, người học tự nhớ, rồi mới mở đáp án**. Không có nút xem đáp án trước khi người học nhập câu trả lời hoặc bấm "Tôi đã nghĩ xong".

## 4. Lịch ôn: FSRS (`ts-fsrs`)

- Dùng `ts-fsrs` với tham số mặc định, `request_retention = 0.9` (cấu hình được), `enable_fuzz = true`.
- Chỉ tối ưu tham số FSRS khi đã có đủ lịch sử ôn. Đặt ngưỡng là quy tắc sản phẩm, ví dụ ≥ 1000 ReviewEvent. Lưu `fsrsParamsVersion` vào từng ReviewEvent.
- Mỗi ReviewCard là một bộ `(item, skill, cardType)` và có lịch riêng.

### Ánh xạ kết quả → Rating (`rules.rating.v1`)

Ánh xạ áp dụng theo thứ tự, gặp điều kiện đầu tiên đúng thì dừng:

1. `answerRevealed` → **Again**.
2. Sai → **Again**.
3. Đúng nhưng `hintsUsed > 0` → **Hard**. Gợi ý không bao giờ cho ra Good/Easy.
4. Đúng, không gợi ý:
   - Có `selfRating` → dùng `selfRating`, nhưng không vượt mức trần do bằng chứng khách quan cho phép.
   - Không có `selfRating` → **Good**.
   - `Easy` chỉ khi người học tự chọn.
5. `isTracing = true` → **không** tạo ReviewEvent cho thẻ `writing`. Chỉ ghi Attempt và cho `writing` lên trạng thái `introduced`.

Thời gian trả lời được lưu, nhưng v1 không dùng để hạ rating. Sau khi có dữ liệu thật thì cân nhắc thêm.

### Chống lộ đáp án

- Trong một hàng đợi, hai thẻ cùng `itemStableId` hoặc có quan hệ `relatedItemStableIds` / `confusables` phải cách nhau ít nhất **K = 5** thẻ. Nếu không xếp được thì dời thẻ sau sang buổi khác (bury đến ngày mai).
- Không xếp `X → nghĩa` ngay sau một bài vừa hiển thị nghĩa của X.

### Thứ tự ưu tiên khi soạn hàng ôn

1. Thẻ đến hạn là **điều kiện tiên quyết** của bài mới hôm nay.
2. Thẻ đến hạn và quá hạn, sắp theo retrievability thấp nhất trước.
3. Mục hay quên: `lapses` cao, Mistake đang `open`.
4. Mục mới.

### Tồn đọng và quay lại sau khi nghỉ (`rules.backlog.v1`)

- `reviewMinutesNeeded = dueCount × avgSecondsPerCard`. Lấy từ lịch sử 14 ngày; chưa có thì dùng mặc định 12 giây.
- Nếu `reviewMinutesNeeded > 1.5 × reviewBudget` thì giảm số mục mới 50%. Nếu `> 3 ×` thì không thêm mục mới. Luôn hiển thị lý do bằng tiếng Việt, ví dụ: "Hôm nay bạn có 180 thẻ đến hạn (≈ 36 phút). Mình tạm giảm từ mới để không quá tải."
- Sau ≥ 3 ngày không học, tạo **kế hoạch quay lại**. Mỗi buổi chỉ lấy phần ôn vừa ngân sách, ưu tiên theo thứ tự ở trên; phần còn lại giữ nguyên trạng thái quá hạn và trải ra các ngày sau (FSRS xử lý quá hạn đúng). Không dồn tất cả vào một buổi.

## 5. Trạng thái thành thạo (`rules.mastery.v1`)

Trạng thái được tính cho từng (item, skill) từ ReviewCard và các Attempt.

| status | Điều kiện |
|---|---|
| `unseen` | Chưa có Attempt nào cho skill này |
| `introduced` | Đã gặp trong bài, hoặc chỉ đồ nét / được hướng dẫn, nhưng chưa có lần tự nhớ độc lập |
| `learning` | Có thẻ, FSRS state Learning/Relearning, hoặc stability < 7 ngày |
| `reviewing` | State Review và 7 ≤ stability < 21 ngày |
| `stable` | stability ≥ 21 ngày, **và** ≥ 2 lần ôn có độ trễ (elapsed ≥ 3 ngày) đúng không gợi ý, **và** lần ôn gần nhất không phải Again |

Không có trạng thái "đã thuộc" nào chỉ dựa trên một câu trắc nghiệm đúng.

## 6. Buổi học hôm nay (session composer)

Màn hình chính phải trả lời: **hôm nay học gì, bao lâu, vì sao**. Mỗi block có `reasonVi`.

Phân bổ mặc định (phút), có thể điều chỉnh theo điểm yếu và tồn đọng:

| Mode | Ôn | Hán tự + từ | Ngữ pháp | Nghe | Nói | Đọc/Viết |
|---|---|---|---|---|---|---|
| 15 | 7 | 5 | – | 3 | – | – |
| 30 | 12 | 8 | 4 | 3 | 3 | – |
| 60 | 15 | 15 | 10 | 8 | 6 | 6 |
| 90 | 20 | 20 | 15 | 15 | 10 | 10 |

- Giai đoạn nhập môn (tuần 1–2): block "Hán tự + từ" được thay một phần bằng phát âm/Pinyin/thanh điệu.
- **Bốn kỹ năng mỗi tuần:** composer theo dõi số phút nghe/nói/đọc/viết trong tuần (theo múi giờ người học). Kỹ năng nào đến thứ Năm vẫn = 0 thì được chèn vào buổi kế tiếp. Không bắt buộc buổi ngắn phải có đủ bốn kỹ năng.
- Không có micro hoặc người học từ chối quyền micro: block nói chuyển thành luyện nhại thầm, nghe đối chiếu và đọc to tự đánh giá, không lỗi.
- Tạm dừng / tải lại: tiếp tục từ `StudySession.cursor`.
- Cuối buổi: đã học gì, mục còn yếu (status ≤ learning, hoặc sai trong buổi), lỗi cần ôn (Mistake open), bước tiếp theo, và một câu kiểm tra ngắn khi phù hợp. Câu kiểm tra lấy từ pool `assessment` hoặc là biến thể chưa gặp.

## 7. Kế hoạch 24 tháng và dự báo

- Khung giai đoạn lấy từ PLAN.md §2. Đây là **khung dự kiến**; không tự gán cấp HSK theo thời gian trôi qua.
- Mỗi giai đoạn ánh xạ tới phạm vi đề cương **đã xác minh** (`CurriculumVersion` có `verificationStatus` ≥ partially_verified). Chưa có đề cương xác minh thì giai đoạn hiển thị "Phạm vi: chưa có dữ liệu đề cương; đang dùng nội dung nhập môn".
- Mỗi tuần, tính các số sau theo ngày local:
  - phút thực học so với kế hoạch;
  - số mục mới đạt `learning+`;
  - tỷ lệ nhớ có độ trễ;
  - kết quả bài kiểm tra tuần.

  Từ đó dự báo ngày phủ hết phạm vi mục tiêu theo tốc độ hiện tại.
- Nếu chậm tiến độ, đưa ra ba lựa chọn (tăng thời lượng / giảm tải / lùi ngày mục tiêu), kèm hệ quả bằng số. **Người học quyết định**; không tự đổi mục tiêu. Lựa chọn được chấp nhận thì tạo StudyPlan version mới.
- Không tuyên bố chắc chắn đạt HSK 5. Dùng câu như "Theo tốc độ 4 tuần gần nhất, ước tính…".

## 8. Đánh giá

- `weekly_quiz` ngắn, `monthly_review` tổng hợp, `phase_gate` trước khi chuyển giai đoạn, `mock_exam` chỉ khi đã xác minh cấu trúc đề đúng phiên bản.
- Đánh giá chỉ dùng bài thuộc pool `assessment` hoặc biến thể chưa gặp. Không dùng chính câu đã luyện.
- Ngưỡng của `phase_gate` (`rules.phaseGate.*`) là quy tắc sản phẩm, cấu hình được, hiển thị kèm nhãn.

## 9. Định nghĩa chỉ số dashboard

| Chỉ số | Định nghĩa | Nguồn |
|---|---|---|
| Thời gian học thực tế | Σ `StudySession.activeSeconds` theo ngày/tuần local | StudySession |
| Đã gặp (chữ / từ) | Số item có ≥ 1 Attempt ở bất kỳ skill nào | Attempt |
| Đang ghi nhớ tốt (theo skill) | Số item có SkillMastery = `stable` ở skill đó. Hiển thị riêng cho từng skill | SkillMastery |
| Nhận diện và viết lại | Hai cột riêng: `recognition`, `writing`, mỗi cột đếm theo status | SkillMastery |
| Kết quả kỹ năng | % đúng **trên pool assessment** theo skill, 4 tuần gần nhất, kèm N. Kết quả luyện tập hiển thị tách riêng | Attempt |
| Độ bao phủ đề cương | `X / Y`: Y = số item của version đã chọn (đến cấp mục tiêu), X = số item có `meaning` ≥ `reviewing`. Version chưa import/xác minh thì hiển thị "Chưa có dữ liệu" | CurriculumItem + SkillMastery |
| Tỷ lệ nhớ có độ trễ | Trong các ReviewEvent có `before.state = Review` và `elapsed_days ≥ 1`: tỷ lệ rating ≠ Again, theo skill, kèm N | ReviewEvent |
| Hay nhầm | Mistake `open`, sắp theo `occurrences` và `lastSeenAt` | Mistake |
| Khối lượng ôn sắp tới | Số thẻ đến hạn từng ngày trong 7 ngày tới (local) | ReviewCard |
| Tiến độ so với kế hoạch | Phút và mục mới: thực tế so với kế hoạch tuần | StudyPlan + sự kiện |

N nhỏ (< 20) thì hiển thị "chưa đủ dữ liệu" thay vì phần trăm.

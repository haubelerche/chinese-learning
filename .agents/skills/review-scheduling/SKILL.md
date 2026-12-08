---
name: review-scheduling
description: Use when writing or changing spaced-repetition code in this project - FSRS/ts-fsrs calls, ReviewCard or ReviewEvent tables, rating from attempt results, hints or revealed answers, skill mastery status, review queue ordering, backlog or return-after-absence logic
---

# Review scheduling (FSRS theo từng năng lực)

## Tổng quan
Mỗi `(item, skill, cardType)` là một ReviewCard có lịch FSRS riêng. Lịch chỉ thay đổi khi có ReviewEvent được sinh từ một Attempt đã commit. Đặc tả đầy đủ: `docs/LEARNING_ENGINE.md` §1–5.

**REQUIRED SUB-SKILL:** superpowers:test-driven-development. Viết test trước cho mọi thay đổi ở `src/domain/scheduling/`.

## Luật cứng
1. Dùng `ts-fsrs`. Không tự viết công thức tính interval.
2. Rating được tính bằng `rules.rating.v1`, theo thứ tự: reveal → Again; sai → Again; có gợi ý → tối đa Hard; đúng → selfRating (bị chặn trần) hoặc Good.
3. Attempt chỉ cập nhật đúng `targetSkill` của nó. Không có code nào lan kết quả `recognition`/`meaning` sang `writing`.
4. `isTracing = true` thì không tạo ReviewEvent cho thẻ `writing`.
5. Hàm domain nhận `now` và `timezone` làm tham số. Không gọi `new Date()` bên trong.
6. ReviewEvent lưu snapshot `before` và `after` cùng `schedulerVersion`. Phát lại toàn bộ event phải tái tạo đúng ReviewCard.
7. Không ghi ReviewCard ngoài transaction nộp bài (xem skill `attempt-recording`).

## Test tối thiểu phải có
| Hành vi | Assert |
|---|---|
| Sai so với đúng, cùng trạng thái đầu | `due(Again) < due(Good)`; `lapses` tăng với thẻ ở state Review |
| Dùng gợi ý | rating ≤ Hard dù selfRating = Easy |
| Xem đáp án | rating = Again |
| Recognition đúng | thẻ và mastery `writing` không đổi |
| Tracing | không có ReviewEvent `writing`; mastery `writing` tối đa `introduced` |
| Replay | fold(events) == trạng thái card hiện tại |
| Chống lộ đáp án | không có hai thẻ liên quan cách nhau < K trong hàng đợi |
| Backlog | due vượt 1.5× / 3× ngân sách thì giảm 50% / bỏ mục mới, kèm `reasonVi` |
| Ranh giới ngày | "đến hạn hôm nay" tính theo timezone người học |

## Lỗi thường gặp
- Map `selfRating` thẳng sang FSRS mà quên chặn trần khi có gợi ý.
- Một thẻ chung cho "chữ" thay vì một thẻ cho mỗi skill.
- Dùng `Date.now()` trong domain khiến test phụ thuộc giờ chạy.
- Hiển thị "đã thuộc" sau một lần đúng. Trạng thái `stable` cần đủ điều kiện của `rules.mastery.v1`.
- Dồn toàn bộ thẻ quá hạn vào buổi quay lại sau khi nghỉ.

## Red flags: dừng lại
- "Đúng nhận diện thì chắc viết cũng ổn, cộng luôn".
- "Gợi ý nhỏ thôi, vẫn cho Good".
- "Cập nhật card trước, ghi event sau".
- Bất kỳ ngưỡng nào không nằm trong `src/domain/rules.ts` có `ruleId`.

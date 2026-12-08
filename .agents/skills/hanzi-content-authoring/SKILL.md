---
name: hanzi-content-authoring
description: Use when creating or editing learning content files in content/ - Chinese characters, words, example sentences, grammar points, lessons, exercises, mnemonics, confusable character pairs, pronunciation explanations for Vietnamese speakers, or the 14-day starter course
---

# Soạn nội dung Hán tự, từ, bài học

## Tổng quan
Nội dung phải đúng, có nguồn khi là dữ kiện, vừa trình độ, và giải thích bằng tiếng Việt. Đặc tả: `docs/CONTENT_STYLE_GUIDE.md`. Quy tắc nguồn: skill `curriculum-sources`.

## Checklist cho mỗi mục
**Character**
- [ ] Tách riêng `lookupRadical` (bộ thủ tra cứu) và `components` (thành phần cấu tạo); mỗi thứ có `sourceId` hoặc `role: unknown`.
- [ ] `readings` gắn với từ ngữ cảnh. Chữ đa âm thì dạy theo từ.
- [ ] `confusables` mô tả khác biệt hình dạng bằng tiếng Việt.
- [ ] `etymology` chỉ khi có `sourceId`. Không có nguồn thì để trống.
- [ ] `mnemonics` có `author`. UI sẽ gắn nhãn "Mẹo nhớ".
- [ ] Âm Hán Việt chỉ khi có trong nguồn (Unihan `kVietnamese`).

**Câu ví dụ, bài tập**
- [ ] Chỉ dùng từ đã giới thiệu tính đến bài này. Từ mới đưa vào `glossedNewWords`.
- [ ] Mỗi bài tập có đúng một `targetSkill`, và bằng chứng thật sự kiểm skill đó.
- [ ] `hints` theo bậc; bậc 1 không chứa đáp án.
- [ ] `relatedItemStableIds` đầy đủ (dùng cho chống lộ đáp án).
- [ ] Bài đánh giá đặt `pool: "assessment"` và không trùng câu luyện tập.
- [ ] Pinyin dùng dấu thanh và đúng biến điệu khi đọc (`spokenAs` nếu khác chữ viết).

**Bài học**
- [ ] Có đủ 8 bước chu trình (CONTENT_STYLE_GUIDE §3) và `exitCheckExerciseIds`.
- [ ] `prerequisites` tồn tại, không vòng lặp.
- [ ] Mục mới được dùng lại trong ≥ 2 bài sau.

Sau khi sửa: chạy `npm run content:validate`, sửa hết lỗi, rồi `npm run content:import`.

## Phát âm cho người Việt
Dùng bảng so sánh trong CONTENT_STYLE_GUIDE §4. Luôn ghi "gần giống, không giống hệt" và kèm audio. Ví dụ đúng: "h gần 'kh' tiếng Việt"; "k là 'c' bật hơi, **không** phải 'kh'".

## Lỗi thường gặp
| Sai | Đúng |
|---|---|
| "Chữ 休 bắt nguồn từ người dựa vào cây" mà không có nguồn | Mẹo nhớ: "Người (亻) tựa gốc cây (木) để nghỉ", nhãn Mẹo nhớ |
| Gọi 亻 là "bộ thủ" và cũng là "thành phần" trong cùng một trường | Hai trường riêng: bộ tra cứu, thành phần + vai trò |
| "好 đọc là hǎo" | "好 trong 你好 đọc hǎo; trong 爱好 đọc hào" |
| Câu ví dụ có 已经 ở ngày 3 | Chỉ dùng từ đã học, hoặc khai báo từ mới |
| Ghi nội dung là "HSK 1" khi chưa đối chiếu đề cương | Gắn `CurriculumItem` chỉ khi version đã import có mục đó |

## Red flags
- Viết nội dung từ trí nhớ rồi đặt `contentStatus: "reviewed"`.
- Sao chép đoạn từ giáo trình thương mại.
- Dùng output LLM làm nội dung mà không đánh dấu `draft`.

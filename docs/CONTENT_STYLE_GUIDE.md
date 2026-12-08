# Hướng dẫn soạn nội dung

Áp dụng cho mọi file trong `content/`. Nội dung do dự án viết, có trạng thái `draft`, rồi được rà soát để thành `reviewed`. UI phân biệt nội dung draft (nhãn nhỏ "Bản nháp").

## 1. Nguyên tắc

- Giải thích bằng tiếng Việt, ngắn, một ý mỗi câu. Tăng dần tiếng Trung theo trình độ: tuần 1–2 thì mọi chữ đều có Pinyin; sau đó có tùy chọn ẩn Pinyin.
- Hán tự luôn gắn với **âm thanh + nghĩa + từ + câu**. Không có bài nào chỉ liệt kê chữ rời.
- Câu ví dụ chỉ dùng từ đã học. Từ mới bắt buộc phải có trong `glossedNewWords` kèm nghĩa.
- Chữ đa âm dạy theo từ: 好 hǎo (好人) / hào (爱好); 中 zhōng (中国) / zhòng (中奖); 长 cháng / zhǎng; 了 le / liǎo. Không dạy "chữ X đọc là Y" khi chữ có nhiều âm.
- Nội dung đã học phải xuất hiện lại trong ngữ cảnh mới ở các bài sau (validator kiểm tra: mỗi item mới phải được dùng lại trong ít nhất 2 bài sau).

## 2. Trang Hán tự: bắt buộc có

| Trường | Quy tắc |
|---|---|
| Chữ | Hiển thị lớn (≥ 96px trên điện thoại) |
| Pinyin | Âm trong từ/ngữ cảnh đang học. Có nút nghe |
| Nghĩa tiếng Việt | Ngắn. Ghi rõ nghĩa trong từ đang học |
| Âm Hán Việt | Chỉ khi có nguồn (Unihan `kVietnamese` hoặc từ điển có nguồn). Nhãn "Âm Hán Việt (tham khảo)" |
| Bộ thủ tra cứu | Bộ dùng để tra từ điển, ghi nguồn |
| Thành phần cấu tạo | Tách riêng với bộ thủ. Mỗi thành phần ghi vai trò (nghĩa / âm / hình / chưa rõ) và nguồn |
| Thứ tự nét | Hoạt ảnh từ hanzi-writer-data |
| Từ ghép, câu ví dụ | Đúng trình độ, có audio |
| Chữ dễ nhầm | Mỗi chữ có câu mô tả khác biệt hình dạng, ví dụ 己 (miệng mở) / 已 (nửa kín) / 巳 (kín) |
| Mẹo nhớ | Nhãn "Mẹo nhớ" + tác giả (biên soạn / AI / bạn). Người học sửa được mẹo của mình |
| Nguồn gốc chữ | Chỉ khi có `sourceId`. Không có nguồn thì không viết |

**Cấm:** bịa từ nguyên. Một mẹo nhớ kiểu "人 trông như người đang bước" là **mẹo nhớ**, không được viết thành "chữ 人 bắt nguồn từ…" nếu không có nguồn.

Các cặp dễ nhầm nên có sẵn: 人/入/八, 己/已/巳, 土/士, 未/末, 日/曰, 大/太/犬, 天/夫, 千/干/于, 万/方, 王/玉/主.

## 3. Chu trình bài học 8 bước (Lesson.steps)

1. `see_hear`: nhìn chữ, nghe âm.
2. `understand`: nghĩa, thành phần, cách viết (hoạt ảnh nét).
3. `discriminate`: nhận diện giữa các chữ gần giống.
4. `recall_sound_meaning`: che đáp án, nhớ lại âm/nghĩa.
5. `recall_form`: nhìn nghĩa hoặc nghe từ, nhớ lại chữ (chọn trong nhóm gần giống).
6. `write`: đồ nét (trace), sau đó viết không mẫu (memory) và tự đối chiếu.
7. `use`: dùng chữ trong từ và câu (cloze, sắp xếp câu).
8. `schedule`: tạo ReviewCard để ôn những ngày sau. Việc này hệ thống làm tự động; bài học chỉ khai báo các card nào được tạo.

Mỗi bài kết thúc bằng `exitCheckExerciseIds`, là bài tập ngắn để kiểm tra mục tiêu bài.

## 4. Phát âm cho người Việt (gợi ý mô tả, luôn kèm audio)

Mọi so sánh với tiếng Việt chỉ là **điểm tựa gần đúng**. Phải ghi rõ "gần giống, không giống hệt".

| Pinyin | Mô tả cho người Việt |
|---|---|
| Thanh 1 (ā) | Cao và bằng, giữ cao suốt. Cao hơn thanh ngang tiếng Việt |
| Thanh 2 (á) | Đi lên đều từ giữa lên cao. Gần thanh sắc nhưng lên từ từ, không gắt |
| Thanh 3 (ǎ) | Xuống thấp rồi (nếu đứng cuối) đi lên. Trong lời nói thường chỉ giữ phần thấp. Hai thanh 3 liền nhau thì thanh 3 đầu đọc thành thanh 2 (你好 → ní hǎo) |
| Thanh 4 (à) | Rơi mạnh từ cao xuống thấp, dứt khoát |
| Thanh nhẹ | Ngắn, nhẹ, cao độ phụ thuộc âm trước (爸爸 bàba) |
| b / d / g | Không bật hơi, không rung như b/đ tiếng Việt. d gần "t" Việt, g gần "c/k" Việt |
| p / t / k | Bật hơi mạnh (đặt tờ giấy trước miệng thì giấy rung). t gần "th" Việt; k là "c" bật hơi, **không** phải "kh" |
| h | Gần "kh" tiếng Việt |
| j / q / x | Mặt lưỡi chạm ngạc cứng, môi dẹt. j gần "ch" Việt; q = j bật hơi; x gần "x" Việt nhưng mặt lưỡi cao hơn |
| zh / ch / sh / r | Uốn lưỡi. zh gần "tr" uốn lưỡi (giọng miền Nam); ch = zh bật hơi; sh gần "s" uốn lưỡi; r gần "r" không rung |
| z / c / s | Đầu lưỡi sau răng: z ≈ "t+x" liền; c = z bật hơi; s ≈ "x" Việt |
| e | Gần "ơ" chuyển về "ưa", không phải "e" Việt |
| i sau z/c/s/zh/ch/sh/r | Gần "ư" (zi, shi), không phải "i" |
| ü (yu, ju, qu, xu, lü, nü) | Lưỡi như "i", môi tròn như "u". Sau j/q/x/y thì viết là u nhưng vẫn đọc ü |
| ian / yan | Gần "iên" / "yên" |
| ong | Gần "ung" |

Lỗi điển hình của người Việt cần có bài luyện riêng: nhầm thanh 2 và thanh 3; thiếu bật hơi ở p/t/k/q/ch/c; đọc zh/ch/sh như ch/tr/x miền Bắc; đọc e như "e"; đọc ü như "u".

## 5. Khung 14 ngày nhập môn (phạm vi khởi đầu, sẽ rà soát)

Đây là **phạm vi khởi đầu**, không phải đề cương HSK. UI ghi: "Nội dung nhập môn 14 ngày. Chưa phải giáo trình HSK đầy đủ."

| Ngày | Phát âm | Nét / Hán tự | Từ / câu | Ngữ pháp |
|---|---|---|---|---|
| 1 | Âm tiết = thanh mẫu + vận mẫu + thanh. 4 thanh + nhẹ; a o e i u ü | Nét ngang, sổ; 一 二 三 | — | — |
| 2 | b p m f d t n l, bật hơi | Phẩy, mác, chấm; 人 八 大 | 大人, 爸爸, 妈妈 | Thanh nhẹ trong từ lặp |
| 3 | g k h; biến điệu thanh 3 | 口 好 你 | 你好, 我 | Chào hỏi |
| 4 | j q x; ü | 我 他 她 | 你们, 我们, 他们 | Đại từ + 们 |
| 5 | zh ch sh r | 是 不 | 我是…, 不是 | Câu 是; biến điệu 不 |
| 6 | z c s; i đặc biệt (zi, shi) | 中 国 | 中国, 中国人 | — |
| 7 | Ôn tổng hợp tuần 1 + kiểm tra ngắn (chưa gặp) | | | |
| 8 | Vận mẫu kép ai ei ao ou | 四 五 六 七 八 九 十 | Số 1–10 | Biến điệu 一 |
| 9 | an en ang eng ong | 叫 什 么 名 字 | 你叫什么名字? | Câu hỏi với 什么 |
| 10 | ian in ing uan ün | 吗 越 南 | 越南人, 你是越南人吗? | Câu hỏi 吗 |
| 11 | Ngữ điệu câu hỏi / trần thuật | 这 那 个 | 这是…, 那个人 | Lượng từ 个 |
| 12 | Luyện ghép âm tiết | 有 没 家 几 | 你家有几口人? | 有/没有; 几 |
| 13 | Nghe phân biệt cặp thanh | 喝 水 茶 想 | 我想喝水 | 想 + động từ |
| 14 | Ôn tổng hợp 2 tuần + đánh giá chưa gặp | | | |

Ngày 1 phải học được khi **chưa biết Pinyin**: bắt đầu bằng hướng dẫn (nghe → nhận ra thanh), không bắt đầu bằng bài kiểm tra.

## 6. Định dạng file (ví dụ)

```json
{
  "stableId": "ex:d03-l1-e02",
  "lessonStableId": "lesson:d03-l1",
  "type": "hanzi_to_reading",
  "targetSkill": "reading",
  "pool": "practice",
  "itemStableIds": ["word:你好"],
  "relatedItemStableIds": ["char:你", "char:好"],
  "prompt": { "display": "你好", "showPinyin": false },
  "answer": { "pinyin": "nǐ hǎo", "spokenAs": "ní hǎo" },
  "hints": [
    { "level": 1, "textVi": "Hai chữ đều mang thanh 3." },
    { "level": 2, "textVi": "Hai thanh 3 liền nhau thì chữ đầu đọc gần thanh 2." }
  ],
  "contentStatus": "draft"
}
```

Mỗi bài tập phải trả lời được: kiểm tra **skill nào**? Bằng chứng có đúng là bằng chứng của skill đó không?

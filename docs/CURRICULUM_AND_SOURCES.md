# Giáo trình, nguồn dữ liệu và phiên bản

## 1. Bốn lớp tách riêng

1. **Khung năng lực**: mô tả năng lực theo cấp, ví dụ chuẩn 国际中文教育中文水平等级标准.
2. **Đề cương kỳ thi + phiên bản**: HSK phiên bản nào, cấp nào, cấu trúc đề.
3. **Danh mục**: Hán tự, từ vựng, ngữ pháp. Đây là `CurriculumItem`, gắn với `CurriculumVersion`.
4. **Nội dung học**: bài học, bài tập, câu ví dụ do dự án viết, gắn với danh mục bằng `stableId`.

Các lớp trên không trộn vào nhau. Nội dung học (lớp 4) có thể phục vụ nhiều phiên bản; danh mục (lớp 3) thì luôn thuộc đúng một version.

## 2. Trạng thái xác minh

| Trạng thái | Nghĩa | UI |
|---|---|---|
| `unverified` | Chưa đối chiếu với nguồn chính thức | Hiển thị cảnh báo "Chưa xác minh" |
| `partially_verified` | Đã đối chiếu một phần, có ghi phần nào | Hiển thị phạm vi đã xác minh |
| `verified` | Đã đối chiếu toàn bộ với nguồn chính thức, có URL và ngày kiểm tra | Bình thường |
| `rejected` | Sai, hoặc không được phép dùng | Không import |

Chỉ người (hoặc Claude khi đã đọc trực tiếp trang nguồn trong phiên làm việc và ghi lại bằng chứng) mới được nâng trạng thái lên. **Không nâng trạng thái dựa trên trí nhớ của model.**

## 3. Nguồn ứng viên và kết quả kiểm tra

Cập nhật 12/11/2026: xem [báo cáo nghiên cứu](CHINESE_LEARNING_RESEARCH_2026-11.md) và `content/research/source-catalog.json` cho 53 hồ sơ. Đã tải PDF HSK 3.0 chính thức và ghi checksum; mới kiểm bìa/mục lục/mẫu bảng, chưa nhập danh mục. Trạng thái đọc nguồn, quyền sử dụng và duyệt nội dung phải được theo dõi riêng. Bảng dưới là danh mục nền; trạng thái cụ thể nằm trong `content/sources.json`.

| Nguồn | Dùng cho | Ghi chú giấy phép / việc cần làm |
|---|---|---|
| https://www.chinesetest.cn/HSK | Thông tin kỳ thi, phiên bản hiện hành | Nguồn chính thức. Đọc trực tiếp, ghi phiên bản và ngày kiểm tra |
| https://www.chinesetest.cn/syllabus | Đề cương, danh mục | Nguồn chính thức. Xác định file danh mục nào thuộc phiên bản nào |
| 国际中文教育中文水平等级标准 (GF 0025-2021) | Khung năng lực 3 bậc 9 cấp, danh mục chữ/từ/ngữ pháp | Xác minh văn bản gốc trước khi import; không lấy danh sách từ blog |
| Make Me a Hanzi / `hanzi-writer-data` | Dữ liệu nét, hoạt ảnh, phân tích thành phần | Kiểm tra giấy phép từng phần (đồ họa và từ điển có giấy phép khác nhau); ghi vào `sources.json` |
| Unihan (Unicode) | Bộ thủ tra cứu (`kRSUnicode`), số nét, âm Hán Việt (`kVietnamese`) | Âm Hán Việt là công cụ ghi nhớ rất hữu ích cho người Việt; chỉ hiển thị khi có trong nguồn |
| CC-CEDICT | Pinyin, nghĩa tiếng Anh tham khảo | Trang nguồn kiểm 12/11/2026 ghi CC BY-SA 4.0. Giữ attribution và điều kiện ShareAlike cho phần dẫn xuất; nghĩa Việt cần người rà |
| Tatoeba | Câu ví dụ ứng viên | Câu chữ mặc định CC BY 2.0 FR, có lựa chọn CC0; audio có license riêng từng asset/người đóng góp. Phải lọc độ khó và rà soát |

Không sao chép giáo trình thương mại (HSK Standard Course, v.v.) khi chưa có quyền.

## 4. Quy tắc

- **Không hard-code** số từ của từng cấp, số cấp, hay cấu trúc đề trong code hoặc test. Số đếm luôn được tính từ dữ liệu đã import. Test chỉ so số đếm với file nguồn đã commit, không so với hằng số "nhớ được".
- Phân biệt **từ mới của cấp N** (`isNewAtLevel = true`) với **tích lũy đến cấp N** (`level ≤ N`).
- Không trộn danh sách giữa các phiên bản HSK. Hai version là hai `CurriculumVersion` với hai bộ `CurriculumItem` riêng.
- Thiếu dữ liệu thì UI nói rõ: "Đề cương [tên version]: đã có X/Y mục" hoặc "Chưa nhập đề cương. Hiện chỉ có nội dung nhập môn 14 ngày".
- Không gắn nhãn "giáo trình HSK đầy đủ" cho bất kỳ phạm vi nào chưa được kiểm tra là đủ.

## 5. Pipeline import

```
content/raw/<sourceId>/<file>          file gốc, không sửa tay; kèm sha256 trong sources.json
        │  scripts/parsers/<sourceId>.ts
        ▼
content/curricula/<versionId>/*.json   chuẩn hóa: chars.json, words.json, grammar.json
        │  npm run content:validate
        ▼
content.db                             npm run content:import
```

`content:validate` phải kiểm tra:

- Mọi file đúng Zod schema.
- `stableId` duy nhất, không bị đổi so với lần import trước (cảnh báo nếu một id biến mất).
- Mọi `CurriculumItem` có `sourceId` hợp lệ; mọi version có source.
- Không có item nào thuộc hai version mà lại cùng một `CurriculumItem`.
- `isNewAtLevel` nhất quán: mỗi item chỉ là "mới" ở đúng một cấp trong một version.
- Bài học: prerequisites tồn tại, không có vòng lặp; mọi item mà bài tập dùng đều đã được giới thiệu ở bài đó hoặc ở bài trước.
- Câu ví dụ chỉ dùng từ đã học tính đến bài đó. Từ ngoài phạm vi phải có trong danh sách `glossedNewWords` kèm giải nghĩa.
- Mẹo nhớ có `author` và nhãn; `etymology` phải có `sourceId`.
- In báo cáo độ phủ: mỗi version có bao nhiêu item, bao nhiêu item đã có nội dung học.

## 6. Ghi nhận kiểm tra nguồn

Mỗi lần kiểm tra thì cập nhật `content/sources.json`:

```json
{
  "id": "chinesetest-syllabus",
  "title": "HSK Syllabus",
  "publisher": "<ghi đúng như trang nguồn>",
  "url": "https://www.chinesetest.cn/syllabus",
  "version": "<ghi đúng như trang nguồn>",
  "license": "<ghi rõ hoặc 'unknown'>",
  "checkedAt": "YYYY-MM-DD",
  "verificationStatus": "unverified",
  "notes": "Đã xem gì, còn thiếu gì"
}
```

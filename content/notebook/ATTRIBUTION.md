# Nguồn của kho tra cứu 1.000 mục từ

- Chữ giản thể, phồn thể, Pinyin và mục nghĩa tiếng Anh gốc: **CC-CEDICT contributors**, cung cấp qua [MDBG](https://www.mdbg.net/chinese/dictionary?page=cc-cedict), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- Snapshot tải ngày 12/11/2026: `content/raw/cedict/cedict.txt.gz`, SHA-256 `4a558d0fe2d055a30391a2a07030fbc25677f7f6cea115c55d323c100845d5b3`.
- Thay đổi: tuyển chọn từ theo chủ đề, chọn âm phù hợp với nghĩa, chuyển Pinyin số sang dấu và biên soạn nghĩa tiếng Việt. Bộ dữ liệu phái sinh CC-CEDICT trong `words.json` được cung cấp theo **CC BY-SA 4.0**; không thay đổi giấy phép của mã ứng dụng hoặc dữ liệu chữ/nét độc lập.
- Mỗi mục lưu `sourceId`, nguyên văn `sourceEntry` và `sourcePinyin` để truy nguyên. Mục `越南人` từ bộ nhập môn tự biên soạn, có `sourceId: starter-authored`, không gán nguồn CC-CEDICT.
- Nghĩa Việt là bản nháp có AI hỗ trợ biên soạn; chưa được giáo viên duyệt toàn bộ. Danh sách không phải danh sách HSK chính thức, không tuyên bố thứ hạng tần suất thống kê. Một mục có thể là từ, cụm thông dụng hoặc biểu thức ngữ pháp.
- Chữ đa âm chỉ hiển thị âm ứng với nghĩa đã chọn; Pinyin từ điển không phải bản ghi âm và không thể hiện toàn bộ biến điệu trong lời nói.
- Dữ kiện chữ và nét dùng Unihan, Make Me a Hanzi, hanzi-writer-data; giấy phép và checksum được ghi riêng tại `content/sources.json` và trang Nguồn trong ứng dụng.

## Tái tạo dữ liệu

`selection.txt` chứa ứng viên do ứng dụng biên soạn. `npm run notebook:build` chọn 1.000 mục duy nhất, gồm 50 từ nhập môn, rồi luân phiên các chủ đề. Cần snapshot CC-CEDICT nêu trên; không cần mạng khi chạy ứng dụng.

Sau khi sửa danh sách: chạy `npm run notebook:build`, `npm run content:extract`, `npm run content:validate`, `npm run content:import`, rồi `npm run build`. `build-report.json` liệt kê ứng viên thiếu trong từ điển và các âm khác kết quả tự động của pinyin-pro; đây là điểm cần rà soát, không tự suy ra CC-CEDICT sai.

Kho này phục vụ tra cứu và luyện viết tự do. Không nhập 950 mục mới vào bộ từ đã học, bài tập, FSRS hoặc ngữ cảnh từ đã biết của gia sư AI.

# Hướng dẫn giao diện

## 1. Nguyên tắc

- **Mobile-first**: thiết kế cho bề rộng 360–430px trước. Vùng chạm ≥ 44px. Nút chính đặt ở nửa dưới màn hình để dễ chạm bằng ngón cái.
- Chữ Hán lớn, rõ: trang chữ ≥ 96px; thẻ ôn ≥ 72px; trong câu ≥ 24px. Dùng font có đủ chữ giản thể (Noto Sans SC / Noto Serif SC, tự host). Có cài đặt cỡ chữ.
- Pinyin hiển thị phía trên chữ (ruby), có công tắc ẩn/hiện theo từng màn hình.
- Tương phản theo WCAG AA. Có chế độ tối. Không truyền tải thông tin chỉ bằng màu. Riêng thanh điệu nếu tô màu thì phải có thêm dấu thanh.
- Tiếng Việt cho toàn bộ UI. Tiếng Trung tăng dần theo trình độ.
- **Không gây áp lực**: không có huy hiệu dồn dập, pháo hoa, hay đếm "chuỗi ngày" kiểu đe dọa. Chỉ hiển thị thời gian học thật trong tuần một cách trung tính.
- Mọi trạng thái đều có trường hợp rỗng, đang tải, lỗi, và chưa có dữ liệu (giáo trình, AI, micro).

## 2. Câu chữ

- Ngắn, cụ thể, xưng "bạn".
- Giải thích lý do: "Ôn 12 thẻ đến hạn trước, vì hôm nay học 你们 cần 你 và 们."
- Trung thực về giới hạn: "Chưa có dịch vụ chấm phát âm", "Giọng đọc tổng hợp", "Mẹo nhớ (AI tạo)", "Chưa xác minh", "Quy tắc của ứng dụng", "Bản nháp", "DEMO".
- Không hứa hẹn kết quả thi. Dùng "ước tính theo tốc độ hiện tại".

## 3. Các màn hình

| # | Màn hình | Nội dung chính |
|---|---|---|
| 1 | Onboarding | Ngày bắt đầu/mục tiêu, phút rảnh từng ngày, mục tiêu (thi / giao tiếp / cả hai), kinh nghiệm ("Hoàn toàn mới" là mặc định), ưu tiên viết tay, micro, ngân sách AI, múi giờ (tự lấy từ trình duyệt). Người mới thì vào bài hướng dẫn, không vào bài test |
| 2 | Hôm nay | Câu trả lời "học gì, bao lâu, vì sao"; chọn 15/30/60/90 phút; các block có lý do; nút Bắt đầu/Tiếp tục |
| 3 | Lộ trình | Giai đoạn, mục tiêu tháng, tuần; phạm vi đề cương (hoặc "chưa có dữ liệu"); dự báo và các lựa chọn khi chậm |
| 4 | Bài học | Chu trình 8 bước; tiến trình trong bài; tạm dừng và tiếp tục |
| 5 | Ôn tập | Thẻ che đáp án, tự nhớ, mở đáp án, chọn mức; gợi ý có ghi nhận; số còn lại |
| 6 | Sổ tay Hán tự | Tìm theo chữ/pinyin/nghĩa/âm Hán Việt; trang chữ đủ các trường (CONTENT_STYLE_GUIDE §2); trạng thái theo từng skill |
| 7 | Nghe và nói | Nghe (ẩn transcript lần đầu, nghe lại, tốc độ, gợi ý từng bước), nghe chép, nhại, thu âm, hội thoại |
| 8 | Đọc và viết | Bài đọc có kiểm soát độ khó, bấm vào từ để xem và thêm vào ôn; luyện viết tay (trace/guided/memory); viết câu, đoạn và nhận phản hồi |
| 9 | Gia sư AI | Chat gắn ngữ cảnh bài; trạng thái AI hiển thị rõ; nút "Quay lại bài" |
| 10 | Tiến trình và sổ lỗi | Chỉ số theo LEARNING_ENGINE §9, mỗi chỉ số có nút (i) giải thích định nghĩa; danh sách lỗi |
| 11 | Cài đặt | Thời gian học, cỡ chữ, Pinyin, AI (trạng thái, model, ngân sách), nguồn dữ liệu (bảng ContentSource kèm trạng thái), xuất/nhập, xóa bản ghi âm, xóa dữ liệu |

Điều hướng điện thoại: thanh dưới có 4–5 mục: Hôm nay, Ôn tập, Sổ tay, Tiến trình, Thêm.

## 4. Canvas viết tay

- Dùng Pointer Events để hỗ trợ chuột, cảm ứng, bút. Đặt `touch-action: none` trên canvas để không cuộn trang khi viết.
- Có lưới chữ 米 hoặc 田, chọn được. Có nút xóa, hoàn tác nét.
- Chế độ memory: khung trống, viết xong bấm "Xem mẫu" thì hiện chữ mẫu cạnh chữ của bạn và hoạt ảnh nét, sau đó tự đánh giá.
- Không hiển thị điểm số tự động cho chữ viết tự do.

## 5. Âm thanh

- Nút nghe lớn. Có chọn tốc độ. Có phím tắt trên desktop.
- Không tự phát âm thanh khi mở trang, trừ bước "nghe" trong bài, và người dùng tắt được.

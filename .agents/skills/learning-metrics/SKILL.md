---
name: learning-metrics
description: Use when building the progress dashboard, mistake log, weekly plan review, schedule forecast, curriculum coverage, retention rate, study time, phase gate checks, or any number or percentage shown to the learner about their progress
---

# Chỉ số tiến trình và dự báo

## Tổng quan
Mọi con số hiển thị phải được tính từ sự kiện thật (Attempt, ReviewEvent, StudySession) theo một định nghĩa có trong `docs/LEARNING_ENGINE.md` §9. Không có số minh họa, không có phần trăm thành thạo tùy ý.

## Luật cứng
1. Mỗi chỉ số là một hàm thuần trong `src/domain/metrics/`, nhận sự kiện + `now` + `timezone`, có unit test với fixture.
2. Mỗi chỉ số trên UI có nút (i) hiển thị định nghĩa, lấy từ cùng một nguồn với code (ví dụ `METRIC_DEFINITIONS`).
3. N < 20 thì hiển thị "chưa đủ dữ liệu", không hiển thị %.
4. Tách bạch: "đã gặp" và "ghi nhớ tốt"; `recognition` và `writing`; kết quả luyện tập và kết quả đánh giá chưa gặp.
5. Độ bao phủ đề cương chỉ tính trên `CurriculumVersion` đã import. Không có thì hiển thị "Chưa có dữ liệu đề cương".
6. Ngưỡng phase gate và mastery là quy tắc sản phẩm. Hiển thị kèm nhãn "Quy tắc của ứng dụng".
7. Dự báo dùng tốc độ thực (4 tuần gần nhất), có khoảng ước tính, câu chữ thận trọng. Không bao giờ nói "bạn sẽ đạt HSK 5".
8. Chậm tiến độ thì đưa 3 lựa chọn kèm hệ quả bằng số. Người học chọn; chấp nhận thì tạo StudyPlan version mới. Không tự đổi mục tiêu.
9. Thời gian học = `activeSeconds` (có tương tác), không tính thời gian mở tab.

## Test tối thiểu
- DB rỗng: mọi chỉ số ở trạng thái "chưa có dữ liệu" (không có 0% giả).
- Fixture có lần ôn trễ: retention chỉ đếm event có `elapsed_days ≥ 1` và `before.state = Review`.
- Ranh giới tuần/ngày theo timezone.
- Recognition stable + writing unseen → hai số khác nhau trên dashboard.

## Red flags
- `Math.round(correct / total * 100)` mà không kiểm N và không có định nghĩa.
- Số tiến trình tăng khi chỉ mở app hoặc mở bài.
- Thanh "Mức thành thạo HSK 2: 45%" không có công thức.

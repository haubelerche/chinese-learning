---
name: curriculum-sources
description: Use when importing or referencing HSK word lists, character lists, grammar syllabi, exam structure, level counts, dictionary or stroke data, or any external dataset, and when editing content/sources.json, CurriculumVersion, CurriculumItem, or parsers in scripts/
---

# Nguồn giáo trình và phiên bản HSK

## Tổng quan
Mọi dữ kiện "chính thức" (cấp độ, danh mục, số lượng, cấu trúc đề) phải truy được về một `ContentSource` có URL, phiên bản, ngày kiểm tra và trạng thái xác minh. Đặc tả: `docs/CURRICULUM_AND_SOURCES.md`.

## Quy trình xác minh một nguồn
1. Mở trực tiếp trang nguồn (web-fetch) trong phiên hiện tại. Không dựa vào trí nhớ của model.
2. Ghi vào `content/sources.json`: `url`, `version` (đúng chữ trên trang), `checkedAt` (hôm nay), `license`, `notes` (đã thấy gì, còn thiếu gì).
3. Tải file gốc vào `content/raw/<sourceId>/` và ghi `sha256`. Không sửa tay file gốc.
4. Viết parser `scripts/parsers/<sourceId>.ts`, xuất ra `content/curricula/<versionId>/`.
5. `npm run content:validate`; đọc báo cáo độ phủ.
6. Chỉ đặt `verified` khi đã đối chiếu **toàn bộ**. Đối chiếu một phần thì đặt `partially_verified` và ghi rõ phần nào.

## Luật cứng
- Không hard-code số từ/chữ theo cấp, số cấp, hay cấu trúc đề, kể cả trong test. Số đếm được tính từ dữ liệu đã import.
- Mỗi phiên bản HSK là một `CurriculumVersion` riêng. Không gộp, không "bổ sung cho đủ" bằng danh sách của version khác.
- Tách `isNewAtLevel` (từ mới cấp N) và tích lũy (`level ≤ N`).
- Thiếu dữ liệu thì UI hiển thị phạm vi thật ("đã có X/Y" hoặc "chưa nhập"). Không ghi "giáo trình HSK đầy đủ".
- Ghi giấy phép. Dữ liệu CC BY-SA (CC-CEDICT) phải ghi công trong màn hình Nguồn dữ liệu.
- Không trang web nào truy cập được thì để `unverified` và báo người dùng; không bịa URL hay phiên bản.

## Lỗi thường gặp
- Lấy danh sách HSK từ blog/GitHub tổng hợp rồi gắn nhãn chính thức. Đúng là: ghi nó là nguồn riêng, `unverified`, và nói rõ đây là bản tổng hợp.
- Viết test kiểu `expect(hsk1.length).toBe(<số nhớ được>)`. Đúng là so với số dòng của file raw đã commit.
- Gán CurriculumItem cho nội dung học chỉ vì "chắc là HSK 1".

## Red flags
- "Mình nhớ HSK X có N từ".
- `verificationStatus: "verified"` mà `notes` trống.
- Một parser đọc file từ hai version khác nhau.

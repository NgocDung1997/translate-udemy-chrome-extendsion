---
id: T001
title: Khảo sát và ghi lại API phụ đề của Udemy
status: done
assignee: human
owner: claude
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-1--khảo-sát-cách-udemy-lưu-phụ-đề
files:
  - docs/udemy-api-notes.md
depends_on: []
---

## Mục tiêu

Xác nhận bằng tài khoản thật các URL Udemy dùng để lấy courseId, danh sách phụ đề của một bài và file .vtt. Mọi task gọi Udemy đều dựa vào kết quả này.

## Tiêu chí hoàn thành

- [x] `docs/udemy-api-notes.md` có: URL lấy courseId từ slug, URL lấy captions của một bài, ví dụ JSON trả về (đã xoá thông tin cá nhân), tên miền của file .vtt, 10 dòng đầu file .vtt tiếng Anh
- [x] Ghi rõ bài mẫu có phụ đề `en_US` loại `manual` hay `auto`

## Kiểm thử tay (người dùng làm, nếu có UI)

1. Mở bài mẫu Power BI trong Chrome đã đăng nhập Udemy
2. F12 → Network → lọc `captions` và `.vtt` → F5
3. Copy URL + JSON vào docs/udemy-api-notes.md (hoặc dán cho Claude trong chat để Claude ghi giúp)

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 claude: người dùng đăng nhập Udemy trong trình duyệt tích hợp; Claude gọi API và ghi kết quả vào docs/udemy-api-notes.md. Bài mẫu có en_US loại manual. Xác nhận đủ 3 endpoint + định dạng VTT + cấu trúc trình phát.

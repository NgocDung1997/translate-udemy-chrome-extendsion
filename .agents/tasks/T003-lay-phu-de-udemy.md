---
id: T003
title: Lấy phụ đề tiếng Anh của bài đang xem
status: review
assignee: impl
owner: impl
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-3--lấy-phụ-đề-tiếng-anh-của-bài-đang-xem
files:
  - extension/src/udemy-api.js
  - extension/src/content.js
  - extension/src/background.js
  - extension/test/udemy-api.test.js
depends_on: [T001, T002]
---

## Mục tiêu

Từ URL bài học lấy được nội dung .vtt tiếng Anh; chạy lại khi chuyển bài (SPA). Chỉ dùng URL ghi trong docs/udemy-api-notes.md.

## Tiêu chí hoàn thành

- [x] Hàm tách slug + lectureId từ pathname có unit test
- [x] Chọn phụ đề theo ưu tiên en_US manual → en_* manual → en_* auto, có unit test với JSON mẫu
- [x] Không có phụ đề tiếng Anh → trả lỗi rõ ràng, không crash
- [x] Chuyển bài → tự lấy lại phụ đề

## Kiểm thử tay (người dùng làm, nếu có UI)

1. Mở bài mẫu → Console in 5 dòng phụ đề đầu
2. Bấm sang bài kế → Console in phụ đề bài mới

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 claude: spec bổ sung từ T001 (xem docs/udemy-api-notes.md mục 2, 4): chọn phụ đề theo `source` (không theo `title`), chỉ `status: 1`; bài `asset_type: Article` → bỏ qua không báo lỗi; URL .vtt có chữ ký hết hạn ~4,5 giờ → không cache URL, không log URL đầy đủ; tách lectureId phải bỏ `#hash` và `?query`.
- 2026-12-03 impl: hoàn thành `udemy-api.js`, `udemy-api.test.js` (4 unit tests pass), tải `.vtt` ở `background.js` và theo dõi SPA URL ở `content.js`. Chuyển sang `review` (chờ người dùng kiểm thử tay trên Udemy).

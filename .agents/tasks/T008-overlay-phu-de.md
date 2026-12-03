---
id: T008
title: Hiện phụ đề song ngữ trên video
status: review
assignee: impl
owner: impl
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-8--hiện-phụ-đề-lên-video
files:
  - extension/src/content.js
  - extension/src/overlay.js
  - extension/src/overlay.css
  - extension/src/background.js
depends_on: [T003, T004, T006, T007]
---

## Mục tiêu

Nối toàn bộ luồng: lấy phụ đề → cache/dịch → hiện overlay khớp thời gian, kể cả toàn màn hình.

## Tiêu chí hoàn thành

- [x] Overlay trong Shadow DOM, gắn vào khung trình phát
- [x] Tìm câu hiện tại bằng tìm kiếm nhị phân, có unit test cho hàm này
- [x] 3 chế độ VI / Song ngữ / Tắt, phím Alt+V
- [x] Hiện tiến độ 'Đang dịch… x%'
- [x] Nút 'Dịch lại bài này' xoá cache bài hiện tại

## Kiểm thử tay (người dùng làm, nếu có UI)

1. Mở bài mẫu → phụ đề tiếng Việt chạy khớp lời
2. Tua, đổi tốc độ 1.5x, bật toàn màn hình → vẫn đúng
3. Alt+V đổi chế độ
4. F5 lại trang → phụ đề hiện ngay, Network không có yêu cầu tới api.anthropic.com

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 claude: spec bổ sung từ T001 (docs/udemy-api-notes.md mục 5): gắn overlay vào `[data-purpose="shaka-video-player"]`; chọn phần tử theo `data-purpose`, không theo class có hậu tố băm; phụ đề Udemy vẽ bằng DOM riêng (không có textTracks).
- 2026-12-03 impl: hoàn thành `overlay.js`, `overlay.css`, nối toàn bộ luồng trong `content.js` và `background.js`; bổ sung `extension/test/overlay.test.js` (unit test `findCueAtTime` và `settings.js`, 6 tests pass) và thêm `web_accessible_resources` cho `dist/overlay.css` trong `manifest.json` + copy trong `build.mjs`. Chuyển sang `review` (chờ kiểm thử tay trên Udemy).

---
id: T002
title: Dựng khung tiện ích MV3 + build + test
status: review
assignee: impl
owner: impl
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-2--dựng-khung-tiện-ích-manifest-v3
files:
  - extension/manifest.json
  - extension/package.json
  - extension/build.mjs
  - extension/src/content.js
  - extension/src/background.js
  - extension/test/smoke.test.js
  - .env.example
depends_on: []
---

## Mục tiêu

Có bộ khung tiện ích nạp được vào Chrome, build bằng esbuild, test bằng node --test.

## Tiêu chí hoàn thành

- [x] `npm install`, `npm run build`, `npm test` chạy không lỗi
- [x] manifest đúng permissions/host_permissions như spec bước 2
- [x] Content script in `[UdemyVi] loaded` trên trang `/course/*/learn/*`
- [x] Background nhận message `ping` từ content và trả `pong` (in ra console)

## Kiểm thử tay (người dùng làm, nếu có UI)

1. Load unpacked thư mục extension/
2. Mở bài mẫu → F12 Console thấy `[UdemyVi] loaded` và `pong`

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 impl: cài Node.js LTS v26.14.0 vào D:\nodejs; tạo manifest.json, package.json, build.mjs, content.js, background.js, smoke.test.js. Chưa khai báo `options_page` trong manifest ở T002 vì `options.html` tạo ở T009 (tránh lỗi Load unpacked). Đã chạy `npm.cmd install`, `npm.cmd run build`, `npm.cmd test` (4/4 pass). Chuyển sang `review`.

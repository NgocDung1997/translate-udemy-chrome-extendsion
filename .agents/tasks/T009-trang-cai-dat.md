---
id: T009
title: Trang cài đặt (options)
status: review
assignee: impl
owner: impl
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-9--trang-cài-đặt
files:
  - extension/src/options.html
  - extension/src/options.js
  - extension/src/settings.js
  - extension/manifest.json
depends_on: [T002]
---

## Mục tiêu

Chỉnh API key, model, chế độ hiển thị, cỡ chữ, vị trí, bật/tắt chủ đề glossary, xem/xoá cache.

## Tiêu chí hoàn thành

- [x] Key lưu ở chrome.storage.local, ô nhập dạng password, không log key
- [x] Nút 'Kiểm tra key' gửi 1 yêu cầu rất ngắn
- [x] Đổi cài đặt → content script nhận qua chrome.storage.onChanged
- [x] Giao diện tiếng Việt

## Kiểm thử tay (người dùng làm, nếu có UI)

1. Nhập key → Kiểm tra key báo OK
2. Đổi cỡ chữ → phụ đề trên Udemy đổi ngay

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 impl: hoàn thành `settings.js`, `options.html`, `options.js`, cập nhật `manifest.json` (`options_page: "dist/options.html"`) và `build.mjs` (bundle `options.js`, copy `options.html`). Giao diện tiếng Việt đầy đủ: API key (password + Hiện/Ẩn + Kiểm tra key), chọn model, chế độ hiển thị, cỡ chữ/vị trí có xem trước và áp dụng tức thì qua `chrome.storage.onChanged`, bật/tắt glossary, xem/xóa cache IndexedDB. Chuyển sang `review` (chờ kiểm thử tay).

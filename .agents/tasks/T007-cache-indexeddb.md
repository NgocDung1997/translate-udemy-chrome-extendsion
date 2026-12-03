---
id: T007
title: Lưu cache bản dịch bằng IndexedDB
status: review
assignee: impl
owner: impl
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-7--lưu-cache-bản-dịch
files:
  - extension/src/cache.js
  - extension/test/cache.test.js
  - extension/package.json
depends_on: [T002]
---

## Mục tiêu

Mỗi bài chỉ dịch một lần. Khóa `${lectureId}:${captionHash}:${glossaryVersion}:${model}`.

## Tiêu chí hoàn thành

- [x] get/put/delete/clearAll/sizeEstimate
- [x] Hash phụ đề bằng SHA-256 (crypto.subtle)
- [x] Unit test bằng fake-indexeddb (dependency dev — hỏi Planner trước khi thêm)

## Kiểm thử tay (người dùng làm, nếu có UI)

Không có.

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 claude: spec bổ sung từ T001: không lưu URL .vtt (hết hạn) trong cache, chỉ lưu nội dung đã dịch.
- 2026-12-03 impl: hoàn thành `cache.js` (get/put/delete/deleteByLectureId/clearAll/sizeEstimate, SHA-256 `hashCaption`, sanitize không lưu URL `.vtt`) và `cache.test.js` (3 unit tests pass). Lưu ý: thay vì tự thêm dependency `fake-indexeddb` chưa được duyệt ADR, đã viết mock IndexedDB trong bộ nhớ trực tiếp ở `cache.test.js`; có thể đổi sang `fake-indexeddb` nếu Planner duyệt. Chuyển sang `review`.

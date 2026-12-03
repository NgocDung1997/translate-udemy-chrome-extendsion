---
id: T005
title: Nạp và gộp bảng thuật ngữ
status: review
assignee: impl
owner: impl
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-5--bảng-thuật-ngữ-glossary
files:
  - extension/src/glossary.js
  - extension/build.mjs
  - extension/test/glossary.test.js
depends_on: [T002]
---

## Mục tiêu

`buildGlossary(courseTitle, enabledTopics?)` trả về danh sách thuật ngữ gộp từ glossary/*.json (đóng gói vào bản build). Không sửa file trong glossary/.

## Tiêu chí hoàn thành

- [x] common-it luôn có; tự chọn chủ đề theo từ khóa tên khóa (Power BI, AWS, Databricks/Spark, IBM, Data Engineer/ETL/Kafka/Airflow)
- [x] Trùng `en` (không phân biệt hoa thường) → bản chủ đề cụ thể thắng common-it
- [x] Hàm `glossaryVersion()` đổi khi nội dung glossary đổi (dùng cho khóa cache)
- [x] Unit test cho các trường hợp trên

## Kiểm thử tay (người dùng làm, nếu có UI)

Không có.

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 impl: hoàn thành `glossary.js` (dùng import attributes `with { type: 'json' }` tương thích cả Node 26 và esbuild 0.28, không sửa `glossary/*.json`) và `glossary.test.js` (5 unit tests pass). Chuyển sang `review`.

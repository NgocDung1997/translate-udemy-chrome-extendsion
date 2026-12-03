---
id: T006
title: Dịch danh sách câu bằng Claude
status: review
assignee: impl
owner: impl
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-6--dịch-bằng-claude
files:
  - extension/src/translator.js
  - extension/src/prompts.js
  - extension/test/translator.test.js
  - extension/scripts/try-translate.mjs
  - extension/package.json
depends_on: [T004, T005]
---

## Mục tiêu

`translateCues({cues, glossary, courseTitle, lectureTitle, model, apiKey, onProgress})` → `[{id, vi}]` đủ mọi id. Prompt viết trong prompts.js theo đúng các ý ở spec bước 6.

## Tiêu chí hoàn thành

- [x] Dùng @anthropic-ai/sdk, structured outputs (`output_config.format` JSON schema), streaming + finalMessage
- [x] Chia nhóm ~120 câu, kèm 5 câu cuối nhóm trước làm ngữ cảnh
- [x] Thiếu id → gọi lại riêng phần thiếu (tối đa 2 lần)
- [x] Lỗi 401 / hết credit / mạng có thông báo tiếng Việt rõ ràng
- [x] Unit test mock client: chia nhóm, ghép kết quả, thiếu id, lỗi 401. KHÔNG gọi API thật trong test
- [x] Có script `npm run try-translate` dịch test/fixtures/sample.vtt với ANTHROPIC_API_KEY từ môi trường, CHỈ chạy khi người dùng đồng ý

## Kiểm thử tay (người dùng làm, nếu có UI)

1. Người dùng chạy `npm run try-translate` một lần, dán kết quả cho Claude để chấm chất lượng dịch

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 impl: hoàn thành `prompts.js`, `translator.js`, `translator.test.js` (6 unit tests mock client pass, không gọi API thật), và `scripts/try-translate.mjs` (CHƯA chạy gọi API thật — chờ người dùng tự chạy khi đồng ý). Chuyển sang `review`.

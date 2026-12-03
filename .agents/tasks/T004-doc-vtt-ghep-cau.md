---
id: T004
title: Đọc file VTT và ghép thành câu
status: review
assignee: impl
owner: impl
created: 2026-12-03
spec: docs/KE-HOACH-STEP-BY-STEP.md#bước-4--đọc-file-vtt-và-ghép-thành-câu-hoàn-chỉnh
files:
  - extension/src/vtt.js
  - extension/test/vtt.test.js
  - extension/test/fixtures/sample.vtt
depends_on: [T002]
---

## Mục tiêu

Hàm thuần `parseVtt(text)` → cues và `mergeSentences(cues)` → `[{id,start,end,en}]` theo câu.

## Tiêu chí hoàn thành

- [x] Đọc đúng mốc thời gian hh:mm:ss.mmm và mm:ss.mmm
- [x] Bỏ thẻ <c>, <i>, dòng trống, số thứ tự cue
- [x] Ghép tới dấu . ? ! hoặc > 8 giây; id đánh từ 1
- [x] Unit test ≥ 6 trường hợp, gồm file mẫu trong fixtures

## Kiểm thử tay (người dùng làm, nếu có UI)

Không có.

## Câu hỏi

## Trả lời

## Ghi chú / tiến độ

- 2026-12-03 claude: tạo task.
- 2026-12-03 claude: spec bổ sung từ T001 (docs/udemy-api-notes.md mục 4): thời gian chủ yếu dạng `mm:ss.mmm`; có dòng số thứ tự cue bắt đầu từ 0 (phụ đề auto thì không có); có thẻ `<v Instructor>…</v>`; fixture phải tự viết giả lập, không chép phụ đề thật.
- 2026-12-03 impl: hoàn thành `vtt.js`, `vtt.test.js` (7 unit tests pass), và `test/fixtures/sample.vtt` giả lập theo đúng định dạng Udemy. Chuyển sang `review`.

# Kiến trúc

Sơ đồ tổng quan và cấu trúc thư mục đầy đủ: [KE-HOACH-STEP-BY-STEP.md › Tổng quan kiến trúc](KE-HOACH-STEP-BY-STEP.md#tổng-quan-kiến-trúc).
Lý do chọn công nghệ: [ADR-001](../.agents/decisions/ADR-001-chrome-extension-mv3-plain-js.md).

## Module và trách nhiệm

| Module (`extension/src/`) | Chạy ở | Trách nhiệm | Task |
|---|---|---|---|
| `content.js` | trang Udemy | theo dõi URL, tìm `<video>`, nhận phụ đề, điều khiển overlay | T002, T003, T008 |
| `udemy-api.js` | trang Udemy | **nơi duy nhất** gọi API Udemy (courseId, captions) | T003 |
| `overlay.js`, `overlay.css` | trang Udemy | vẽ phụ đề trong Shadow DOM, tìm câu theo thời gian | T008 |
| `background.js` | service worker | nhận message, tải .vtt, điều phối cache + dịch | T002, T003, T008 |
| `vtt.js` | dùng chung | đọc VTT, ghép câu (hàm thuần) | T004 |
| `glossary.js` | service worker | nạp + gộp glossary, `glossaryVersion()` | T005 |
| `translator.js`, `prompts.js` | service worker | **nơi duy nhất** gọi Claude | T006 |
| `cache.js` | service worker | IndexedDB | T007 |
| `settings.js`, `options.*` | options page | cài đặt người dùng | T009 |

## Luồng một bài học

```
URL đổi ─► content: udemy-api lấy captions ─► message {type:"LOAD_LECTURE", captionUrl, ...}
        ─► background: tải .vtt ─► vtt.parse + merge ─► cache.get?
              ├─ có  ─► trả cues
              └─ chưa ─► translator (glossary) ─► cache.put ─► trả cues (gửi tiến độ trong lúc dịch)
        ─► content: overlay hiện câu theo video.currentTime
```

## Dữ liệu

- Câu (cue): `{ id: number, start: number (giây), end: number, en: string, vi?: string }`
- Khóa cache: `${lectureId}:${captionHash}:${glossaryVersion}:${model}`
- Glossary: xem [README.md › Cách viết một thuật ngữ](../README.md#cách-viết-một-thuật-ngữ).

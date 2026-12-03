# AGENTS.md — Udemy Dịch Song Ngữ

> Hướng dẫn chung cho MỌI AI agent làm việc trong thư mục này (Claude Code, Codex, Gemini, Cursor…).
> File riêng của từng AI (CLAUDE.md…) chỉ trỏ về đây. Sửa quy ước thì sửa ở đây.
> Người dùng là người Việt, không giỏi tiếng Anh: **mọi ghi chú, task, handoff, review viết bằng tiếng Việt.**

## 1. Project là gì

Tiện ích Chrome (Manifest V3) chạy trên trang học Udemy. Tiện ích lấy phụ đề tiếng Anh gốc của bài đang xem,
dịch sang tiếng Việt bằng Claude API theo **bảng thuật ngữ** (giữ nguyên từ chuyên ngành Data Engineering,
Power BI, AWS, Databricks, IBM), rồi hiện phụ đề song ngữ trên video. Chỉ dùng cho việc học cá nhân.

- Kế hoạch đầy đủ, chia theo bước: [docs/KE-HOACH-STEP-BY-STEP.md](docs/KE-HOACH-STEP-BY-STEP.md). **Đây là spec.**
- Kiến trúc: [docs/architecture.md](docs/architecture.md). Quy ước code: [docs/conventions.md](docs/conventions.md).

## 2. Stack

| Thành phần | Phiên bản | Vai trò |
|---|---|---|
| Chrome Extension | Manifest V3 | content script + service worker + options + side panel |
| JavaScript | ES2022, ES modules, JSDoc (không dùng TypeScript) | toàn bộ mã nguồn |
| Node.js | LTS ≥ 20 | build và test (không chạy trong tiện ích) |
| esbuild | mới nhất | gói `src/` → `dist/` |
| `@anthropic-ai/sdk` | mới nhất | gọi Claude từ service worker (`dangerouslyAllowBrowser: true`) |
| `node:test` | có sẵn trong Node | unit test cho các module thuần (vtt, glossary, translator…) |

Quyết định công nghệ: [.agents/decisions/ADR-001-chrome-extension-mv3-plain-js.md](.agents/decisions/ADR-001-chrome-extension-mv3-plain-js.md).

## 3. Bản đồ thư mục

```
Translate Udemy/
├── AGENTS.md / CLAUDE.md      luật chung cho AI
├── README.md                  giới thiệu cho người dùng
├── docs/                      kế hoạch (spec), kiến trúc, quy ước, ghi chú API Udemy
├── glossary/                  bảng thuật ngữ JSON theo chủ đề (Planner quản lý)
├── extension/                 MÃ NGUỒN tiện ích (Implementer làm việc ở đây)
│   ├── manifest.json
│   ├── src/                   content.js, background.js, udemy-api.js, vtt.js, translator.js, cache.js…
│   ├── test/                  *.test.js chạy bằng node --test
│   └── dist/                  bản build, KHÔNG sửa tay
└── .agents/                   bàn giao việc giữa các AI (task, handoff, review, ADR)
```

## 4. Chạy & kiểm tra

```powershell
cd extension
npm install
npm run build      # esbuild: src/ → dist/
npm test           # node --test test/
```

Cách biết "đã chạy đúng":
1. `npm run build` và `npm test` không lỗi.
2. **Kiểm thử tay trong Chrome (chỉ người dùng làm được):** `chrome://extensions` → Developer mode → Load unpacked
   → chọn `extension/`. Mở bài mẫu
   `https://www.udemy.com/course/70-778-analyzing-and-visualizing-data-with-power-bi/learn/lecture/28208130`,
   mở F12 → Console xem log có tiền tố `[UdemyVi]`.
   AI **không** tự mở được Udemy đã đăng nhập, nên mỗi task có phần UI phải ghi **các bước kiểm thử tay** để người dùng làm.

## 5. Quy ước

- Tên file `kebab-case.js`, mỗi module một trách nhiệm (xem bản đồ trong docs/architecture.md).
- Mọi `console.log` có tiền tố `[UdemyVi]`.
- Gọi Udemy chỉ nằm trong `udemy-api.js`. Gọi Claude chỉ nằm trong `translator.js`. Tìm thẻ `<video>`/trình phát chỉ nằm ở đầu `content.js`.
- Model mặc định `claude-opus-5-5`, cho chọn `claude-sonnet-5-5`, `claude-haiku-5-5`. Không dùng ID model khác hay thêm hậu tố ngày.
- Chi tiết: [docs/conventions.md](docs/conventions.md).

## 6. Giới hạn & bẫy hay gặp

- **API Udemy chưa được xác nhận:** chỉ dùng URL đã ghi trong `docs/udemy-api-notes.md` (task T001). Chưa có file đó thì không đoán.
- Udemy là SPA: chuyển bài không tải lại trang, phải theo dõi URL thay đổi.
- File `.vtt` nằm trên `*.udemycdn.com`. Tải từ service worker, không tải từ content script (bị CORS).
- Service worker MV3 bị tắt khi rảnh: không giữ trạng thái trong biến toàn cục, lưu vào storage/IndexedDB.
- **Gọi Claude API tốn tiền thật của người dùng.** Test tự động phải mock client. Gọi API thật chỉ khi task cho phép, tối đa 1 bài ngắn.
- Không tải video, không thu thập dữ liệu Udemy ngoài phiên đăng nhập của người dùng, không chia sẻ phụ đề ra ngoài.

## 7. Luật làm việc nhóm giữa hai agent

### 7.1 Vai trò

| Vai trò | Agent | Giá trị `owner`/`assignee` | Được làm | Không làm |
|---|---|---|---|---|
| **Planner / Reviewer** | Claude Code | `claude` | Viết/sửa spec (`docs/`), `glossary/`, tạo task, trả lời câu hỏi, review, chốt `done`, viết ADR | Không viết code trong `extension/src/` (trừ khi người dùng bảo) |
| **Implementer** | agent triển khai (Codex / Gemini / Cursor…) | `impl` | Viết code + test trong `extension/`, tự build/test, viết handoff | Không tự sửa spec, glossary, ADR đã chốt; không tự tạo task mới ngoài backlog |
| **Người dùng** | bạn | `human` | Chuyển lời giữa hai agent, kiểm thử tay trong Chrome, duyệt chi phí | — |

Hai agent **không đọc được chat của nhau**. Mọi giao tiếp đi qua file trong `.agents/`.
Người dùng chỉ cần nói với agent kia: *"Đọc AGENTS.md rồi làm task tiếp theo được giao cho bạn"*.

### 7.2 Khi bắt đầu một phiên (cả hai agent)

1. Đọc file này, rồi [.agents/README.md](.agents/README.md).
2. Đọc handoff **mới nhất gửi cho mình** trong `.agents/handoff/` (`to: impl`, `to: claude` hoặc `to: any`).
3. Xem các task trong `.agents/tasks/`: task nào `in_progress` hoặc `changes_requested` của mình thì làm tiếp trước.

### 7.3 Luồng giao việc

```
Planner tạo task (status: todo, assignee: impl, có tiêu chí hoàn thành)
   │
Implementer nhận: owner: impl, status: in_progress
   │   ├─ thiếu thông tin → ghi "## Câu hỏi" trong task, status: blocked, handoff to: claude
   │   │                     Planner trả lời trong task → status: in_progress
   │   ▼
Implementer xong: build + test pass → status: review, handoff to: claude
   │
Planner review → .agents/reviews/T00x_review_claude.md
   ├─ approve           → status: done   (có phần UI → done sau khi người dùng kiểm thử tay OK)
   └─ changes_requested → status: in_progress, Implementer sửa theo danh sách
```

### 7.4 Luật cho Implementer

1. **Mỗi lần một task.** Lấy task `todo` có `assignee: impl` với ID nhỏ nhất mà mọi task trong `depends_on` đã `done`.
2. Ghi `owner: impl` + `status: in_progress` **trước** khi sửa code.
3. Chỉ sửa các file trong `files:` của task. Cần sửa thêm file nào thì ghi vào mục tiến độ của task và lý do.
4. **Không đoán spec.** Gặp chỗ mơ hồ (API Udemy, cách hiển thị, prompt dịch, chi phí) thì hỏi qua task (`blocked`), không tự chọn.
   Chi tiết nhỏ thuần kỹ thuật (tên biến, cấu trúc hàm) thì tự quyết và ghi trong handoff.
5. Thêm dependency npm mới → hỏi trước (mục Câu hỏi). Planner chấp nhận thì ghi ADR.
6. Xong task: `npm run build` + `npm test` pass; tick các tiêu chí hoàn thành; ghi **các bước kiểm thử tay** nếu có UI;
   đổi `status: review`; viết handoff `to: claude`. Ghi sự thật: chưa chạy được gì thì ghi "CHƯA".
7. Muốn sửa glossary/spec → đề xuất trong handoff, để Planner sửa.

### 7.5 Luật cho Planner (Claude)

1. Tạo task bằng `/new-task`, tách từ spec. Mỗi task làm được trong một phiên, có tiêu chí **kiểm tra được** và `files:` rõ.
2. Trả lời câu hỏi ngay trong file task (mục `## Trả lời`), cập nhật spec nếu cần, đổi lại `status: in_progress`.
3. Review bằng subagent `reviewer`, kiểm tra thêm chất lượng dịch bằng subagent `translation-checker` cho các task về dịch.
4. Chỉ Planner được đổi `status: done`. Task có UI phải có kết quả kiểm thử tay của người dùng ghi trong task.
5. Đổi spec sau khi task đã giao → ghi dòng `YYYY-MM-DD claude: spec đổi …` vào task bị ảnh hưởng.

### 7.6 Chung

- **Secrets:** không bao giờ đọc, in ra hay ghi vào code: `.env`, `.env.local`, `*.pem`, `*.key`, API key của Claude.
  Key thật chỉ nhập ở trang cài đặt tiện ích (`chrome.storage.local`). Cần biến môi trường cho script thử thì xem `.env.example`.
- **Git:** project chưa dùng git, đừng `git init`. Không hoàn tác được, nên báo người dùng trước khi sửa lớn hoặc xoá file, và ghi rõ đã sửa gì trong handoff.
- **Quyết định lớn** (đổi kiến trúc, thêm dependency, đổi định dạng cache/glossary) → ADR mới trong `.agents/decisions/`.

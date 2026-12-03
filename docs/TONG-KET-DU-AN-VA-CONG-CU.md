# Tổng kết dự án & Tài liệu công cụ — Udemy Dịch Song Ngữ (MVP Giai đoạn 1)

> Tài liệu này tổng hợp toàn bộ mã nguồn đã triển khai cho **Giai đoạn 1 (MVP: T002–T009)**, danh sách đầy đủ các công cụ **có sẵn trên máy** và **đã cài thêm vào ổ `D:`**, cùng hướng dẫn nạp vào Chrome để sử dụng hằng ngày.

---

## 1. Tóm tắt những gì đã làm trong dự án

Toàn bộ luồng lõi của tiện ích Chrome **Udemy Dịch Song Ngữ** (Manifest V3) đã được xây dựng hoàn chỉnh, đóng gói thành công (`npm.cmd run build`) và vượt qua toàn bộ **37/37 unit test** (`npm.cmd test`, không gọi API thật).

### Kiến trúc & bản đồ file đã tạo trong `extension/`

| Task | Module / File | Chức năng chính | Trạng thái |
|---|---|---|---|
| **T002** | `manifest.json`, `package.json`, `build.mjs`, `test/smoke.test.js` | Khung Chrome Extension MV3, cấu hình quyền (`storage`, `unlimitedStorage`, `sidePanel`, `host_permissions`), script đóng gói `esbuild` (`src/` → `dist/`), kiểm tra `PING`/`pong`. | Sẵn sàng review |
| **T003** | `src/udemy-api.js`, `test/udemy-api.test.js` | Tách `courseSlug` và `lectureId` (bỏ `#hash`, `?query`), gọi API Udemy bằng cookie đăng nhập sẵn (`credentials: 'include'`), chọn phụ đề ưu tiên `en_US manual → en_* manual → en_* auto` (chỉ lấy `status: 1`), bỏ qua bài `Article`, tự chạy lại khi chuyển bài trên Udemy SPA. | Sẵn sàng review |
| **T004** | `src/vtt.js`, `test/vtt.test.js`, `test/fixtures/sample.vtt` | Đọc file WebVTT (`mm:ss.mmm` và `hh:mm:ss.mmm`, hỗ trợ có/không có số thứ tự cue), lọc thẻ `<v>`, `<c>`, `<i>`, `<b>`, giải mã HTML entity, ghép các cue liền nhau thành câu hoàn chỉnh (ngắt tại `. ? !` hoặc `> 8 giây`), đánh `id` từ 1. | Sẵn sàng review |
| **T005** | `src/glossary.js`, `test/glossary.test.js` | Nạp và đóng gói 6 bảng thuật ngữ trong `glossary/*.json` (`common-it`, `power-bi`, `data-engineering`, `aws`, `databricks`, `ibm`). `common-it` luôn bật; tự nhận diện chủ đề theo tên khóa học; khi trùng từ (không phân biệt hoa thường) thì bảng chuyên ngành ghi đè `common-it`; sinh `glossaryVersion()` cho khóa cache. | Sẵn sàng review |
| **T006** | `src/prompts.js`, `src/translator.js`, `test/translator.test.js`, `scripts/try-translate.mjs` | Hỗ trợ **Google Gemini (mặc định: `gemini-4-hydrogen`, kèm `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.8-flash`, `gemini-3.5-flash-lite`, và tải danh sách model thật từ key)** bằng `fetch` thuần + `responseSchema` OpenAPI, đồng thời giữ tùy chọn **Anthropic Claude (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`)** bằng `@anthropic-ai/sdk` (streaming + prompt caching + `output_config.format`). Tự chia nhóm ~120 câu kèm 5 câu cuối nhóm trước làm ngữ cảnh, tự dịch bù tối đa 2 lần nếu thiếu `id`, trả lỗi tiếng Việt rõ ràng. | Sẵn sàng review |
| **T007** | `src/cache.js`, `test/cache.test.js` | Lưu bản dịch vào **IndexedDB** theo khóa `${lectureId}:${captionHash}:${glossaryVersion}:${model}` với `captionHash` là SHA-256 (`crypto.subtle`). Đảm bảo **không lưu URL `.vtt`** có chữ ký hết hạn. Hỗ trợ `get`, `put`, `delete`, `deleteByLectureId`, `clearAll`, `sizeEstimate`. | Sẵn sàng review |
| **T008** | `src/overlay.js`, `src/overlay.css`, `src/content.js`, `src/background.js`, `test/overlay.test.js` | Vẽ phụ đề trong **Shadow DOM** gắn trực tiếp vào `[data-purpose="shaka-video-player"]` (hiển thị được cả khi toàn màn hình). Đồng bộ lời thoại theo `video.currentTime` bằng tìm kiếm nhị phân $O(\log n)$. Có 3 chế độ **Song ngữ / Chỉ VI / Tắt** (phím `Alt+V`), tiến độ `Đang dịch… x%`, nút **Dịch lại bài này** và **Cài đặt**. | Sẵn sàng review |
| **T009** | `src/settings.js`, `src/options.html`, `src/options.js` | Trang cài đặt tiếng Việt: chọn nhà cung cấp AI (**Gemini mặc định / Claude tùy chọn**), lưu riêng `geminiApiKey` và `claudeApiKey` trong `chrome.storage.local` (ô mật khẩu, có nút Hiện/Ẩn, không log), nút **Kiểm tra key**, chọn model theo nhà cung cấp, chỉnh chế độ/cỡ chữ/vị trí có khung xem trước và cập nhật tức thì sang tab Udemy qua `chrome.storage.onChanged`, bật/tắt bảng thuật ngữ, xem và xóa cache. | Sẵn sàng review |

### Kết quả build & kiểm thử tự động

- **Build (`extension/dist/`):**
  - `dist/content.js` (`22.9 KB`) + `dist/content.js.map`
  - `dist/options.js` (`16.6 KB`) + `dist/options.js.map`
  - `dist/background.js` (`1.2 MB`, đã gom `@anthropic-ai/sdk` và 6 bảng thuật ngữ JSON) + `dist/background.js.map`
  - `dist/options.html` và `dist/overlay.css`
- **Unit test:** `37/37` bài kiểm thử đạt (8 suites: `smoke`, `udemy-api`, `vtt`, `glossary`, `translator`, `cache`, `overlay`, `settings`).

---

## 2. Tài liệu các công cụ (Tool) cần cho dự án

### A. Công cụ đã có sẵn trên máy của bạn

| Công cụ | Vị trí / Phiên bản phát hiện | Vai trò trong dự án |
|---|---|---|
| **Google Chrome** | `C:\Program Files\Google\Chrome\Application\chrome.exe` | Chạy và kiểm thử tiện ích ở chế độ **Developer mode → Load unpacked**, mở trang học Udemy và DevTools (`F12`). |
| **Microsoft Edge** | `C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe` | Trình duyệt nhân Chromium dự phòng (có thể nạp cùng tiện ích MV3 này tại `edge://extensions`). |
| **Visual Studio Code** | `D:\VisualStudioCode\bin\code.cmd` | Soạn thảo mã nguồn JS/HTML/CSS và xem bảng thuật ngữ `glossary/*.json`. |
| **Cursor** | `D:\Cursor\cursor\resources\app\bin` | Trình soạn thảo mã nguồn có AI (nếu cần dùng thêm). |
| **Git** | `C:\Program Files\Git\cmd` (`2.51.0.windows.2`) | Sẵn có trên máy (lưu ý: dự án hiện chưa dùng git theo quy ước trong `AGENTS.md`). |
| **Windows PowerShell & winget** | Có sẵn trong Windows | Chạy lệnh build, test và quản lý gói phần mềm. |

### B. Công cụ đã cài thêm mới (toàn bộ đặt trong ổ `D:`)

| Công cụ / Gói | Vị trí cài đặt | Phiên bản | Vai trò |
|---|---|---|---|
| **Node.js (LTS)** | `D:\nodejs\node.exe` | `v26.14.0` (xác thực SHA256 từ `nodejs.org`) | Môi trường chạy công cụ build (`esbuild`), chạy unit test có sẵn (`node:test`) và script `try-translate`. Không chạy bên trong trình duyệt. |
| **npm** | `D:\nodejs\npm.cmd` | `11.21.3` | Trình quản lý thư viện JavaScript cho thư mục `extension/`. |
| **Thư mục cache & global của npm** | `D:\nodejs\npm-cache` và `D:\nodejs\npm-global` | — | Đã cấu hình sẵn để mọi bộ nhớ đệm và gói cài toàn cục của npm nằm gọn trên ổ `D:`, không chiếm dung lượng ổ `C:`. |
| **Biến môi trường User `PATH`** | Đã thêm `D:\nodejs` và `D:\nodejs\npm-global` | — | Cho phép gõ `node` / `npm.cmd` từ bất kỳ cửa sổ terminal mới nào. |
| **`@anthropic-ai/sdk`** *(dependency dự án)* | `e:\Study\Tiếng Anh\Translate Udemy\extension\node_modules` | `^1.16.0` | Thư viện chính thức của Anthropic để gọi Claude API (streaming + structured outputs) từ service worker. |
| **`esbuild`** *(devDependency dự án)* | `e:\Study\Tiếng Anh\Translate Udemy\extension\node_modules` | `^0.28.2` | Trình đóng gói mã nguồn `src/` và thư viện SDK thành các file chạy được trong Chrome tại `dist/`. |
| **`node:test`** *(tích hợp sẵn trong Node)* | Có sẵn trong Node.js `v26.14.0` | Built-in | Chạy bộ unit test trong `extension/test/` mà không cần cài thêm Jest/Vitest. |

### Lưu ý quan trọng khi chạy lệnh trên PowerShell Windows

Máy hiện bật chính sách bảo mật PowerShell mặc định (chặn file `.ps1`), nên khi gõ `npm` trong PowerShell sẽ gặp lỗi `npm.ps1 cannot be loaded`. Bạn có 2 cách dùng rất đơn giản:

1. **Cách nhanh (không cần đổi cấu hình máy):** luôn dùng `npm.cmd` thay cho `npm`:
   ```powershell
   cd "e:\Study\Tiếng Anh\Translate Udemy\extension"
   npm.cmd run build
   npm.cmd test
   ```
2. **Cách lâu dài (nếu muốn gõ `npm` ngắn gọn):** chạy 1 lần duy nhất trong PowerShell:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```

---

## 3. Hướng dẫn cài vào Chrome và kiểm thử tay

Vì AI không thể tự đăng nhập tài khoản Udemy của bạn, bạn hãy thực hiện các bước sau để sử dụng và kiểm thử:

1. **Nạp tiện ích vào Chrome:**
   - Mở `chrome://extensions` → bật **Developer mode** (góc trên bên phải).
   - Bấm **Load unpacked** → chọn đúng thư mục `e:\Study\Tiếng Anh\Translate Udemy\extension`.
   - Nếu sau này sửa code và chạy lại `npm.cmd run build`, chỉ cần bấm nút **Reload (↻)** trên thẻ tiện ích ở `chrome://extensions`.
2. **Nhập API key (Gemini mặc định hoặc Claude):**
   - Tại thẻ tiện ích **Udemy Dịch Song Ngữ** → bấm **Details → Extension options** (hoặc bấm nút **Cài đặt** ngay góc trên phải khung video Udemy).
   - Chọn **Nhà cung cấp AI** (mặc định: **Google Gemini**), dán API key (`AIza...` lấy tại `aistudio.google.com/apikey`, hoặc chuyển sang Claude để dán `sk-ant-...`).
   - Chọn model (mặc định **`gemini-2.5-pro`**, có thể đổi sang **`gemini-2.5-flash`** nếu cần nhanh hơn hoặc hạn mức free tier cao hơn) → bấm **Kiểm tra key** → bấm **Lưu cài đặt**.
3. **Kiểm thử trên bài học mẫu Udemy:**
   - Mở bài học: `https://www.udemy.com/course/70-778-analyzing-and-visualizing-data-with-power-bi/learn/lecture/28208130`.
   - Tắt phụ đề mặc định của Udemy (nút CC → Off) để tránh 2 lớp phụ đề chồng nhau.
   - Mở `F12 → Console` kiểm tra log `[UdemyVi] loaded`, `[UdemyVi] pong` và tiến độ dịch.
   - Kiểm tra các tình huống:
     - Phụ đề song ngữ hiện khớp lời khi phát, tua video, đổi tốc độ `1.5x`, bật **Toàn màn hình (Fullscreen)**.
     - Nhấn **`Alt+V`** để chuyển giữa **Song ngữ → Chỉ tiếng Việt → Tắt**.
     - Nhấn **F5** tải lại trang: phụ đề hiện ngay lập tức từ cache IndexedDB (tab Network không gọi `api.anthropic.com`).
     - Mở trang Cài đặt đổi cỡ chữ / vị trí: phụ đề trên tab Udemy đổi theo ngay lập tức.
     - Chuyển sang bài học kế tiếp trên Udemy: tiện ích tự nhận bài mới và dịch.
4. **(Tùy chọn) Chạy script dịch thử bằng dòng lệnh để chấm chất lượng dịch:**
   ```powershell
   cd "e:\Study\Tiếng Anh\Translate Udemy\extension"
   $env:ANTHROPIC_API_KEY="sk-ant-..."
   npm.cmd run try-translate
   ```

---

## 4. Lộ trình tiếp theo (Giai đoạn 2 & 3 trong backlog)

Sau khi bạn kiểm thử tay Giai đoạn 1 ổn và Planner (`claude`) review chốt `done` cho `T002`–`T009`, dự án có thể tiếp tục sang:
- **Giai đoạn 2:** Side panel bản ghi song ngữ (bấm câu nhảy video, tìm kiếm), Dịch trước cả khóa bằng Message Batches API (rẻ hơn 50%), Tooltip giải thích thuật ngữ & sổ từ vựng.
- **Giai đoạn 3:** Tóm tắt bài học, Bảng thuật ngữ cá nhân (nhập/xuất JSON), Xuất tài liệu ôn tập Markdown/PDF và `.vtt`/`.srt`.

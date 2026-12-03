# Kế hoạch xây dựng "Udemy Dịch Song Ngữ" — từng bước

> Mục tiêu: một **tiện ích Chrome** chạy trên trang học Udemy, lấy phụ đề tiếng Anh gốc của từng bài,
> dịch sang tiếng Việt bằng Claude **giữ nguyên thuật ngữ chuyên ngành** (Data Engineering, Power BI,
> AWS, Databricks, IBM…), rồi hiện phụ đề song ngữ ngay trên video.

Mỗi bước gồm: **Mục tiêu → Việc cần làm → Kết quả để kiểm tra**. Làm xong và kiểm tra được bước nào
thì mới sang bước sau.

---

## Tổng quan kiến trúc

```
┌──────────────── Trang Udemy (tab đang học) ────────────────┐
│  content script                                            │
│   1. Đọc courseSlug + lectureId từ URL                     │
│   2. Gọi API Udemy (bằng cookie đăng nhập sẵn của bạn)     │
│      → lấy link file phụ đề tiếng Anh (.vtt)               │
│   3. Vẽ lớp phụ đề lên <video>, đồng bộ theo currentTime   │
└──────────────┬─────────────────────────────────────────────┘
               │ chrome.runtime.sendMessage
┌──────────────▼──────────── background (service worker) ────┐
│   4. Tải file .vtt → tách thành các câu (cue)              │
│   5. Kiểm tra cache: bài này đã dịch chưa?                 │
│   6. Chưa → gửi Claude API kèm bảng thuật ngữ              │
│   7. Lưu bản dịch vào cache (IndexedDB)                    │
└────────────────────────────────────────────────────────────┘
   Trang cài đặt (options): API key, model, kiểu hiển thị, chọn bảng thuật ngữ
   Side panel: bản ghi song ngữ toàn bài, bấm câu → nhảy video
```

### Cấu trúc thư mục dự kiến

```
Translate Udemy/
├── README.md
├── docs/
│   └── KE-HOACH-STEP-BY-STEP.md      ← file này
├── glossary/                          ← bảng thuật ngữ theo chủ đề
│   ├── common-it.json
│   ├── data-engineering.json
│   ├── power-bi.json
│   ├── aws.json
│   ├── databricks.json
│   └── ibm.json
└── extension/                         ← mã nguồn tiện ích (làm từ bước 2)
    ├── manifest.json
    ├── package.json
    ├── src/
    │   ├── content.js                 ← chạy trong trang Udemy
    │   ├── background.js              ← gọi Claude, cache
    │   ├── udemy-api.js               ← lấy phụ đề
    │   ├── vtt.js                     ← đọc/ghép file phụ đề
    │   ├── translator.js              ← prompt + gọi Claude
    │   ├── cache.js                   ← IndexedDB
    │   ├── overlay.css
    │   ├── options.html / options.js  ← trang cài đặt
    │   └── sidepanel.html / sidepanel.js
    └── dist/                          ← bản đã build để nạp vào Chrome
```

---

## GIAI ĐOẠN 0 — Chuẩn bị (≈ 30 phút)

### Bước 0.1 — Cài công cụ
- **Google Chrome** (hoặc Edge/Cốc Cốc — đều dùng nhân Chromium).
- **Node.js LTS** (để cài thư viện Anthropic và đóng gói mã): https://nodejs.org
- **VS Code** để sửa mã.

**Kiểm tra:** mở PowerShell gõ `node -v` và `npm -v` ra số phiên bản.

### Bước 0.2 — Tạo API key của Claude
1. Vào https://console.anthropic.com → đăng ký / đăng nhập.
2. Mục **Billing**: nạp ít tiền (5 USD là đủ dùng rất lâu với model rẻ).
3. Mục **API Keys** → **Create Key** → sao chép key (dạng `sk-ant-...`).
4. Cất key ở nơi an toàn. **Không** dán key vào mã nguồn hay gửi cho ai. Key sẽ được nhập vào trang
   cài đặt của tiện ích và chỉ lưu trong Chrome trên máy bạn.

**Ước tính chi phí** (một bài 10 phút ≈ 1.500 từ tiếng Anh; một khóa 100 bài):

| Model | Giá (input / output, USD cho 1 triệu token) | ~1 bài | ~1 khóa 100 bài |
|---|---|---|---|
| `claude-opus-5-5` (chất lượng cao nhất, mặc định) | $4 / $20 | ~2.000đ | ~200.000đ |
| `claude-sonnet-5-5` (cân bằng) | $2 / $10 | ~1.000đ | ~100.000đ |
| `claude-haiku-5-5` (rẻ nhất) | $0,10 / $0,50 | ~50đ | ~5.000đ |

Dịch cả khóa bằng **Batch API** (bước 11) còn rẻ hơn 50%. Mỗi bài chỉ dịch **một lần** vì có cache.
Gợi ý: thử cùng một bài với Haiku và Opus, so sánh, rồi chọn model mặc định.

---

## GIAI ĐOẠN 1 — Bản chạy thử đầu tiên (MVP)

> Xong giai đoạn này: mở một bài Udemy là có phụ đề tiếng Việt chạy theo video.

### Bước 1 — Khảo sát cách Udemy lưu phụ đề
**Mục tiêu:** xác nhận đường dẫn API trước khi viết mã (Udemy có thể thay đổi theo thời gian).

1. Mở bài học mẫu:
   `https://www.udemy.com/course/70-778-analyzing-and-visualizing-data-with-power-bi/learn/lecture/28208130`
2. Bấm `F12` → tab **Network** → ô lọc gõ `captions` hoặc `.vtt` → tải lại trang (F5).
3. Ghi lại:
   - Yêu cầu dạng
     `/api-2.0/users/me/subscribed-courses/{courseId}/lectures/{lectureId}/?fields[lecture]=asset&fields[asset]=captions`
     → trong JSON trả về có `asset.captions[]`, mỗi phần tử có `locale_id` (vd `en_US`), `url` (link
     file `.vtt`), `source` (`auto` = máy tạo, `manual` = giảng viên tải lên).
   - `courseId` là số. Lấy từ `/api-2.0/courses/{slug}/?fields[course]=id`
     (slug = `70-778-analyzing-and-visualizing-data-with-power-bi`).
   - Link `.vtt` thường nằm trên tên miền `*.udemycdn.com`.
4. Mở thử link `.vtt` tiếng Anh xem nội dung có dạng:
   ```
   WEBVTT

   00:00:01.000 --> 00:00:04.500
   In this lecture we'll create our first measure
   ```

**Kết quả:** ✅ đã làm ngày 2026-12-03, xem [udemy-api-notes.md](udemy-api-notes.md). Các URL khớp mô tả trên.
Điểm mới: link `.vtt` có chữ ký **hết hạn sau ~4,5 giờ** (không được cache link), và bài dạng `Article` không có phụ đề.

### Bước 2 — Dựng khung tiện ích (Manifest V3)
**Mục tiêu:** tiện ích nạp được vào Chrome và in ra "Hello" trên trang Udemy.

1. Tạo `extension/manifest.json`:
   - `"manifest_version": 3`
   - `content_scripts`: khớp `https://www.udemy.com/course/*/learn/*`
   - `background.service_worker`: `dist/background.js`
   - `permissions`: `storage`, `unlimitedStorage`, `sidePanel`
   - `host_permissions`: `https://www.udemy.com/*`, `https://*.udemycdn.com/*`, `https://api.anthropic.com/*`
   - `options_page`: `options.html`
2. `npm init -y`, `npm i @anthropic-ai/sdk`, `npm i -D esbuild`.
3. Script build: dùng esbuild gom `src/*.js` → `dist/` (thư viện SDK cần được đóng gói vào tiện ích).
4. Chrome → `chrome://extensions` → bật **Developer mode** → **Load unpacked** → chọn thư mục `extension`.

**Kết quả:** vào trang bài học, mở F12 → Console thấy dòng `[UdemyVi] loaded`.

### Bước 3 — Lấy phụ đề tiếng Anh của bài đang xem
**Mục tiêu:** từ URL bài học → có nội dung file `.vtt` tiếng Anh.

File `src/udemy-api.js`:
1. Tách `courseSlug` và `lectureId` từ `location.pathname`.
2. `fetch('/api-2.0/courses/{slug}/?fields[course]=id', { credentials: 'include' })` → `courseId`.
   Lưu lại để lần sau khỏi gọi.
3. Gọi API lấy `captions` (bước 1). Chọn phụ đề theo thứ tự ưu tiên:
   `en_US` loại `manual` → `en_*` loại `manual` → `en_*` loại `auto`.
4. Gửi `url` sang background để tải file `.vtt` (background có `host_permissions` nên không bị chặn CORS).
5. Udemy là trang một trang (SPA): khi chuyển bài, URL đổi mà trang không tải lại. Cần theo dõi
   URL thay đổi (kiểm tra `location.href` định kỳ hoặc dùng `MutationObserver`) để chạy lại.

**Kết quả:** Console in ra 5 dòng phụ đề tiếng Anh đầu tiên. Chuyển sang bài khác thì in ra phụ đề bài mới.

### Bước 4 — Đọc file VTT và ghép thành câu hoàn chỉnh
**Mục tiêu:** có danh sách `[{id, start, end, en}]` theo **câu**, không bị cắt giữa chừng.

File `src/vtt.js`:
1. Tách theo khoảng trống, đọc dòng thời gian `hh:mm:ss.mmm --> hh:mm:ss.mmm` thành số giây.
2. Bỏ thẻ định dạng (`<c>`, `<i>`…) và dòng trống.
3. **Ghép câu:** phụ đề tự động thường ngắt giữa câu. Ghép các cue liền nhau cho đến khi gặp dấu
   `. ? !` hoặc tổng thời lượng > ~8 giây. Câu ghép lấy `start` của cue đầu và `end` của cue cuối.
4. Đánh số `id` từ 1.

**Kết quả:** một bài 10 phút còn khoảng 80–150 câu, đọc liền mạch.

### Bước 5 — Bảng thuật ngữ (glossary)
**Mục tiêu:** quy định từ nào **giữ nguyên tiếng Anh**, từ nào dịch, kèm giải thích ngắn.

- Các file trong `glossary/` (đã tạo sẵn) có dạng:
  ```json
  { "topic": "power-bi",
    "terms": [ { "en": "measure", "keep": true, "vi_note": "phép tính tổng hợp viết bằng DAX" } ] }
  ```
  - `keep: true` → giữ nguyên chữ tiếng Anh. Lần đầu xuất hiện trong bài thì kèm `(vi_note)`.
  - `keep: false` + `vi` → dịch đúng theo từ `vi` đã chọn (vd "dashboard" → "bảng điều khiển" nếu bạn muốn).
- **Chọn bảng cho từng khóa:** `common-it` luôn bật. Các bảng khác tự đoán theo tên khóa
  (có "Power BI" → `power-bi`, "AWS" → `aws`, "Databricks"/"Spark" → `databricks`…). Bạn chỉnh
  lại được ở trang cài đặt.

**Kết quả:** hàm `buildGlossary(courseTitle)` trả về danh sách thuật ngữ đã gộp.

### Bước 6 — Dịch bằng Claude
**Mục tiêu:** gửi danh sách câu, nhận lại bản dịch tiếng Việt **đúng số câu, đúng `id`**.

File `src/translator.js` (chạy trong background):
1. Tạo client:
   `new Anthropic({ apiKey, dangerouslyAllowBrowser: true })`.
   Tiện ích chạy trên máy bạn và dùng key của chính bạn nên được phép gọi API thẳng từ trình duyệt.
2. **System prompt** (giữ cố định để tận dụng prompt caching), nội dung chính:
   - Bạn là người dịch bài giảng kỹ thuật cho người Việt học ngành dữ liệu.
   - Giữ nguyên các thuật ngữ có `keep: true`. Lần đầu xuất hiện thì thêm giải thích ngắn trong ngoặc.
   - Giữ nguyên tên sản phẩm, tên hàm, mã lệnh, tên menu/nút bấm trên giao diện (vd *Home → Transform data*).
   - Dịch tự nhiên, xưng hô như giảng viên nói với học viên, câu ngắn gọn để đọc kịp trên phụ đề.
   - Trả về đúng mỗi `id` một bản dịch, không gộp, không bỏ câu.
   - Kèm bảng thuật ngữ đã gộp ở bước 5.
3. **User message:** tên khóa + tên bài (làm ngữ cảnh) + danh sách câu dạng JSON `[{id, en}]`.
4. **Bắt định dạng trả về** bằng structured outputs (`output_config.format` với JSON schema
   `{ items: [{ id: number, vi: string }] }`) để không phải đoán cách đọc kết quả.
5. **Bài dài:** chia thành nhóm ~120 câu mỗi lần gọi. Mỗi nhóm gửi kèm 5 câu cuối của nhóm trước làm ngữ cảnh.
6. Dùng **streaming** (`client.messages.stream(...).finalMessage()`) để tránh hết giờ chờ với bài dài.
7. Kiểm tra kết quả: thiếu `id` nào thì gọi dịch lại riêng những câu đó.
8. Xử lý lỗi: 401 (sai key) → báo người dùng vào trang cài đặt. 429/5xx → SDK tự thử lại.
   Hết tiền trong tài khoản → báo rõ.
9. Model mặc định: `claude-opus-5-5`. Cho chọn `claude-sonnet-5-5` / `claude-haiku-5-5` ở trang cài đặt.

**Kết quả:** Console in ra 10 câu song ngữ đầu tiên của bài Power BI mẫu. Thuật ngữ như *measure*,
*slicer*, *DAX*, *Power Query* được giữ nguyên.

### Bước 7 — Lưu cache bản dịch
**Mục tiêu:** mỗi bài chỉ dịch một lần, lần sau mở lại có ngay.

File `src/cache.js` dùng **IndexedDB**:
- Khóa: `${lectureId}:${captionHash}:${glossaryVersion}:${model}`.
  Phụ đề gốc, bảng thuật ngữ hoặc model đổi thì dịch lại.
- Giá trị: `{ courseId, lectureTitle, cues: [{id,start,end,en,vi}], createdAt }`.
- Có nút **"Dịch lại bài này"** để bỏ cache khi bạn chưa ưng bản dịch.

**Kết quả:** tải lại trang thì phụ đề hiện ngay, tab Network không có yêu cầu nào tới `api.anthropic.com`.

### Bước 8 — Hiện phụ đề lên video
**Mục tiêu:** phụ đề chạy khớp thời gian, xem được cả khi toàn màn hình.

Trong `src/content.js`:
1. Tìm thẻ `<video>` của trình phát Udemy. Chờ đến khi thẻ xuất hiện vì trình phát tải sau.
2. Tạo một `div` nằm phủ lên **khung chứa trình phát** (không phải `body`), để vẫn thấy khi bật toàn màn hình.
   Dùng Shadow DOM để CSS của Udemy không làm vỡ giao diện.
3. Lắng nghe sự kiện `timeupdate`. Tìm câu có `start <= currentTime < end` bằng tìm kiếm nhị phân, hiện ra.
4. Ba chế độ hiển thị: **Chỉ tiếng Việt** / **Song ngữ** (EN nhỏ ở trên, VI to ở dưới) / **Tắt**.
   Phím tắt `Alt+V` để chuyển chế độ.
5. Tắt phụ đề có sẵn của Udemy (hoặc nhắc bạn tắt) để không bị hai lớp chồng lên nhau.
6. Trong lúc đang dịch thì hiện "Đang dịch… 45%".

**Kết quả:** xem bài mẫu thấy phụ đề tiếng Việt chạy khớp video. Tua, đổi tốc độ, toàn màn hình đều đúng.

### Bước 9 — Trang cài đặt
**Mục tiêu:** chỉnh mọi thứ mà không phải sửa mã.

`options.html`:
- Ô nhập **API key**, nút **Kiểm tra key** (gửi một yêu cầu thật ngắn).
- Chọn **model** và **chế độ hiển thị** mặc định.
- Chỉnh **cỡ chữ** và **vị trí** phụ đề.
- Bật/tắt từng **bảng thuật ngữ**.
- Xem **dung lượng cache** và nút xóa cache.

**Kết quả:** đổi cài đặt thì phụ đề trên trang Udemy đổi theo.

> ✅ **Hết Giai đoạn 1 = MVP dùng được hằng ngày.**

---

## GIAI ĐOẠN 2 — Học hiệu quả hơn

### Bước 10 — Bản ghi song ngữ bên cạnh (Side Panel)
- Dùng `chrome.sidePanel`: liệt kê toàn bộ câu EN/VI, tự cuộn theo câu đang phát.
- Bấm vào câu nào → `video.currentTime = start`.
- Ô tìm kiếm trong bài (gõ "measure" là thấy mọi chỗ nhắc tới).

### Bước 11 — Dịch trước cả khóa
- Nút **"Dịch cả khóa"**: gọi API danh sách bài
  `/api-2.0/courses/{courseId}/subscriber-curriculum-items/?page_size=200&fields[lecture]=title,asset&fields[asset]=captions`.
- Bỏ qua bài đã có cache. Hiện trước **ước tính chi phí** và chỉ chạy khi bạn bấm đồng ý.
- Dùng **Message Batches API** (rẻ hơn 50%, xong trong vài phút đến vài giờ): gửi một lô,
  định kỳ kiểm tra trạng thái, xong thì ghi từng kết quả vào cache theo `custom_id = lectureId`.
- Thanh tiến độ: "32/120 bài đã dịch".

### Bước 12 — Tooltip thuật ngữ
- Trong phụ đề và bản ghi, thuật ngữ có trong glossary được gạch chân chấm.
  Rê chuột vào thì hiện giải thích tiếng Việt.
- Nút ⭐ để lưu thuật ngữ vào **sổ từ vựng** của bạn.

---

## GIAI ĐOẠN 3 — Tiện ích thêm

### Bước 13 — Tóm tắt bài học
- Nút **"Tóm tắt"**: gửi bản ghi tiếng Anh cho Claude → nhận 5–7 ý chính bằng tiếng Việt,
  danh sách thuật ngữ mới trong bài và 3 câu hỏi tự kiểm tra. Lưu cache như bản dịch.

### Bước 14 — Bảng thuật ngữ cá nhân
- Trong side panel, bôi đen một từ → **"Giữ nguyên tiếng Anh"** hoặc **"Dịch thành…"**.
- Ghi vào glossary cá nhân. Glossary cá nhân được ưu tiên hơn bảng có sẵn.
  Các bài dịch sau áp dụng ngay (bài cũ có thể bấm dịch lại).
- Nhập/xuất glossary ra file JSON để sao lưu.

### Bước 15 — Xuất tài liệu ôn tập
- Xuất bản ghi song ngữ + tóm tắt của một bài hoặc cả khóa ra **Markdown/PDF** để ôn.
- Xuất file `.vtt`/`.srt` tiếng Việt để xem bằng trình phát khác (chỉ dùng cá nhân).

---

## Bảo trì và lưu ý

- **Udemy đổi API/giao diện:** toàn bộ phần gọi Udemy nằm trong `udemy-api.js`, phần tìm trình phát
  nằm ở đầu `content.js`, nên có hỏng thì chỉ cần sửa hai chỗ này. Lặp lại Bước 1 để tìm URL mới.
- **Bài không có phụ đề tiếng Anh:** hiện thông báo "Bài này không có phụ đề gốc". Có thể mở rộng
  sau bằng cách tự chuyển giọng nói thành chữ.
- **Bảo mật:** API key chỉ lưu trong `chrome.storage.local`, không đưa lên Git. Nếu đưa dự án lên
  GitHub thì thêm `.gitignore` cho `node_modules/` và `dist/`.
- **Bản quyền:** bản dịch chỉ để bạn tự học. Không chia sẻ hay đăng lại phụ đề/bản ghi của khóa học.

---

## Thứ tự làm đề xuất

| Tuần | Việc | Kết quả |
|---|---|---|
| 1 | Bước 0 → 4 | Lấy và đọc được phụ đề tiếng Anh |
| 1–2 | Bước 5 → 7 | Dịch đúng thuật ngữ, có cache |
| 2 | Bước 8 → 9 | **MVP**: phụ đề tiếng Việt trên video |
| 3 | Bước 10 → 12 | Side panel, dịch cả khóa, tooltip |
| 4+ | Bước 13 → 15 | Tóm tắt, glossary cá nhân, xuất tài liệu |

# Udemy Dịch Song Ngữ / Udemy Bilingual Subtitles

> **[Tiếng Việt]** Tiện ích Chrome giúp bạn xem các khóa học **Udemy** với **phụ đề song ngữ Anh – Việt** ngay trên video. Điểm khác biệt: tiện ích dùng AI (**Google Gemini** mặc định miễn phí, hoặc **Claude**) kết hợp **bảng thuật ngữ chuyên ngành** (Power BI, Data Engineering, AWS, Databricks, IBM…) nên **không dịch sai các từ kỹ thuật** (ví dụ: vẫn giữ đúng *measure*, *slicer*, *DAX*, *Admin portal*, *data pipeline*…).
>
> **[English]** A Chrome extension that adds **English – Vietnamese bilingual subtitles** directly onto **Udemy** course videos. Powered by AI (**Google Gemini** with free tier by default, or **Claude**) and **domain glossaries** (Power BI, Data Engineering, AWS, Databricks, IBM…), it translates full sentences naturally while **preserving technical terms**.

---

## Phần 1: Hướng dẫn cài đặt cho người mới (Tiếng Việt)

> **Bạn KHÔNG cần biết lập trình hay gõ lệnh máy tính.** Chỉ cần dùng trình duyệt **Google Chrome** (hoặc Microsoft Edge / Cốc Cốc) và làm theo 4 bước dưới đây (mất khoảng 5 phút).

### Bước 1: Lấy mã khóa API miễn phí từ Google (Gemini API Key)

Tiện ích cần một "chìa khóa" (API key) để nhờ AI của Google dịch phụ đề giúp bạn.

1. Mở trang **[Google AI Studio](https://aistudio.google.com/apikey)** và đăng nhập bằng tài khoản Gmail của bạn.
2. Bấm nút **Create API key** (Tạo khóa API) → chọn dự án có sẵn (hoặc tạo dự án mới) → bấm **Create**.
3. Sao chép (Copy) đoạn mã hiện ra (thường bắt đầu bằng chữ `AIza...`).
4. Giữ bí mật mã này, không gửi cho người khác.

*(Nếu bạn muốn dùng **Claude** thay vì Gemini, bạn có thể lấy key dạng `sk-ant-...` tại [console.anthropic.com](https://console.anthropic.com) rồi đổi nhà cung cấp trong Bước 3.)*

---

### Bước 2: Cài tiện ích vào Google Chrome

1. Mở trình duyệt **Google Chrome**.
2. Gõ dòng sau lên thanh địa chỉ rồi nhấn **Enter**:
   ```text
   chrome://extensions
   ```
3. Nhìn lên **góc trên bên phải**, gạt bật công tắc **Developer mode** *(Tiếng Việt: **Chế độ dành cho nhà phát triển**)*.
4. Nhìn sang **góc trên bên trái**, bấm nút **Load unpacked** *(Tiếng Việt: **Tải tiện ích đã giải nén**)*.
5. Trong cửa sổ chọn thư mục, tìm và chọn đúng thư mục **`extension`** bên trong thư mục dự án này:
   - Đường dẫn mẫu: `...\Translate Udemy\extension`
   - Bấm **Select Folder** (Chọn thư mục).
6. Khi thấy thẻ **Udemy Dịch Song Ngữ** hiện ra là bạn đã cài xong!

---

### Bước 3: Dán API Key vào trang Cài đặt

1. Vẫn tại trang `chrome://extensions`, trên thẻ **Udemy Dịch Song Ngữ**, bấm nút **Details** *(Tiếng Việt: **Chi tiết**)*.
2. Cuộn xuống một chút, bấm dòng **Extension options** *(Tiếng Việt: **Tùy chọn tiện ích**)*.
3. Trong trang Cài đặt vừa mở:
   - Mục **Nhà cung cấp AI**: giữ mặc định **Google Gemini**.
   - Ô **Gemini API Key**: dán đoạn mã `AIza...` bạn đã sao chép ở Bước 1.
   - Mục **Model dịch mặc định**: giữ mặc định **`gemini-4-hydrogen`** *(hoặc bấm **Tải danh sách model từ key** để chọn `gemini-3.8-flash` / `gemini-3.5-flash-lite` nếu muốn dịch nhanh hơn)*.
4. Bấm nút **Kiểm tra key**:
   - Nếu thấy dòng chữ màu xanh **"Kết nối thành công…"** là đã ổn!
5. Cuộn xuống cuối trang, bấm nút màu xanh **Lưu cài đặt**.

---

### Bước 4: Mở Udemy và học ngay

1. Mở bất kỳ bài giảng video nào trên **Udemy** (đã đăng nhập tài khoản học của bạn).
2. Tải lại trang bằng phím **`F5`**.
3. **Tắt phụ đề gốc của Udemy** để không bị hai dòng chữ đè lên nhau: bấm biểu tượng **CC** ở góc dưới bên phải video Udemy → chọn **Off** (Tắt).
4. Đợi vài giây để dòng chữ *"Đang dịch…"* chạy tới `100%` → phụ đề song ngữ Anh – Việt sẽ tự hiện và chạy khớp từng câu theo video!
   - **Lần sau mở lại bài đó:** phụ đề hiện **ngay lập tức** vì đã được lưu sẵn trên máy (không cần dịch lại, không tốn lượt API).

### Cách dùng nhanh khi đang xem video

| Thao tác | Cách làm |
|---|---|
| **Đổi chế độ phụ đề** *(Song ngữ → Chỉ tiếng Việt → Tắt)* | Nhấn phím **`Alt + V`** hoặc bấm nút ở góc trên bên phải video |
| **Chỉnh cỡ chữ to/nhỏ, vị trí cao/thấp** | Bấm nút **Cài đặt** ở góc trên bên phải video → kéo thanh trượt (thay đổi ngay lập tức) |
| **Dịch lại bài đang xem** | Bấm nút **Dịch lại bài này** ở góc trên bên phải video |
| **Xem toàn màn hình (Fullscreen)** | Bấm nút phóng to video bình thường — phụ đề vẫn hiện đầy đủ |

### Xử lý nhanh vài thông báo hay gặp

- **"API key không hợp lệ (401/403)"**: Kiểm tra xem bạn đã dán đúng key `AIza...` (không thừa dấu cách) và đã bấm **Lưu cài đặt** chưa.
- **"Không tìm thấy model (404)"**: Vào **Cài đặt** → bấm **Tải danh sách model từ key** → chọn model hiện ra trong danh sách → **Lưu cài đặt**.
- **"Gemini đang bận (503)"**: Máy chủ Google đang đông người dùng cùng lúc. Tiện ích sẽ **tự thử lại và tự chuyển sang model dự phòng** sau vài giây. Nếu muốn nhanh hơn, bạn có thể đổi model mặc định trong **Cài đặt** sang `gemini-3.8-flash` hoặc `gemini-3.5-flash-lite`.
- **"Chạm giới hạn miễn phí (429)"**: Gói miễn phí của Google giới hạn số lượt dịch mỗi phút — hãy đợi khoảng 1 phút rồi bấm **Dịch lại bài này**.

---

## Part 2: Beginner Setup Guide (English)

> **No coding or technical background required.** Everything is pre-built — you only need **Google Chrome** (or Microsoft Edge / Brave) and 4 quick steps (~5 minutes).

### Step 1: Get a Free Google Gemini API Key

The extension uses an AI API key to translate lecture subtitles for you.

1. Go to **[Google AI Studio](https://aistudio.google.com/apikey)** and sign in with your Google account.
2. Click **Create API key**, select an existing project (or create a new one), and click **Create**.
3. Copy the generated key (starts with `AIza...`). Keep it private and never share it.

*(Prefer **Claude**? You can create a key starting with `sk-ant-...` at [console.anthropic.com](https://console.anthropic.com) and switch the provider in Step 3.)*

---

### Step 2: Install the Extension in Google Chrome

1. Open **Google Chrome**.
2. Type the following into the address bar and press **Enter**:
   ```text
   chrome://extensions
   ```
3. Turn ON **Developer mode** (toggle switch in the top-right corner).
4. Click **Load unpacked** (top-left corner).
5. Select the **`extension`** folder inside this project (e.g., `...\Translate Udemy\extension`) and click **Select Folder**.
6. You will now see **Udemy Dịch Song Ngữ** added to your extensions list.

---

### Step 3: Enter Your API Key in Options

1. On `chrome://extensions`, click **Details** on the **Udemy Dịch Song Ngữ** card.
2. Scroll down and click **Extension options**.
3. In the Settings page:
   - **AI Provider:** Keep **Google Gemini** (default).
   - **Gemini API Key:** Paste your `AIza...` key from Step 1.
   - **Default Model:** Keep **`gemini-4-hydrogen`** *(or click **Tải danh sách model từ key** to fetch live models enabled for your key, such as `gemini-3.8-flash` or `gemini-3.5-flash-lite`)*.
4. Click **Kiểm tra key** (Test Key) and verify the green success message.
5. Scroll to the bottom and click **Lưu cài đặt** (Save Settings).

---

### Step 4: Watch Udemy with Bilingual Subtitles

1. Open any video lecture on **Udemy** while signed in.
2. Refresh the page (**`F5`**).
3. Turn **Off** Udemy's built-in **CC** captions (bottom-right of the video player) so the two caption layers do not overlap.
4. Wait a few seconds while translation reaches `100%`. Bilingual subtitles will sync automatically with playback, seeking, speed changes, and **Fullscreen**.
   - Every translated lecture is **cached locally in your browser (IndexedDB)**, so reopening it later is instant and free.

### Quick Controls

- **`Alt + V`** (or top-right video pill): Cycle **Bilingual (EN + VI) → Vietnamese Only → Off**.
- **Cài đặt (Settings):** Adjust font size, subtitle position, glossary topics, or clear cache live.
- **Dịch lại bài này (Retranslate):** Clear this lecture's cache and translate again.

### Quick Troubleshooting

- **401 / 403 Invalid Key:** Re-check your pasted key and click **Lưu cài đặt** (Save).
- **404 Model Not Found:** Open Options → click **Tải danh sách model từ key** → select an available model → Save.
- **503 High Demand:** Google's server is temporarily busy. The extension automatically retries and falls back to a faster Gemini model. For instant speed during peak hours, switch to `gemini-3.8-flash` or `gemini-3.5-flash-lite`.
- **429 Free Tier Quota:** Wait ~1 minute and click **Dịch lại bài này**.

---

## Bảng thuật ngữ & Tài liệu kỹ thuật / Glossaries & Developer Info

*(Phần này chỉ dành cho người muốn tùy chỉnh mã nguồn hoặc bảng thuật ngữ — người dùng thông thường có thể bỏ qua.)*

- **Bảng thuật ngữ (`glossary/`):** `common-it.json`, `power-bi.json`, `data-engineering.json`, `aws.json`, `databricks.json`, `ibm.json`.
- **Tài liệu thiết kế & công cụ:**
  - [Kế hoạch từng bước](docs/KE-HOACH-STEP-BY-STEP.md)
  - [Tổng kết dự án & công cụ đã cài](docs/TONG-KET-DU-AN-VA-CONG-CU.md)
  - [Ghi chú khảo sát API Udemy](docs/udemy-api-notes.md)
- **Build & Test (Node.js ≥ 20):**
  ```powershell
  cd extension
  npm.cmd install
  npm.cmd run build
  npm.cmd test
  ```

> **Lưu ý bản quyền & bảo mật / Privacy & Personal Use:** Chỉ dùng cho mục đích học cá nhân; không chia sẻ phụ đề hay bản dịch ra ngoài. API key chỉ lưu cục bộ trong `chrome.storage.local` trên máy của bạn.

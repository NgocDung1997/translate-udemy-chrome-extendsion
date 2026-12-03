# ADR-001: Tiện ích Chrome MV3, JavaScript thuần, gọi Claude trực tiếp từ service worker

- **Ngày:** 2026-12-03
- **Trạng thái:** chấp nhận
- **Người/AI quyết định:** người dùng + claude

## Bối cảnh

Người dùng cần phụ đề tiếng Việt cho từng bài Udemy, giữ đúng thuật ngữ. Phụ đề tiếng Anh gốc chỉ lấy được
khi đã đăng nhập Udemy. Người dùng học một mình, không muốn chạy máy chủ riêng.

## Quyết định

- Làm **tiện ích Chrome Manifest V3**: content script dùng chính phiên đăng nhập Udemy để lấy phụ đề.
- **JavaScript thuần (ES modules + JSDoc)**, đóng gói bằng **esbuild**, test bằng **node:test**. Không dùng TypeScript hay framework UI.
- Gọi **Claude API trực tiếp từ service worker** bằng `@anthropic-ai/sdk` (`dangerouslyAllowBrowser: true`)
  với API key của chính người dùng, lưu trong `chrome.storage.local`.
- Cache bản dịch trong **IndexedDB**.
- Model mặc định `claude-opus-5-5`. Người dùng có thể đổi sang `claude-sonnet-5-5` / `claude-haiku-5-5`.

## Phương án đã cân nhắc

- **Ứng dụng web/desktop riêng + tải phụ đề tay**: phải tải file phụ đề cho từng bài và xem ở chỗ khác. Bất tiện.
- **Máy chủ trung gian giữ API key**: an toàn hơn khi chia sẻ cho nhiều người, nhưng chỉ có một người dùng nên không cần.
- **TypeScript + React**: build phức tạp hơn, người dùng mới học, chưa cần.

## Hệ quả

- Không cần máy chủ. Chi phí chỉ là tiền gọi Claude.
- API key nằm trong trình duyệt của người dùng: không được chia sẻ bản cài đặt có key.
- Phụ thuộc API nội bộ của Udemy: phần gọi Udemy phải gom trong `udemy-api.js` để dễ sửa khi Udemy thay đổi.

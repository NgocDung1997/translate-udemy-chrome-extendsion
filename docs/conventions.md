# Quy ước

## Code
- JavaScript ES2022, ES modules (`import`/`export`), không dùng TypeScript. Hàm public có JSDoc (`@param`, `@returns`).
- Tên file `kebab-case.js`. Tên hàm/biến `camelCase`, hằng số `UPPER_SNAKE_CASE`.
- Tách **hàm thuần** (không đụng DOM, `chrome.*`, mạng) ra khỏi phần có tác dụng phụ để test được bằng `node --test`.
- Log luôn có tiền tố `[UdemyVi]`. Không log API key, cookie hay nội dung phản hồi đầy đủ từ Udemy.
- Thông báo hiển thị cho người dùng viết bằng **tiếng Việt**. Comment trong code: tiếng Việt hoặc tiếng Anh đều được, nhưng ngắn.
- Không sửa `extension/dist/` bằng tay.

## Message giữa content ↔ background
- Dạng `{ type: "UPPER_SNAKE", ...payload }`. Phản hồi `{ ok: true, data }` hoặc `{ ok: false, error: "thông báo tiếng Việt" }`.
- Liệt kê mọi `type` ở đầu `background.js`.

## Test
- File `extension/test/<module>.test.js`, dữ liệu mẫu ở `extension/test/fixtures/`.
- **Không gọi API thật** (Udemy hay Claude) trong `npm test`. Mock client/fetch.

## Glossary
- Chỉ Planner sửa `glossary/*.json`. Mỗi lần sửa thì tăng `version` trong file đó.

## Ghi chép
- Task, handoff, review, ADR: tiếng Việt, ngắn, có đường dẫn file. Theo template trong `.agents/`.

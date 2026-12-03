---
description: Tạo file task mới trong .agents/tasks/ theo template
argument-hint: <mô tả việc cần làm>
---

Tạo một task mới cho việc: $ARGUMENTS

1. Đọc `.agents/tasks/` để lấy số ID lớn nhất, ID mới = +1 (định dạng T001).
2. Copy `.agents/tasks/_TEMPLATE.md` thành `.agents/tasks/T<id>-<slug-ngắn>.md`.
3. Điền title, created (hôm nay), mục tiêu, tiêu chí hoàn thành kiểm tra được, và `files:` dự kiến (đọc code để đoán đúng).
4. Để `status: todo`, `owner:` trống — trừ khi người dùng bảo nhận luôn.
5. Nếu việc này có trong `backlog.md` thì đánh dấu đã tách.
6. Báo lại đường dẫn file task.

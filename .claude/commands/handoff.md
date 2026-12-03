---
description: Viết file bàn giao cho AI tiếp theo và cập nhật trạng thái task
argument-hint: [task-id] [AI nhận, mặc định any]
---

Kết thúc phiên làm việc và bàn giao. Tham số: $ARGUMENTS

1. Xác định task đang làm (theo tham số, hoặc task có `owner: claude` và `status: in_progress`).
2. Tóm tắt từ phiên này: đã làm gì, file đã sửa, đã kiểm tra bằng lệnh nào và kết quả (chưa kiểm tra thì ghi CHƯA — đừng tô vẽ).
3. Ghi theo `.agents/handoff/_TEMPLATE.md` vào `.agents/handoff/<YYYY-MM-DD_HHMM>_claude_<task-id>.md`.
4. Cập nhật file task: thêm 1 dòng tiến độ; đổi `status` (review nếu xong, in_progress nếu còn dở, blocked nếu kẹt); xoá `owner` nếu nhả việc.
5. Báo lại đường dẫn file handoff.

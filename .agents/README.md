# .agents — bàn làm việc chung giữa các AI

Các AI không đọc được chat của nhau, nên mọi trao đổi đi qua file ở đây.
Vai trò và luật đầy đủ: [AGENTS.md mục 7](../AGENTS.md#7-luật-làm-việc-nhóm-giữa-hai-agent).

| Thư mục | Dùng để | Ai viết | Đặt tên |
|---|---|---|---|
| `tasks/` | Mỗi việc 1 file: người được giao, người đang làm, trạng thái, câu hỏi/trả lời | Planner tạo, Implementer cập nhật | `T001-mo-ta-ngan.md` (số tăng dần) |
| `tasks/backlog.md` | Việc chưa tách thành task | Planner | — |
| `handoff/` | Bàn giao khi kết thúc phiên làm việc | cả hai | `YYYY-MM-DD_HHMM_<tu-AI>_<task-id>.md` |
| `decisions/` | Quyết định kiến trúc (ADR). Chốt rồi thì không sửa, muốn đổi thì viết ADR mới | Planner | `ADR-001-mo-ta.md` |
| `reviews/` | Kết quả review một task | Planner | `<task-id>_review_claude.md` |

## Vòng đời task

```
todo ──(Implementer nhận: owner: impl)──► in_progress ──(build+test pass)──► review
                     ▲                         │                               │
                     │                         └─(thiếu thông tin)─► blocked   │
                     │                              (Planner trả lời → in_progress)
                     └──────────── changes_requested (Planner review) ◄────────┤
                                                                               └─► done (chỉ Planner)
```

## Câu người dùng nói với từng agent

- **Với Implementer:** "Đọc AGENTS.md, rồi làm task tiếp theo được giao cho `impl`."
- **Với Claude (Planner):** "Có handoff mới từ impl, review đi." hoặc "impl đang hỏi ở task T00x."
- Sau khi kiểm thử tay trong Chrome: ghi kết quả vào mục *Kiểm thử tay* của task (hoặc kể cho Claude để Claude ghi).

## Luật ngắn

- Mỗi task chỉ 1 owner tại một thời điểm.
- Ghi chép ngắn, sự thật, kèm đường dẫn file. Không chép lại code.
- Template: `tasks/_TEMPLATE.md`, `handoff/_TEMPLATE.md`, `decisions/_TEMPLATE.md`, `reviews/_TEMPLATE.md`.

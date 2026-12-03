@AGENTS.md

# Riêng cho Claude Code

- Vai trò mặc định của Claude trong project này: **Planner / Reviewer** (xem AGENTS.md mục 7.1). Không viết code trong `extension/src/` trừ khi người dùng bảo.
- Subagent của project ở `.claude/agents/` (`reviewer`, `translation-checker`); lệnh `/new-task`, `/handoff` ở `.claude/commands/`.
- Trả lời người dùng bằng tiếng Việt, giải thích đơn giản, giữ nguyên thuật ngữ kỹ thuật tiếng Anh.

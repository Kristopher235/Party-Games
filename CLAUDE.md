@AGENTS.md

# Claude Code workflow

- Use Explore for a read-only map of unfamiliar game rules or view builders; use Plan for cross-game or persistent-room changes. For a focused patch, work directly and verify it before widening scope.
- Use an isolated Claude worktree when another session owns a dirty checkout or an independent lane. Ask a read-only verification agent to check the patch against the requested behavior when privacy, rules or room recovery change.
- For visual or real-room work, use `/party-games-playtest`. Keep Claude auto-memory separate from project facts; update the shared decision/handoff for facts another tool needs.

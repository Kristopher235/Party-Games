---
name: party-games-playtest
description: Verify Party Games player-visible changes with real browser TV and phone rooms, matched screenshots, game-specific tests and honest device coverage.
---

Read [the shared playtest procedure](../../../docs/agent-workflow/playtest.md). Pick one end-to-end player path that would fail before the fix, then confirm it against the exact patch.

Use a Codex worktree for independent edits. Prefer native browser/preview tools when they can exercise separate real seats; use this repo's pinned runner for reproducible join, start and reconnect smoke evidence. Use targeted app assertions, review native screenshots at the recorded dimensions and inspect the final diff before handoff. The skill does not authorize deployment.

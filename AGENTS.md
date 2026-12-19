# Party Games

Verify GitHub `main` and the exact local base before editing. Use current code and the owner's latest decisions over [historical architecture notes](docs/agent-workflow/architecture-legacy.md). Keep personal and work data out of the repo.

## Ownership
- One primary thread owns integration, review and release proof. Delegate isolated slices or audits only. Avoid concurrent edits to shared surfaces.
- Review gameplay and usability, audio and design separately. Prioritize a short backlog. Repeat only for a concrete defect or quality gate.
- Give each Themed default its own identity. Clean shares TV and phone structure and styling. Warm Paper is a direction. Dark belongs to Clean and stays distinct from Party. Preserve team colors and use limited game accents.
- TV presents shared state. Join phones put primary controls first. Phones-only needs full information. Never expose secrets to the TV or unauthorized players.

## Review
- Compare the current render alongside two or three distinct proposals at identical game, theme, phase and dimensions. Label concepts and pair each candidate with explicit approval status. Silence grants no approval. Remove rejected, shipped and device-only items.
- Keep full-size review in-page and preserve scene and scroll on switches. Inspect actual renders at TV widths 1280/1920 and phone widths 320/390, plus landscape where useful. Check letter clipping, counters, contrast, logo proportions and control access. Use real 5×5 Codenames boards.
- Use player entry points. Reproduce gameplay bugs, add regressions, run relevant suites and join, start and reconnect in a room. Check audio mute, skip, navigation, transitions and TV/phone sync. Flag outstanding listening, remote and iPhone checks.
- Before broad integration run `npm test`, focused suites and `npm run test:complete`. Report coverage and gaps. Keep alternatives private to the owner and outside production diffs.

## Release
- Push tested, approved or final changes to main without routine confirmation. Never force-push or ship unapproved alternatives. Avoid interrupting game nights. Never manually clear rooms without explicit instructions.
- Verify exact deployed commit, health, targeted live smoke and applicable room impact. Close each batch and update shared status with matching facts under **Live** (commit and link), **Private review** (link and decisions), **Blocked** (reason and remedy). Avoid progress estimates.


## Commands and evidence
- This is plain JavaScript on Node, Express, and Socket.IO, with no app build step. Use the Node version required by `package.json`, `npm ci`, and `npm start`. The test player entry point is `/test.html`.
- `npm test` runs core smoke. `node test/<suite>.js` targets a game or shared behavior. `npm run test:complete` runs the complete intentional release matrix.
- Use the tool-specific `party-games-playtest` skill for player-visible work. Both tools use [the same evidence recipe](docs/agent-workflow/playtest.md) and optional pinned browser runner, not the same agent workflow.

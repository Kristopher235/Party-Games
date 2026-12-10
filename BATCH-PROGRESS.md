# Batch progress (Dec 10, 2026 prompt from Kris)
Order: 1 music, 2 theme pass (justone, quiznight, witsbets, taboo, fibbage), 3 polish list, 4 other jobs.
Commit and push after each item so a usage cutoff loses nothing. Do not touch Monopoly.
- [x] 1 Music (42 tracks, pushed)
- [x] 2a Just One look (committed)
- [x] 2b Quiz Night look (committed)
- [x] 2c Wits & Bets look (committed)
- [x] 2d Taboo look (committed)
- [x] 2e Fibbage look (committed). Next: visual check of 5 games in test mode, then push, then polish list
- [x] 2 Theme pass pushed (all five, visually spot-checked Quiz Night, Taboo, Fibbage)
- [x] 3a Shared game-feel in public/js/fx.js + shell.css: tap pop, haptic, TV confetti at game over, timer pulse (pushed)
- [ ] 3b NOT DONE: score count-up, rank slide, phase entrance, tick sound, and all per-game animations (Quiplash, Codenames, Chameleon, Wavelength, Secret, Catan, Just One, Quiz Night, Wits & Bets, Taboo, Fibbage)
- [ ] 4 NOT DONE: all "other jobs" (score race visuals, host nudge/chime, leaderboard, Codenames play again + two-word list, Chameleon reveal, phone clutter, Secret themes art, hub phone-as-TV trap, Codenames phone board, safety quip collision, Catan setup/3D)
Next session: take 3b one game at a time, then 4, commit and push after each.
- [x] 3b-1 count-up + rank slide (fx.js), anims for 5 newer games (committed)
- [x] 3b-2 anims for older 6 games via CSS (committed). Untested visually; JS-only ones skipped: Wavelength needle spring (CSS transition added), average odometer, time bar, Catan robber slide (only transition), trade swap, badge handoff
- [x] 4a safety quip collision, hub narrow-screen default phones-only, Secret per-theme emblems (committed, theme art not visually checked)
- [x] 4b Codenames rematch (same/new teams/lobby), reveal confirm, phone font floor (committed)
- [x] 4c TV turn chime (ding) in app.js
- [ ] NOT DONE: score race visuals, host nudge, game-night leaderboard (needs a talk), phone clutter popup, Codenames two-word list (no verified source), Wavelength leaver stall, Chameleon reveal rework (Opus high), Catan setup/3D decision (Opus high), per-game JS-only animations (needle spring, odometer, time bar, robber slide, trade swap, badge handoff, Taboo card slide, Quiz leader crown slide)
- [x] Opus: Chameleon staged accuse reveal (8 s, TV + phones), Catan one-confirm setup (settlement + road), Catan 3D falls back to 2D offline. Fixed shared confetti firing on overlay classes. (pushed)
- Catan 3D decision: kept as an opt-in TV toggle (default off). three.js r160 is now served locally from public/vendor (Kris OK'd), unpkg is only a backup.
- [x] Phone score fold (tv rooms), host nudge (60s), Catan VP bars, Wavelength score bars (pushed). Dropped by Kris: game-night leaderboard, Codenames two-word list. Muse also edits this repo: always git pull --rebase before pushing.
- [ ] Still open: JS-only animations (needle spring, odometer, Taboo time bar/card slide, robber slide, trade swap, badge handoff, crown slide), Wavelength leaver stall.

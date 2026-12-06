# Party Games

Jackbox-style party game site. Node + Express + Socket.IO, plain JS, no build step, no database (rooms live in memory). Live on Render (free tier, auto-deploys from `main`): https://party-games-107q.onrender.com/ . Repo: https://github.com/Kristopher235/Party-Games

Part of Kris's personal folder, not Everbearing work. See `..\CLAUDE.md`.

## Rules for working here (current)
- During early development Kris said: commit freely and push to `main`. He will say when to stop pushing to main (once real game nights start: a push redeploys and wipes live rooms).
- Run `npm test` and click through the Test page after a change. A syntax check is not "done".
- Polish matters: it should look and feel like a finished product, close to the original games.

## How it works (design)
- **TV mode = same room (default).** Everyone sits in front of the TV and talks. Never make phones type what people would just say out loud (Codenames clue word, Chameleon clue, discussion). Phones only do secret info and taps. The TV is the rich, stylized screen; phones stay simple, clear and easy to tap.
- **Phones only = maybe not in the same room.** The phone must show everything (board, clues, log, other players) and typed input is fine.
- **Phones fit on one screen.** Main info + main buttons visible without scrolling (aim for about 390x700). Extra info goes in tabs, a collapsible section or below the fold. Board games pop the board up on the phone only when you must place something (or tap View board). Think about real play: what does each person need right now, on the TV vs on their phone? Do not crowd.
- **Later ideas (Kris):** a private custom word pack for his friend group (Codenames, Chameleon); a solid 3D Catan board on the TV as a bonus skin (correct hexes, 6/8 red, right token counts); per-game TV skins with a lobby preview.
- **Looks (planned).** Phones keep one clean style. The TV can have per-game skins: Themed (matches the game, default), Clean (minimal), and 3D for board games only (TV only). Keep TV colors/textures in CSS variables or skin classes so reskins are cheap.
- **Game first, then room.** Hub lists games. Click one and a room is made for it. After a game, "Back to lobby" keeps the room, players and code: play again or change game.
- **Two modes.** TV mode (default): the hub is opened on a laptop cast to a TV; that device is a **screen** (shared view, never plays). Phones scan the QR and play. Phones only: no TV, the phone that picked the game is the host; phone screens must then also show the shared info.
- **Join.** QR goes to `/join?room=ABCD` with the code filled in; the player types a name.
- **Host.** First phone to join is host. Host (phone) or the TV can: start, change game, edit settings, back to lobby, restart, make someone else host, remove a player. Every phone can leave (⋯ menu).
- **Rejoin.** Players have a stable id and a token (saved in localStorage `pg:player`). Reload or reopen = silent resume. Typing the same name in the same room also takes the seat back if that player is disconnected. Lobby seats are held 3 min (`HOLD_MS`); in a running game the seat is held until the game ends or the host removes them. Host who is away 60 s hands host to the next player.
- **Render free tier.** Sleeps after ~15 min with no HTTP traffic. While anyone is in a room and something happened in the last hour, each client fetches `/health` every 4 min, so it stays awake during play and sleeps after. Rooms are lost on restart/deploy.

## Files
- `server.js` core: rooms, players, lobby, settings, host tools, rejoin, game engine, QR (`/qr/ABCD.svg`), `/api/games`, `/api/join-info`, `/health`, `/join`.
- `games/<id>.js` one file per game: rules, settings, per-viewer views. Auto-loaded (files starting with `_` are skipped). `games/_util.js` helpers. `games/data/` word lists etc.
- `public/index.html` the one page. `public/css/base.css` design system (buttons, inputs, panels, avatars, sheets, toasts, TV scale unit). `public/css/shell.css` hub, join, lobbies.
- `public/js/pg.js` registry + helpers (`PG.register`, `PG.render`, `PG.renderKeyed`, `PG.avatar`, `PG.esc`, `PG.fmtTime`). `public/js/app.js` the shell (hub, join, lobbies, menus, settings sheet, rejoin, routing, generic click handling).
- `public/games/<id>.js` + `.css` the game's TV and phone screens. Add new ones to `index.html` (one `<link>` + one `<script>`).
- `public/test.html` Test page. `test/smoke.js` backend checks (`npm test`). `start.bat` runs locally.

## Writing a game module (server: `games/<id>.js`)
```js
module.exports = {
  meta: { id, name, emoji, tagline, desc, min, max, color, howTo: ['short line', ...] },
  settings: [ // shown in the lobby Settings sheet, validated by the core
    { key, label, type: 'select', options: [{ value, label }], default, help },
    { key, label, type: 'toggle', default: false, help },
    { key, label, type: 'number', min, max, default },
    { key, label, type: 'words', default: '', maxLength: 4000, help } // textarea
  ],
  setup(ctx) { return state },                 // host pressed Start (or Restart)
  actions: { move(state, actor, payload, ctx) {} }, // phone/TV sent game:action {type:'move', ...}
  view(state, viewer, ctx) { return {...} },   // what this viewer may see; called for every player and screen after every change
  playerJoined(state, player, ctx) {},         // optional: joined mid-game
  playerLeft(state, playerId, ctx) {}          // optional: left/removed mid-game
};
```
- `ctx.players` [{id,name,color,connected}] in join order. `ctx.settings` current values. `ctx.mode` 'tv'|'phones'. `ctx.actor`.
- `ctx.fail('message')` refuses an action; the player sees the message as a toast.
- `ctx.win([ids])` adds session wins (lobby scoreboard). `ctx.setTimer(key, ms, fn(state, ctx))` / `ctx.clearTimer(key)`: everyone re-syncs after fn runs. Put `timerEnds` (ms) and `now: Date.now()` in views for countdowns.
- `actor` / `viewer`: `{ id, name, color, isScreen, isHost, isController }`. The TV is `isScreen: true, isController: true`. Never send secrets in a view the viewer should not see (the TV is a spectator).
- Use player ids, never socket ids. State must be plain data.

## Writing a game's screens (client: `public/games/<id>.js`)
```js
PG.register('<id>', {
  art() { return '<svg ...>' },          // hub tile + lobby art
  tv(el, view, api) { api.render(el, html) },     // TV screen (full 16:9, use calc(var(--u) * N) sizes)
  phone(el, view, api) { api.render(el, html) }   // phone screen (max 560px wide)
});
```
- `api`: `me` (room player or null), `role` ('screen'|'player'), `mode`, `isHost`, `isController`, `players`, `player(id)`, `prev` (previous view, for animations), `action(type, payload)`, `core('restart'|'lobby')`, `render`, `esc`, `avatar(p, {crown, cls, size})`, `toast(msg, bad)`, `now()` (server clock).
- No-code clicks: `data-act="move" data-index="3"` sends `{type:'move', index:3}` (numbers auto-converted). Add `data-confirm="Sure?"` for a confirm sheet. Inside a `[data-form]` container, all `[name]` fields are sent too. A `<form data-act="x">` sends its fields on submit. `data-core="restart"|"lobby"` for host buttons.
- `api.render` keeps typed text in inputs that have an `id` and `data-keep`, and keeps focus.
- Countdown: `<span data-ends="<ms>"></span>` is ticked by the shell (gets `.urgent` under 10 s).
- TV root has `--u` = 1% of a 16:9 frame. Size TV things as `calc(var(--u) * N)` so they scale on any TV.
- Prefix every CSS class with the game's short prefix (`cn-`, `ch-`, `co-`).

## Games
- **Quiplash** (`quiplash`): two prompts each, head-to-head votes, QUIPLASH bonus, jinx, safety quips, Last Lash. Custom prompts.
- **Codenames**: team pick, spymaster key on phone, spoken clue + number on TV (typed when phones only), pointing, guess limits, assassins, timer, word packs + custom words, 4x4.
- **Chameleon**: 29 topic cards, secret card flip, spoken/typed clues, vote + revote, Chameleon guess, points (escape 2, caught+right 1, caught+wrong 1 each to others).
- **Wavelength** (`wavelength`): psychic sees target on a spectrum, gives clue, guessers slide a needle; 4/3/2 bands; custom spectrums.
- **Secret Hitler** (`secret`): 5-10 players, full rules, "Name and words" setting (Secret Hitler, Secret Dictator, Secret Mob Boss, Secret Lizard King) from THEMES in games/secret.js.
- **Colonists** (Catan): full base rules, 6 maps incl. 5-6 player board, rule settings.

## Shell features
- Emoji + color picked on the join screen (`pg:look`), changeable by tapping your avatar in the phone lobby (`room:profile`). `PG.avatar` shows emoji for any player id/name.
- Sound (TV only, `public/js/sound.js`): generated SFX (join, start, phase change, win) and a lobby music loop; mute button top-left. Real tracks dropped in `public/audio/music/` replace the built-in loop (`/api/music`).
- Session wins (★) in the lobby; Play again / Restart = rematch.

## Roadmap (from Kris + Milo brief, Dec 2026)
- Maybe later: Fibbage-style bluff game (reuse Quiplash), Just One, Two Truths and a Lie. Big maybe: Monopoly.
- Cut: Trivia, Draw & Guess, Blank Slate, Heads Up, Telestrations, Mafia, any drawing games.
- Naming: use real game names (friends-only project). Only Colonists is renamed.
- Back burner: game-night leaderboard that crowns a champion across games.
- Tests: `npm test` (core), `node test/secret.js`, `node test/colonists.js`, or `npm run test:all`.

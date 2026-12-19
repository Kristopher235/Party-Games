# Party Games architecture notes (historical snapshot)

These notes preserve the old Claude project guide. They are not current instructions. Some rules, lists, palettes, and roadmap entries are dated. For current policy read the root instructions; for behavior consult the implementation and tests.

# Party Games

Jackbox-style party game site. Node + Express + Socket.IO, plain JS, no build step, no database (rooms live in memory). Live on Render (free tier, auto-deploys from `main`): https://party-games-107q.onrender.com/ . Repo: https://github.com/Kristopher235/Party-Games

Part of Kris's personal folder, not Everbearing work. See `..\CLAUDE.md`.

## Rules for working here (current)
- During early development Kris said: commit freely and push to `main`. He will say when to stop pushing to main (once real game nights start: a push redeploys and wipes live rooms).
- Run `npm test` and click through the Test page after a change. A syntax check is not "done".
- Polish matters: it should look and feel like a finished product, close to the original games.

## How it works (design)
- **TV mode = same room (default).** Everyone sits in front of the TV and talks. Phones do secret info and taps. Clues work both ways (Kris, Dec 2026): the phone offers "type it" OR "I said it out loud", in any mode (Codenames, Chameleon, Wavelength). The TV is the rich, stylized screen; phones stay simple, clear and easy to tap.
- **Phones only = maybe not in the same room.** The phone must show everything (board, clues, log, other players) and typed input is fine.
- **Phones fit on one screen.** Main info + main buttons visible without scrolling (aim for about 390x700). Extra info goes in tabs, a collapsible section or below the fold. Board games pop the board up on the phone only when you must place something (or tap View board). Think about real play: what does each person need right now, on the TV vs on their phone? Do not crowd.
- **Later ideas (Kris):** a private custom word pack for his friend group (Codenames, Chameleon); a solid 3D Catan board on the TV (correct hexes, 6/8 red, right token counts), in a simple version for Clean and a fancy one for Themed.
- **Looks:** see "Looks (skins)" below. Themed is the default (Kris, Dec 2026); Clean is the light minimal one; the original dark neon look is kept as "Party". The home page / join page has its own style, picked on the home page (`pg:hub`): Party (default), Clean, Game night (`body.hub-night` in shell.css). New rooms start Themed (`pg:look2`). Kris wants to keep all three home options. Loading the site always shows the home page; only a page reload puts the TV back in its room (or tap the "Return" card).
- **Hub sections.** The home page groups games into sections (Party, Words and clues, Hidden roles, Card games, Board games) from `SECTIONS` / `SECTION_OF` in server.js. A new game goes in a section by adding its id to `SECTION_OF`, or by `section: 'cards'` in its meta. A section with no games is hidden. `NEW_IDS` (or `isNew` in meta) adds a NEW ribbon. Favorites show first. The hub has a player-count filter (`pg:hubn`) that dims games that do not fit, and a Looks sheet for the page style and the list layout (`pg:hublay`: sections, shelves, list). UI builders live in `public/js/hub.js`.
- **Spotlight (TV home).** On a wide screen held sideways (900px+ landscape: TV, laptop, tablet) the home opens on Spotlight (`public/js/spotlight.js`, `public/css/spotlight.css`; Kris picked it Dec 2026): one big game in its own colors, a row of every game along the bottom, section tabs, the player-count stepper, a Spotlight / List toggle, "Have a code?" and a ⋯ menu (Phones only, Looks, Test mode). Arrow keys or a remote: left/right picks, up/down changes section, Enter plays. List is the sections page above; it gets a "▶ Spotlight" chip to go back. The pick is per device (`pg:hubview`: spotlight or list). Phones always get List. Section pick and player count are shared by both views; in Spotlight the count hides games that do not fit and a "+N more games" card clears it. Sizes use `--su` (1% of a 16:9 screen) so it scales with the TV.
- **Site name.** The name, the logo's two words and the home tagline live in `public/js/brand.js` (`window.BRAND`). Change them there for a rename; it fills every `data-brand="logo"` / `data-brand="tagline"` element and the page title. Not covered: test.html's title, the server log line, the Render URL and the repo name.
- **Game first, then room.** Hub lists games. Click one and a room is made for it. After a game, "Back to lobby" keeps the room, players and code: play again or change game.
- **Two modes.** TV mode (default on every device, phones included; Kris, Dec 2026): the hub is opened on a laptop cast to a TV; that device is a **screen** (shared view, never plays). Phones scan the QR and play. Phones only: no TV, the phone that picked the game is the host; phone screens must then also show the shared info.
- **Join.** QR goes to `/join?room=ABCD` with the code filled in; the player types a name.
- **Host.** First phone to join is host. Host (phone) or the TV can: start, change game, edit settings, back to lobby, restart, make someone else host, remove a player. Every phone can leave (⋯ menu).
- **Rejoin.** Players have a stable id and a token (saved in localStorage `pg:player`). Reload or reopen = silent resume. Typing the same name in the same room also takes the seat back if that player is disconnected, but only in the lobby. Mid-game a seat can hold a secret, so a new phone with that name waits (`room:claimWait`) until the host or TV answers `room:claimAnswer` (room state `claims`). The real phone coming back with its token drops the claim. Lobby seats are held 3 min (`HOLD_MS`); in a running game the seat is held until the game ends or the host removes them. Host who is away 60 s hands host to the next player.
- **Render free tier.** Sleeps after ~15 min with no HTTP traffic. While anyone is in a room and something happened in the last hour, each client fetches `/health` every 4 min, so it stays awake during play and sleeps after. Rooms are lost on restart/deploy.

## Looks (skins) - Dec 2026
The room has a look, picked by the TV or host in Settings (top of the sheet) or the ⋯ menu: **Themed** (default), **Clean**, **Party**. Phones follow the room's look. Board games also get a **3D board** toggle (TV only, `meta.board3d: true`), which works with any look.
- `<body>` gets `skin-clean` | `skin-themed` | `skin-party`, plus `g-<gameId>` while a game is picked, plus `board-3d` when on. Server: `room.skin`, `room.board3d`, socket `room:look {skin, board3d}`.
- **Party** = the original dark neon look. Every game's existing CSS is the Party look; keep it as the base rules.
- **Clean** = light and calm (like a modern app): background #e9ecf2, white cards with soft shadows, ink #171a2e, muted #5a5f7a, accent #5b4cf0. Keep the game's meaning colors (team red/blue, liberal blue/fascist red) but flat: no glows, spinning rays, heavy gradients or textures. Phones light too.
- **Themed** = dressed as the game's world, close to the real game (Codenames: wood table + paper cards; Quiplash: bright cartoon game show; Wavelength: 70s retro dial; Chameleon: jungle; Secret Hitler: 1930s propaganda poster paper; Catan: parchment + sea). Phones use the same palette, kept simple.
- Shell variables (base.css) that skins swap: `--bg --bg-2 --bg-3 --panel --panel-2 --line --ink --muted --dim --soft --card --input-bg --ghost --ring --accent --accent-dark --accent-ink --tile-bg --tile-dark --tile-ink --toast-bg --toast-ink --glow --shadow`. A game sets its Themed shell colors in its own CSS: `body.skin-themed.g-<id> { --bg: ...; --accent: ...; }` (lobby, sheets and buttons then match the game).
- Game CSS overrides: `body.skin-clean .xx-tv { ... }`, `body.skin-themed .xx-tv { ... }`. Never rely on `var(--ink)` being white: in Clean it is dark.

## Sound
- `public/js/sound.js`: TV only. Files in `public/audio/sfx/<name>.mp3` and `public/audio/music/<mood>/*.mp3` (listed by `/api/audio`, credits in `public/audio/CREDITS.md`). Missing files fall back to generated sounds. Sound button (top left on the TV) = on/off + music and effects volume.
- Music moods: folders `lobby, writing, chill, spy, quirky, playful, dreamy, tense, island, results` (plus Secret Hitler's `secret-<theme>`), and per-game mixes built in sound.js (MIX) from songs in several folders: `casino` (Wits & Bets), `gameshow` (Quiz Night), `frantic` (Taboo), `jungle` (Chameleon), `retro` (Wavelength), `cozy` (Mind Match). The shell plays `lobby` in the lobby and `results` at game over. A game picks the mood in its client: `PG.register(id, { mood: 'spy' })` or `music(view) { ... }`. Music ducks under big sounds (DUCK table). The TV shows a now-playing note when a song starts; the Sound sheet can skip, remove and bring back songs, and switch music off per game.
- Sound effects: in a client `tv()` render call `api.sfx(name, opts)` (TV only; opts `{ rate, vol, force }`) by comparing `api.prev` with `view`. It only fires on the first draw of a new view (`api.fresh`), so room updates don't replay sounds. Names: `join start ding pop win bad wrong buzz correct tick tock timeup reveal vote cheer applause score dice build upgrade card chip chips coin cash trade robber steal flip slide skip lock policy sting needle dial riser drumroll heartbeat jail gavel phase transition`. Each game can have its own voice: `public/audio/sfx/<gameId>/<name>.mp3` plays instead of the shared file (generated by `tools/make-sfx.py`, needs numpy + ffmpeg). The shell plays `transition` (the game's own, else the soft `phase` chime) on phase changes unless the game sets `quietPhases: true`, and ticks the last 5 s of the soonest `[data-ends]` countdown unless the game sets `quietTicks: true` or the element has `data-quiet`. `whoosh` is remapped to `transition`; don't use it.
- Dead phones: a game can export `autoSkip(state, pid, ctx)` -> true if it changed state. server.js calls it for a player whose phone has been gone `AWAY_MS` (default 40000; tests use 1500). startGame refuses above `meta.max` players.
- Host skip: room state `skip` = { player: game has autoSkip, step: game has actions.forceSkip }. The ⋯ menu shows "Skip a stuck player" (`room:skipTurn` {playerId}, runs autoSkip now) or "Skip this step" (forceSkip). Secret Hitler never plays a card or votes for an away player: votes and policy picks wait for the host, and a skipped government counts as failed.
- Host buttons that end a round (back to lobby, restart, skip a question, reveal early) ask first: put `data-confirm="text"` on a `[data-act]` button.
- TV text: read from the couch. Use `--t-min` (2.2u) for any text, `--t-body` (2.5u) for lines people read, `--t-key` (3.2u) for the main line. Shared pieces (chips, player rows, badges, game-over stats, toasts) already use them on the TV. The lobby How to play fits itself (2.6u down to 1.9u, then folds the last steps).

## Test mode (bots)
- `/test.html` (linked from the hub): pick game, players, your phones, mode, look -> TV + your phone(s) + bots. Bots play by themselves (speed: pause/slow/normal/fast, Step). 👁 opens any bot's phone, 🤖 toggles a bot off so you play it.
- Server: test rooms (`room.test`), `room:addBots`, `room:testBot`, `room:testSpeed`, `room:testStep`, `room:testSeat` (gives a bot seat's token so the Test page can open its phone at `/?seat=CODE&token=...`).
- A game supports bots by exporting `bot(state, botId, ctx)` -> `{ type, ...payload }` (one move) or `null`. Bots may read the whole state. One bot move per tick.

## Files
- `server.js` core: rooms, players, lobby, settings, host tools, rejoin, game engine, QR (`/qr/ABCD.svg`), `/api/games`, `/api/join-info`, `/health`, `/join`.
- `games/<id>.js` one file per game: rules, settings, per-viewer views. Auto-loaded (files starting with `_` are skipped). `games/_util.js` helpers. `games/data/` word lists etc.
- **Fast loading (server.js "fast loading").** Text files go out brotli/gzip compressed (Node zlib, no package). index.html is sent with `?v=<size+time>` on every local script and style, and those links are cached for a year; a changed file gets a new `?v=` by itself, so there is nothing to bump by hand. Add new game files to index.html as plain `/games/x.js` links. Audio is cached for a day. sound.js fetches shared sounds on the first tap and a game's own sounds (`sfx/<id>/`, `sd-*`, `cg-*`, see `OWN_SOUNDS`) only once that game is picked. Render's free plan sleeps after 15 minutes idle, so the first visit after that waits about a minute.
- `public/index.html` the one page. `public/css/base.css` design system (buttons, inputs, panels, avatars, sheets, toasts, TV scale unit). `public/css/shell.css` hub, join, lobbies. `public/css/spotlight.css` + `public/js/spotlight.js` the Spotlight home, `public/js/brand.js` the site name.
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
- `api.render` patches the DOM (morph, Dec 10 2026), it does not replace it: unchanged nodes stay, so animations and one-time effects do not re-fire on updates. Inputs with `data-keep` keep typed text; focus is kept. Classes starting `fx-` (added by fx.js) survive re-renders.
- Countdown: `<span data-ends="<ms>"></span>` is ticked by the shell (gets `.urgent` under 10 s).
- TV root has `--u` = 1% of a 16:9 frame. Size TV things as `calc(var(--u) * N)` so they scale on any TV.
- Prefix every CSS class with the game's short prefix (`cn-`, `ch-`, `co-`).

## Games
- **Quiplash** (`quiplash`): two prompts each, head-to-head votes, QUIPLASH bonus, jinx, safety quips, Last Lash. Custom prompts.
- **Codenames**: team pick, spymaster key on phone, clue typed or said out loud + number (any mode), pointing, guess limits, assassins, timer, word packs + custom words, 4x4.
- **Chameleon**: 29 topic cards, secret card flip, typed or spoken clues with a big TV spotlight and "your turn in N" on phones, vote + revote, Chameleon guess, points (escape 2, caught+right 1, caught+wrong 1 each to others).
- **Wavelength** (`wavelength`): psychic sees the target, types the clue or says it out loud, guessers drag the dial needle; 4/3/2 bands; custom spectrums.
- **Secret Hitler** (`secret`): 5-10 players, full rules, "Theme" setting (Secret Hitler, Secret Mob Boss, Secret Kraken (Pirates vs Fish), Secret Alien, Secret Vampire, Secret Krampus (Elves vs Goblins), Secret Zombie (Survivors vs Zombies), Secret Outlaw (Lawmen vs Outlaws), Secret Dragon (Knights vs Cultists), Secret Supervillain (Heroes vs Villains), Secret Fat Cat (Dogs vs Cats), Secret Ninja (Samurai vs Ninjas), Secret Robot (Hackers vs Robots), Secret Mummy (Explorers vs Mummies), Secret Tyrant (Senators vs Plotters), Secret Witch (Wizards vs Witches), Vikings vs Packers) from THEMES in games/secret.js. Each theme has its own words, emblems, palette, display font, TV background art (Themed look), its own music folder (`public/audio/music/secret-<theme>/`, original songs) and sounds (`public/audio/sfx/sd-<theme>-<event>.mp3`). Dark themes also give phones a dark shell. The client gives the shell three hooks: `themeOf(settings)` (sets `body[data-gtheme]`), `lobbyMeta(meta, settings)` (lobby name, tagline, how-to) and `art(settings)` (lobby art). `node test/secret-themes.js` renders every screen of every theme. "Night phase" setting (Auto/On/Off, 15s default): everyone closes eyes, fascists see each other (Hitler sees them only in 5-6 players).
- **Werewolf** (`werewolf`): 5-16 players, an original werewolf-genre game (own names, art and words). Roles: wolves, seer, healer, hunter, witch, fool, villagers, plus optional Elder (lives through the first bite) and Cursed (joins the wolves if bitten), both off by default. Big games use tighter, then 3-column, target lists on phones. Night (wolves pick a bite on phones, the seer checks, the healer protects, the witch brews), dawn reveal, day talk, vote with revote, hunter's last shot. Settings include Theme (Werewolf, Yeti Lodge, Camp Slasher, Masquerade, Wolf in Wool), Peaceful first night and TV narrator (speech, off when muted). Looks: PALETTES and LOOK in public/games/werewolf.js (pick which option each theme uses), CSS prefix `ww-`, dark phone shell per theme in werewolf.css. Music: `public/audio/music/ww-<theme>-night/` and `ww-<theme>-day/`; sounds `public/audio/sfx/ww-<theme>-<night|dawn|death|vote|reveal|banish>.mp3` (made by werewolf-audio-synth.py, original). `node test/werewolf.js` checks rules, leaks, bot games and every screen.
- **Catan** (`colonists`, CSS prefix `co-`): full base rules, 6 maps incl. 5-6 player board, rule settings, trades with counter offers. Shown as "Catan" (renamed from Colonists, Dec 2026).

## Shell features
- Emoji + color picked on the join screen (`pg:look`), changeable by tapping your avatar in the phone lobby (`room:profile`). `PG.avatar` shows emoji for any player id/name.
- Sound: see "Sound" above (real music per game and phase, sound effects, volume sheet on the TV).
- Session wins (★) in the lobby; Play again / Restart = rematch.

## Roadmap (from Kris + Milo brief, Dec 2026)
- Maybe later: Fibbage-style bluff game (reuse Quiplash), Just One, Two Truths and a Lie. Big maybe: Monopoly.
- Cut: Trivia, Draw & Guess, Blank Slate, Heads Up, Telestrations, Mafia, any drawing games.
- Naming: use real game names (friends-only project), including Catan.
- Back burner: game-night leaderboard that crowns a champion across games.
- Catan has a "Confirm placements" setting (default on): preview, then big green confirm for setup, roads, settlements and robber. Chameleon confirms votes and has a staged 8 s accuse reveal (accuseAt + verdict in the view). Catan setup with Confirm on: settlement + road take one confirm (action `settleRoad`); the 3D board falls back to 2D when three.js can't load. Wavelength refuses clues with numbers or spectrum words.
- Shared game feel lives in `public/js/fx.js` (tap pop, haptic, TV confetti, score count-up, rank slide, game-over slow reveal bottom-to-top then winner pop, phone score fold in TV rooms, host idle nudge in app.js); per-game animations are CSS at the bottom of each game's CSS file. TV plays a turn chime when whoever is up changes. Progress notes for the Dec 10 batch: `BATCH-PROGRESS.md`.
- Tests: `npm test` (core), `node test/secret.js`, `node test/werewolf.js`, `node test/colonists.js`, `node test/bots.js` (every game plays itself with bots), or `npm run test:all`.

## Parked: Luke's Big Boss (Dec 2026)
Luke's game is a separate React app at https://big-boss-slp4.onrender.com (host: /host, join: /join, 4-letter code, same TV + phones idea; green + gold). Kris removed the hub tile for now and may get his GitHub repo. The hub supports link tiles: put `{ id, name, by, tagline, url, joinUrl, color }` in `EXTERNAL` in server.js and re-add the tile code (renderHub) if wanted. Merging his game into this site needs his source.

## Dec 10 2026 feedback round (done)
- Just One is shown as **Mind Match** (id stays `justone`). Palette cream #FFFFC7, ink #473335, red #B0413E, peach #FCAA67, teal #548687; two-heads logo; no amber.
- Fibbage: midnight indigo #23235A, cream #FFF6E5, coral #FF6B5B truth stamp, periwinkle #7C7CE4. Reveal shows voter chips with letters; About You star pick labeled (+200).
- Taboo: original purple gradient #150D40 to #695AB2, coral #F26873. Buzz note shows only when fresh (<3 s) with a small flash.
- Wits & Bets: felt spots, chips land live (view `chips`). Phone bet screen fits one screen.
- Quiz Night: full 200 only within 1 s (`GRACE_SECS = 1`). One-spotlight stage.
- Codenames: new built-out logo. Monopoly is Milo's (do not touch).

# Party Games

Jackbox-style party game site. Node + Express + Socket.IO, no database, no build step. Rooms live in memory. Live on Render (free tier, auto-deploys from `main`): https://party-games-107q.onrender.com/ . Repo: https://github.com/Kristopher235/Party-Games

Part of Kris's personal folder, not Everbearing work. See `..\CLAUDE.md`.

## How it works (the design)
- **Game first, then room.** Home (the hub) lists the games. Click one and a room is created for it. The room stays open after the game: "Back to lobby", then play again or change game, same players, same code.
- **Two modes.** TV mode (default): the hub is opened on a laptop that is cast to a TV. That device is a **screen**. It shows the shared view and never plays. Phones scan the QR code and play. Phones only mode: no TV, the phone that picked the game is the host and everyone plays on their phone.
- **Join.** QR code goes to `/join?room=ABCD`. Room code is filled in, player types a name. Typing the site URL on a phone also works (hub has a "Joining a game?" link to `/join`).
- **Host (VIP).** The first phone to join is the host. The host phone or the TV screen can Start, Change game, Back to lobby. Host leaves = next player becomes host.
- **Screen is a spectator.** Server sends the TV the same public view a non-playing watcher gets (no secret words, no spymaster colors, no hands). Phones get the private views.
- **Rejoin.** A phone that locks or drops keeps its seat for 3 minutes (`GRACE_MS`). Quick drops reconnect on their own (Socket.IO connection state recovery). If the page was closed or reloaded, typing the same name in the same room code takes the seat back (`reclaimSeat` swaps the old socket id for the new one everywhere in the game state). The browser remembers the last name and code (`localStorage.pgLast`, 6 hours): the join form is prefilled and the hub shows a one-tap "Rejoin" button. After 3 minutes the seat is released: in a lobby they just join again, in a running game they come back as a watcher. A name already used by a connected player is refused. None of this survives a server restart (rooms are in memory).

## Run it
```
npm install
npm start          # http://localhost:3000   (or double-click start.bat)
npm test           # backend checks, starts its own server
```
When it runs locally the QR code uses the laptop's Wi-Fi address, so a phone on the same Wi-Fi can scan it.

**Test box.** On localhost a yellow "Test" button shows bottom right. It opens `/test.html`: pick mode (TV + phones or Phones only), game, player count, Start room. Every seat is a real window (TV screen plus phone-sized players). Buttons: Start game, Back to lobby, + Player. Auto start is on by default. On a phone it shows one window at a time with tabs. On the live site the button only shows after opening any page with `?test=1` (`?test=0` turns it off).

URL options: `/join?room=ABCD&name=Kris&auto=join`, `/?autoscreen=1&game=chameleon`, `/?autophones=1&game=chameleon&name=Kris`. The Test page uses these.

## Files
- `server.js` registry `GAMES` (add a game here), room/role plumbing (`io.on('connection')`, `launchGame`, `dropMember`), and all rules for Codenames, Chameleon, Colonists. Routes: `/join`, `/qr/ABCD.svg`, `/api/games`, `/api/join-info`, `/health`.
- `public/index.html` one page, one `<section class="view">` per screen: hub, join, tv-lobby, lobby (phone), codenames, chameleon, colonists.
- `public/client.js` all client logic. Top part = shell (hub, join, lobbies). Rest = per-game screens. `public/style.css`. `public/test.html` the Test page.
- `test/smoke.js` backend checks. `start.bat` double-click to run locally. `render.yaml` Render config.
- `COLONISTS_TEST=1` env var turns on a server test hook (give resources, force dice).

## Rules for working here
- Work on a branch. Never push to `main` without Kris saying so. A push to `main` redeploys the live site.
- Run `npm test` and click through the Test page after any change. A syntax check is not "done".
- Keep it one server file and plain JS until Kris says otherwise.
- Games wanted: Codenames, Colonists (call it Catan or Colonists), Chameleon. More later, easy ones.

## Not done yet (polish pass, Opus)
- TV views are the phone screens with the buttons hidden. They need real designs: bigger type, board-centered layouts, per-game TV screens.
- Phones in TV mode still show the full shared view. They should show only a controller (your hand, your role, your buttons).
- Whole look and feel, sounds, animations, assets. Game rule review and bug hunt for all three games.
- More games.

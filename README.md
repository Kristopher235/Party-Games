# Party Games

A Jackbox-style party game site. Pick a game on the hub, get a room code and a QR code, and everyone joins from their phone.

Two modes:
- **TV mode:** open the site on a laptop and cast it to a TV. The TV shows the shared screen. Phones scan the QR code, type a name, and play.
- **Phones only:** no TV. Everyone plays on their own phone. The phone that picked the game is the host.

The first phone to join is the host and presses Start. A phone that locks its screen keeps its seat for 3 minutes. If it gets kicked out anyway, typing the same name and room code gets the seat back, and the site remembers both.

## Games

- **Quiplash:** answer funny prompts, the room votes head to head.
- **Codenames:** spymasters give one-word clues, teams find their agents.
- **Chameleon:** everyone knows the secret word except the Chameleon.
- **Wavelength:** one psychic, one clue, everyone guesses on the dial.
- **Secret Hitler:** hidden roles, elections and policies (rename it in settings).
- **Catan:** the island trading game with custom maps, rule settings and counter offers.

Every game has a Settings sheet in the lobby (custom words and prompts, timers, rule tweaks) and three looks: Themed (default), Clean and Party. Music and sound play from the TV (credits in `public/audio/CREDITS.md`).

## Sharing it with friends

- Live site: https://party-games-107q.onrender.com/ . Open it on the laptop or TV, pick a game, and friends scan the QR code (or go to the site, tap "Joining a game?", and type the 4-letter code).
- The free Render server sleeps after about 15 minutes with nobody on it. The first load after that takes up to a minute. Open the site a couple of minutes before game night.
- While a room is open the page pings the server every 4 minutes, so it stays awake during play.
- Every push to `main` redeploys the site and wipes all open rooms. Do not push during a game night.
- A phone that locks its screen keeps its seat for 3 minutes. If it still drops, type the same name and room code to get back in.

## Tech

Node.js + Express + Socket.IO. No database. Rooms live in memory on the server, so restarting the server clears all rooms. That is fine for a party game and keeps the free Render tier simple.

## Play locally

```bash
cd party-games
npm install
npm start
```

Open http://localhost:3000 (or double-click `start.bat`). To test without phones, open **Test mode** from the link at the bottom of the hub (`/test.html`): pick a game and a player count, and you get the TV, your own phone and bots that play by themselves. Tap 👁 on a bot to see its phone. Run `npm test` for the backend checks. For a release, run `npm run test:complete` to cover all test scripts, including the additional game rules, live settings and bot games. This is an opt-in check and can take several minutes; it does not replace interactive browser QA.

## Deploy to Render

### Option A: From a Git repo (recommended)

1. Push this folder to a GitHub repo.
2. In Render, click New, then Web Service, and pick that repo.
3. Set these values:
   - Runtime: Node
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Plan: Free
4. Click Create Web Service. Render installs dependencies, starts the server, and gives you a URL like `https://party-games.onrender.com`.
5. Share that URL. Everyone opens it on their phone or laptop, no install needed.

A `render.yaml` is included, so you can also use Render Blueprints: New, then Blueprint, pick the repo, and Render creates the same free web service from that file.

### Option B: Deploy from this folder without Git

Render deploys from a repo, so the shortest path is still to create a GitHub repo and push this folder, then follow Option A. If you use the Render CLI or a manual upload flow, upload the whole folder except `node_modules`, then run `npm install` and `npm start` with the `PORT` environment variable set by Render.

Note: Render sets `PORT` automatically. The server reads `process.env.PORT`, so do not hardcode a port.

## More

How each game plays is shown in its lobby (How to play). Code layout and how to add a game: see `CLAUDE.md`.

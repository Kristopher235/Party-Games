# Party Games

A Jackbox-style party game hub. One URL works for the host screen (TV or laptop) and for every player's phone.

Players join with a 4-letter room code and a name, exactly like Jackbox. The host creates a room, shares the code, and picks a game.

## Games

- **Codenames (playable now):** the full game. 5x5 board of 25 words from a 240-word list. Server assigns 9 red, 8 blue, 7 neutral, and 1 assassin. Red starts. Players join Red or Blue and can toggle Spymaster. Spymasters see all card colors, operatives see only words. The spymaster submits a one-word clue plus a number. Operatives tap cards to guess. A correct guess keeps the turn going until guesses run out, a wrong team color or neutral card ends the turn, and the assassin ends the game instantly and that team loses. Remaining counts, turn, clue history, a win screen, New Board (host only), and Back to Lobby are all included.
- **Chameleon (playable now):** 3 to 8 players per round. If more than 8 players are in the room, only the first 8 who joined play; everyone else watches. The server picks a random category and secret word from a 10-category word bank, and one player is secretly the Chameleon. Everyone else sees the secret word; the Chameleon sees only the category. Players take turns giving a one-word clue about the secret word (the clue cannot be the secret word itself) while the Chameleon bluffs. After all clues, everyone votes on who the Chameleon is (no voting for yourself). A tie vote means the Chameleon escapes and wins. If the wrong player is voted out, the Chameleon wins immediately. If the Chameleon is caught, they get one chance to guess the secret word: guess right and the Chameleon wins the round, guess wrong and the other players win. Round wins are tracked on a scoreboard. The host starts new rounds and can send everyone back to the lobby.
- **Trivia Blitz: Coming soon.** Locked card on the game-select screen.
- **Draw & Guess: Coming soon.** Locked card on the game-select screen.
- **More games: Coming soon.** Locked placeholder card, so new games can be added later without changing the lobby.

## Tech

Node.js + Express + Socket.IO. No database. Rooms live in memory on the server, so restarting the server clears all rooms. That is fine for a party game and keeps the free Render tier simple.

## Play locally

```bash
cd party-games
npm install
npm start
```

Open http://localhost:3000 in one tab and create a room. Open the same URL in a second tab, or on your phone on the same Wi-Fi (use your computer's local IP, for example http://192.168.1.10:3000), and join with the 4-letter code.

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

## How to play Codenames

1. The host creates a room and shares the 4-letter code.
2. Everyone joins with the code and a name.
3. Each player taps Join Red or Join Blue. One player per team checks "I am a Spymaster".
4. The host taps Codenames.
5. The red spymaster gives a one-word clue and a number. Red operatives tap cards to guess.
6. Find all of your team's words before the other team does, and never tap the assassin.
7. When a team wins, the host can tap New Board for a fresh board, or Back to Lobby to pick a game again.

## How to play Chameleon

1. The host creates a room and shares the 4-letter code.
2. Everyone joins with the code and a name. You need at least 3 players; if more than 8 join, only the first 8 play the round.
3. The host taps Chameleon. The server picks a secret word and one player is secretly the Chameleon.
4. Everyone except the Chameleon sees the secret word and the category. The Chameleon sees only the category.
5. Players take turns giving a one-word clue about the secret word. The clue cannot be the secret word itself. The Chameleon bluffs with a plausible word.
6. After all clues, everyone votes on who they think the Chameleon is. You cannot vote for yourself. A tie vote means the Chameleon escapes and wins.
7. If the wrong player is voted out, the Chameleon wins immediately. If the Chameleon is caught, they get one chance to guess the secret word: guess right and the Chameleon wins, guess wrong and the other players win.
8. Round wins are tracked on the scoreboard. When a round ends, the host can tap New Round for a fresh word and a new Chameleon, or Back to Lobby to pick a game again.

## Files

- `server.js`: Express server, Socket.IO rooms, and all Codenames and Chameleon rules.
- `public/index.html`: Single-page app: home, lobby, game select, Codenames.
- `public/style.css`: Dark Jackbox-style UI, phone-friendly.
- `public/client.js`: Socket.IO client, lobby, teams, clues, guessing, voting, win screens.
- `package.json`: Start script is `node server.js`.
- `render.yaml`: Free Render web service, build `npm install`, start `npm start`.

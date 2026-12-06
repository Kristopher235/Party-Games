# Party Games

A Jackbox-style party game site. Pick a game on the hub, get a room code and a QR code, and everyone joins from their phone.

Two modes:
- **TV mode:** open the site on a laptop and cast it to a TV. The TV shows the shared screen. Phones scan the QR code, type a name, and play.
- **Phones only:** no TV. Everyone plays on their own phone. The phone that picked the game is the host.

The first phone to join is the host and presses Start. A phone that locks its screen keeps its seat for 3 minutes. If it gets kicked out anyway, typing the same name and room code gets the seat back, and the site remembers both.

## Games

- **Codenames (playable now):** the full game. 5x5 board of 25 words from a 240-word list. Server assigns 9 red, 8 blue, 7 neutral, and 1 assassin. Red starts. Players join Red or Blue and can toggle Spymaster. Spymasters see all card colors, operatives see only words. The spymaster submits a one-word clue plus a number. Operatives tap cards to guess. A correct guess keeps the turn going until guesses run out, a wrong team color or neutral card ends the turn, and the assassin ends the game instantly and that team loses. Remaining counts, turn, clue history, a win screen, New Board (host only), and Back to Lobby are all included.
- **Chameleon (playable now):** 3 to 8 players per round. If more than 8 players are in the room, only the first 8 who joined play; everyone else watches. The server picks a random category and secret word from a 10-category word bank, and one player is secretly the Chameleon. Everyone else sees the secret word; the Chameleon sees only the category. Players take turns giving a one-word clue about the secret word (the clue cannot be the secret word itself) while the Chameleon bluffs. After all clues, everyone votes on who the Chameleon is (no voting for yourself). A tie vote means the Chameleon escapes and wins. If the wrong player is voted out, the Chameleon wins immediately. If the Chameleon is caught, they get one chance to guess the secret word: guess right and the Chameleon wins the round, guess wrong and the other players win. Round wins are tracked on a scoreboard. The host starts new rounds and can send everyone back to the lobby.
- **Colonists (playable now):** a Catan-style island game for 3 to 4 players. The server builds a random 19-hex island (4 wood, 3 brick, 4 sheep, 4 wheat, 3 ore, 1 desert with the robber) with standard number tokens and 9 harbors (4 generic 3:1 and one 2:1 per resource). Setup runs in snake order: each player places 2 settlements and 2 roads and collects starting resources from the second settlement. On your turn, roll 2 dice: settlements next to the rolled number produce 1 resource, cities produce 2. Rolling a 7 makes players with more than 7 cards discard half, then you move the robber and steal a random resource from a player there. Build roads (1 wood + 1 brick), settlements (1 wood + 1 brick + 1 sheep + 1 wheat) and cities (2 wheat + 3 ore, upgrading a settlement). Trade with the bank at 4:1, 3:1 at a generic harbor or 2:1 at a matching harbor, or post an offer and let another player accept it. Buy development cards (1 sheep + 1 wheat + 1 ore) from a 25-card deck: 14 knights, 5 victory points, 2 road building, 2 year of plenty, 2 monopoly. Knights move the robber and count toward Largest Army (3+ knights, 2 points). Longest Road (5+ roads, 2 points) and Largest Army are tracked live. First to 10 victory points wins. The host can start a new game or send everyone back to the lobby. If a player leaves mid-game their pieces stay but they are skipped, and the game ends gracefully if fewer than 3 players remain.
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

Open http://localhost:3000 (or double-click `start.bat`). To test without phones, click the yellow Test button in the corner. It opens a page with a TV screen and as many fake players as you want. Run `npm test` for the backend checks.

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

## How to play Colonists

1. The host creates a room and shares the 4-letter code.
2. Everyone joins with the code and a name. You need at least 3 players; if more than 4 join, only the first 4 play and everyone else watches.
3. The host taps Colonists. Setup runs in snake order: place a settlement, then a road touching it, twice each. Your second settlement gives you one resource from each tile next to it.
4. On your turn, tap Roll Dice. Tiles with that number produce: settlements give 1 resource, cities give 2. The robber blocks the tile it sits on.
5. Build roads, settlements and cities with the buttons, then tap a glowing spot on the board. Settlements must be at least 2 spaces from any other settlement and connect to one of your roads.
6. Trade with the bank or post an offer for another player to accept. Buy a development card once per turn and play it on a later turn.
7. Rolling a 7 makes everyone with more than 7 cards discard half, then you move the robber and steal from a player next to the new tile.
8. First to 10 victory points wins: 1 per settlement, 2 per city, 1 per Victory Point card, 2 for Longest Road, 2 for Largest Army.

Notes: building and trading can happen any time on your turn, before or after rolling. Opponent settlements do not break your longest road. A development card bought this turn cannot be played until a later turn.

## Files

- `server.js`: Express server, Socket.IO rooms, and all Codenames, Chameleon and Colonists rules.
- `public/index.html`: Single-page app: home, lobby, game select, Codenames.
- `public/style.css`: Dark Jackbox-style UI, phone-friendly.
- `public/client.js`: Socket.IO client, lobby, teams, clues, guessing, voting, win screens.
- `package.json`: Start script is `node server.js`.
- `render.yaml`: Free Render web service, build `npm install`, start `npm start`.

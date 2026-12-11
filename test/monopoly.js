// Monopoly rules check with bots, no server. For 2, 4 and 6 players, 30 games each
// (half with the Free Parking jackpot and GO bonus on):
// - money always reconciles: cash + pot + destroyed - created = $1,500 per player
// - nobody ever holds negative cash
// - every game ends with a winner (no turn limit by default)
// - the token moves the TV animates (lastMove.legs) chain up and end where the token is
// Run: node test/monopoly.js
const mod = require('../games/monopoly');

let fails = 0;
function check(name, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  (' + detail + ')' : ''));
  if (!ok) fails++;
}

for (const n of [2, 4, 6]) {
  const players = ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n).map((id, i) => ({ id, name: 'Bot ' + i, color: '#fff', emoji: '😎', connected: true }));
  let finished = 0, ledgerBad = 0, negative = 0, legsBad = 0, legsSeen = 0, jumps = 0, backs = 0, maxTurns = 0;
  for (let g = 0; g < 30; g++) {
    const on = g % 2 === 1;
    const settings = {};
    mod.settings.forEach((s) => { settings[s.key] = s.default; });
    settings.jackpot = on; settings.goBonus = on;
    const ctx = (actor) => ({ mode: 'tv', settings, players, actor, fail(m) { const e = new Error(m); e.isGameError = true; throw e; }, win() {}, setTimer() {}, clearTimer() {} });
    const st = mod.setup(ctx(null));
    let lastSeq = 0;
    for (let i = 0; i < 40000 && st.phase !== 'over'; i++) {
      let acted = false;
      for (const p of players) {
        const actor = { id: p.id, isController: true };
        const m = mod.bot(st, p.id, ctx(actor));
        if (!m) continue;
        try { mod.actions[m.type](st, actor, m, ctx(actor)); acted = true; break; } catch (e) { if (!e.isGameError) throw e; }
      }
      if (!acted) break;
      const cash = st.order.reduce((a, pid) => a + st.players[pid].money, 0);
      if (cash + st.pot + st.ledger.destroyed - st.ledger.created !== 1500 * n) ledgerBad++;
      if (st.order.some((pid) => st.players[pid].money < 0)) negative++;
      const lm = st.lastMove;
      if (lm && lm.seq !== lastSeq) {
        lastSeq = lm.seq;
        if (lm.legs && lm.legs.length) {
          legsSeen++;
          let at = lm.from, ok = true;
          lm.legs.forEach((leg) => {
            if (leg.from !== at || leg.to < 0 || leg.to > 39) ok = false;
            if (leg.kind === 'jump') jumps++;
            if (leg.kind === 'back') backs++;
            at = leg.to;
          });
          const p = st.players[lm.pid];
          if (at !== lm.to || (!p.bankrupt && p.pos !== lm.to)) ok = false;
          if (!ok) legsBad++;
        }
      }
    }
    if (st.phase === 'over') finished++;
    maxTurns = Math.max(maxTurns, st.turnCount);
  }
  check(n + ' players: 30/30 games finish', finished === 30, finished + '/30, longest ' + maxTurns + ' turns');
  check(n + ' players: money always reconciles', ledgerBad === 0, ledgerBad + ' bad steps');
  check(n + ' players: nobody holds negative cash', negative === 0, negative + ' bad steps');
  check(n + ' players: token move legs chain up and end on the token', legsBad === 0 && legsSeen > 0, legsSeen + ' moves, ' + jumps + ' jail jumps, ' + backs + ' back moves, ' + legsBad + ' bad');
}

// Copy rule: no em dashes in any Monopoly text.
const fs = require('fs'), path = require('path');
const src = ['games/monopoly.js', 'public/games/monopoly.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
check('no em dashes in Monopoly copy', src.indexOf('—') < 0);

console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);

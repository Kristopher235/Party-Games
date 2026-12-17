// Run node tools/bench-broadcast.js against a local npm start (same PORT).
// Add --check to fail if unchanged room updates return. Replay a five-second Wavelength
// drag at 8 updates/s and count JSON payload bytes, excluding protocol overhead.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { setTimeout: sleep } = require('node:timers/promises');
const { io } = require('socket.io-client');

const url = 'http://127.0.0.1:' + Number(process.env.PORT || 3000);
const clients = Array.from({ length: 9 }, () => io(url, { transports: ['websocket'], reconnection: false }));
const [tv, ...phones] = clients;
const next = (socket, event) => once(socket, event, { signal: AbortSignal.timeout(5000) }).then(([data]) => data);
const all = (event) => Promise.all(clients.map((s) => next(s, event)));

async function run() {
  await all('connect');
  tv.emit('room:create', { role: 'screen', gameId: 'wavelength' });
  const { code } = await next(tv, 'room:state');
  for (const [i, phone] of phones.entries()) {
    phone.emit('room:join', { code, name: 'Player ' + (i + 1), look: { emoji: '😎' } });
    await next(tv, 'room:state');
  }
  tv.emit('room:settings', { values: { mode: 'teams' } });
  await all('room:state');
  tv.emit('room:start');
  const [rooms] = await Promise.all([all('room:state'), all('game:view')]);
  const snapshot = JSON.stringify(rooms[0]);
  tv.emit('game:action', { type: 'clue', spoken: true });
  const views = await all('game:view');
  const captain = clients.find((s, i) => views[i].view.me?.isCaptain);
  assert.ok(captain, 'Expected a team captain');

  const values = Array.from({ length: 40 }, (_, i) => i + 1);
  const stats = { views: 0, viewBytes: 0, rooms: 0, roomBytes: 0 };
  let changed = false;
  const received = clients.map((socket) => {
    const seen = [];
    // Count from the first dial view up to (but excluding) the reveal. Each
    // socket drains its own trailing room events before its reveal arrives.
    let measuring = false;
    socket.on('game:view', (payload) => {
      measuring = payload.view.phase === 'guess';
      if (!measuring) return;
      seen.push(payload.view.teamDial);
      stats.views++;
      stats.viewBytes += Buffer.byteLength(JSON.stringify(payload));
    });
    socket.on('room:state', (room) => {
      if (!measuring) return;
      stats.rooms++;
      const json = JSON.stringify(room);
      if (json !== snapshot) changed = true;
      stats.roomBytes += Buffer.byteLength(json);
    });
    return seen;
  });
  for (const value of values) {
    captain.emit('game:action', { type: 'dial', value });
    await sleep(125);
  }
  const reveal = clients.map(async (socket) => {
    let result;
    do { result = await next(socket, 'game:view'); } while (result.view.phase !== 'reveal');
    assert.equal(result.view.teamGuess, values.at(-1));
  });
  captain.emit('game:action', { type: 'guess', value: values.at(-1) });
  await Promise.all(reveal);
  received.forEach((seen) => assert.deepEqual(seen, values));
  assert.equal(changed, false, 'Unexpected room change during drag');
  console.log({ ...stats, totalBytes: stats.viewBytes + stats.roomBytes });
  if (process.argv.includes('--check')) assert.equal(stats.rooms, 0, 'Redundant room broadcasts');
}

run().catch((err) => { console.error(err); process.exitCode = 1; }).finally(async () => {
  for (const socket of clients) {
    if (socket.connected) {
      socket.emit('room:leave');
      await next(socket, 'room:left').catch(() => {});
    }
    socket.close();
  }
});

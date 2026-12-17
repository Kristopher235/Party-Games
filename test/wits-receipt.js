// Loopback integration test: node test/wits-receipt.js
const assert = require('node:assert/strict');
const { io: connect } = require('socket.io-client');
const { server, io, rooms } = require('../server');
const { once } = require('node:events');
const clients = [];
let origin;

function match(s, event, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const finish = (err, value) => {
      clearTimeout(timer);
      s.off(event, listener);
      if (err) reject(err); else resolve(value);
    };
    const listener = (value) => { if (predicate(value)) finish(null, value); };
    const timer = setTimeout(() => finish(new Error('timed out waiting for ' + event)), 2500);
    s.on(event, listener);
  });
}
async function client() {
  const s = connect(origin, { transports: ['websocket'], forceNew: true, reconnection: false });
  clients.push(s);
  await match(s, 'connect');
  return s;
}
function onJoin(s, event, data) {
  const joined = match(s, 'room:joined');
  s.emit(event, data);
  return joined;
}
function submit(s, scope, id, value) {
  return s.timeout(2500).emitWithAck('wits:guess', { scope, id, value });
}
async function main() {
  server.listen(0, '::1');
  await once(server, 'listening');
  origin = 'http://[::1]:' + server.address().port;
  const [tv, first, second, third] = await Promise.all(Array.from({ length: 4 }, () => client()));
  const { code } = await onJoin(tv, 'room:create', { role: 'screen', gameId: 'witsbets', test: true });
  const a = await onJoin(first, 'room:join', { code, name: 'Alice' });
  await onJoin(second, 'room:join', { code, name: 'Bob' });
  const c = await onJoin(third, 'room:join', { code, name: 'Charlie' });
  const started = match(first, 'game:view', (d) => d.guessScope);
  tv.emit('room:start');
  const initial = await started;
  const scope = initial.guessScope;
  const room = rooms.get(code);
  assert.equal((await submit(tv, scope, 'screen-only', '12')).status, 'expired');
  assert.equal((await submit(first, scope, 'invalid-large', '1000000000001')).status, 'rejected');
  assert.equal((await submit(first, scope, 'invalid-blank', '  ')).status, 'rejected');
  assert.equal(room.state.guesses[a.you.id], undefined);
  assert.equal((await submit(first, scope, 'first-guess', '10')).status, 'accepted');
  assert.equal((await submit(first, scope, 'newer-guess', '11')).status, 'accepted');
  assert.equal((await submit(first, scope, 'first-guess', '10')).status, 'accepted');
  assert.equal(room.state.guesses[a.you.id], 11, 'duplicate must not overwrite newer guess');
  assert.equal((await submit(first, scope, 'first-guess', '15')).status, 'rejected');
  assert.equal(room.state.guesses[a.you.id], 11, 'same id with different payload must not mutate');
  first.disconnect();
  const resumed = await client();
  const gotView = match(resumed, 'game:view', (d) => d.guessScope === scope);
  const seat = await onJoin(resumed, 'room:resume', { code, token: a.you.token, role: 'player' });
  assert.equal(seat.you.id, a.you.id);
  await gotView;
  assert.equal((await submit(resumed, scope, 'first-guess', '10')).status, 'accepted');
  assert.equal(room.state.guesses[a.you.id], 11, 'receipt survives a fresh socket on the same seat');
  // Old clients use the original event, without a receipt.
  const oldGuess = match(resumed, 'game:view', (d) => d.view.guessedCount === 2);
  second.emit('game:action', { type: 'guess', value: '20' });
  await oldGuess;
  const betting = match(resumed, 'game:view', (d) => d.view.phase === 'bet');
  assert.equal((await submit(third, scope, 'last-guess', '30')).status, 'accepted');
  await betting;
  assert.equal((await submit(third, scope, 'last-guess', '30')).status, 'accepted');
  assert.equal((await submit(third, scope, 'late-guess', '40')).status, 'expired');
  assert.equal(room.state.guesses[c.you.id], 30);
  const restarted = match(resumed, 'game:view', (d) => d.guessScope && d.guessScope !== scope);
  tv.emit('room:restart');
  const newScope = (await restarted).guessScope;
  assert.equal((await submit(resumed, scope, 'stale-restart', '40')).status, 'expired');
  assert.equal(room.state.guesses[a.you.id], undefined);
  const skipped = match(resumed, 'game:view', (d) => d.guessScope && d.guessScope !== newScope);
  tv.emit('game:action', { type: 'skip' });
  const afterSkip = await skipped;
  assert.equal(afterSkip.view.round, initial.view.round, 'skip changes question but keeps round display');
  assert.equal((await submit(resumed, newScope, 'stale-skip', '50')).status, 'expired');
  assert.equal(room.state.guesses[a.you.id], undefined);
  assert.equal((await submit(resumed, afterSkip.guessScope, 'new-question', '60')).status, 'accepted');
  assert.equal(room.state.guesses[a.you.id], 60);
  console.log('PASS Wits receipt: rejection, duplicate vs edited guess, reconnect, legacy client, late stage, restart and same-round skip.');
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => {
  clients.forEach((s) => s.disconnect());
  io.close(() => process.exit(process.exitCode || 0));
});

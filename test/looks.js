// The server never exposes Party as a third room style, including old clients.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { io: connect } = require('socket.io-client');
// This suite does not exercise rejoining; avoid the production 3-minute hold on teardown.
process.env.HOLD_MS = '0';
const { server, io, rooms, GAMES } = require('../server.js');
const waitForRoomState = require('./helpers/wait-for-room-state');

async function main() {
  server.listen(0, '::1');
  await once(server, 'listening');
  const open = async () => {
    const socket = connect('http://[::1]:' + server.address().port, {
      transports: ['websocket'], forceNew: true, reconnection: false, timeout: 4000
    });
    if (!socket.connected) await once(socket, 'connect');
    return socket;
  };
  const results = [];
  for (const gameId of Object.keys(GAMES)) {
    const tv = await open();
    const initial = await waitForRoomState(tv, (r) => r.gameId === gameId, () => tv.emit('room:create', {
      role: 'screen', gameId, skin: 'clean', cleanAppearance: 'light'
    }));
    const phone = await open();
    await waitForRoomState(phone, (r) => r.code === initial.code, () => phone.emit('room:join', { code: initial.code, name: 'Kris' }));
    assert.equal(initial.skin, 'clean', gameId);
    assert.equal(initial.cleanAppearance, 'light', gameId);
    const dark = await waitForRoomState(phone, (r) => r.cleanAppearance === 'dark', () => tv.emit('room:look', { cleanAppearance: 'dark' }));
    assert.equal(dark.skin, 'clean', gameId);
    assert.deepEqual(dark.settings, initial.settings, gameId);
    const themed = await waitForRoomState(phone, (r) => r.skin === 'themed', () => tv.emit('room:look', { skin: 'themed' }));
    assert.deepEqual(themed.settings, initial.settings, gameId);
    // An appearance request while Themed has no effect.
    tv.emit('room:look', { cleanAppearance: 'light' });
    const restored = await waitForRoomState(phone, (r) => r.skin === 'clean', () => tv.emit('room:look', { skin: 'clean' }));
    assert.equal(restored.cleanAppearance, 'dark', gameId);
    assert.deepEqual(restored.settings, initial.settings, gameId);
    const legacy = await waitForRoomState(phone, () => true, () => tv.emit('room:look', { skin: 'party' }));
    const cardTheme = ['holdem', 'president'].includes(gameId);
    assert.equal(legacy.skin, cardTheme ? 'themed' : 'clean', gameId);
    assert.equal(legacy.cleanAppearance, 'dark', gameId);
    if (cardTheme) assert.equal(legacy.settings.table, gameId === 'president' ? 'relay' : 'club-oval', gameId);
    assert.equal(rooms.get(initial.code).code, initial.code, gameId);
    phone.close(); tv.close();
    results.push(gameId);
  }
  assert.deepEqual(GAMES.quiznight.settings.find((s) => s.key === 'look').options.map((o) => o.value), ['show', 'chalk', 'arcade']);
  const tv = await open();
  const oldCrossover = await waitForRoomState(tv, (r) => r.gameId === 'quiplash', () => tv.emit('room:create', { role: 'screen', gameId: 'quiplash', skin: 'party' }));
  assert.equal(oldCrossover.skin, 'clean');
  assert.equal(oldCrossover.cleanAppearance, 'dark');
  const newCrossover = await waitForRoomState(tv, (r) => r.skin === 'themed', () => tv.emit('room:look', { partyLook: true }));
  assert.equal(newCrossover.settings.look, 'cartoon');
  tv.close();
  console.log('Room appearance, live TV/phone synchronization and migrations verified (' + results.length + ' games): ' + results.join(', '));
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => io.close());

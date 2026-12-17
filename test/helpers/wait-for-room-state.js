// Register before sending an action, then observe a fresh matching state.
function waitForRoomState(socket, predicate, action, description, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    function finish() {
      clearTimeout(timer);
      socket.off('room:state', onState);
      socket.off('disconnect', onDisconnect);
    }
    function onState(state) {
      if (!predicate(state)) return;
      finish();
      resolve(state);
    }
    function onDisconnect() {
      finish();
      reject(new Error('Disconnected while waiting for ' + description));
    }
    const timer = setTimeout(() => {
      finish();
      reject(new Error('Timed out waiting for ' + description + ' (' + timeoutMs + 'ms)'));
    }, timeoutMs);
    socket.on('room:state', onState);
    socket.on('disconnect', onDisconnect);
    try {
      action();
    } catch (error) {
      finish();
      reject(error);
    }
  });
}

module.exports = waitForRoomState;

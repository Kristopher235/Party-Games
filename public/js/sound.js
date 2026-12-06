// Sound effects + lobby music for the TV screen. Everything is generated in the browser (no files needed).
// Drop real tracks into public/audio/music/ (mp3/ogg) and the lobby plays those instead.
window.SFX = (function () {
  let ctx = null, master = null, musicGain = null;
  let muted = localStorage.getItem('pg:mute') === '1';
  let musicOn = false, musicTimer = null, nextBar = 0, bar = 0;
  let tracks = null, audioEl = null;

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.5;
      musicGain.connect(master);
    }
    if (ctx.state === 'suspended') ctx.resume();
    if (musicOn) startMusic();
  }
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, unlock, { passive: true }));

  function tone(freq, start, dur, opts = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(freq, start);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(opts.slide, start + dur);
    const v = opts.vol || 0.2;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(v, start + (opts.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(opts.out || master);
    o.start(start); o.stop(start + dur + 0.05);
  }
  function noise(start, dur, vol, out, hp) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp || 6000;
    g.gain.value = vol;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(out || master);
    src.start(start);
  }
  const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // midi note -> Hz

  const SOUNDS = {
    pop(t) { tone(N(84), t, 0.12, { type: 'triangle', slide: N(91), vol: 0.25 }); },
    join(t) { tone(N(76), t, 0.1, { type: 'triangle', vol: 0.2 }); tone(N(83), t + 0.08, 0.16, { type: 'triangle', vol: 0.2 }); },
    whoosh(t) { noise(t, 0.35, 0.18, master, 1200); tone(N(60), t, 0.3, { type: 'sine', slide: N(72), vol: 0.06 }); },
    ding(t) { tone(N(88), t, 0.4, { type: 'sine', vol: 0.18 }); tone(N(95), t, 0.3, { type: 'sine', vol: 0.06 }); },
    start(t) { [72, 76, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.09, 0.25, { type: 'square', vol: 0.07 })); },
    win(t) {
      [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [79, 0.52], [84, 0.64]].forEach(([n, d]) => tone(N(n), t + d, 0.32, { type: 'square', vol: 0.08 }));
      [60, 64, 67].forEach((n) => tone(N(n), t + 0.64, 0.9, { type: 'triangle', vol: 0.08 }));
      noise(t + 0.64, 0.6, 0.08, master, 5000);
    },
    bad(t) { tone(N(55), t, 0.35, { type: 'sawtooth', slide: N(43), vol: 0.08 }); },
    tick(t) { tone(N(96), t, 0.04, { type: 'square', vol: 0.05 }); }
  };
  function play(name) {
    if (muted || !ctx || ctx.state !== 'running' || !SOUNDS[name]) return;
    SOUNDS[name](ctx.currentTime + 0.01);
  }

  // ---- lobby music: a mellow 4-chord loop with bass, keys, a little arpeggio and brushed hats
  const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]]; // Am7 Fmaj7 Cmaj7 G7
  const BPM = 88, BEAT = 60 / BPM;
  function scheduleBar(t) {
    const ch = CHORDS[bar % 4];
    ch.forEach((n) => tone(N(n), t, BEAT * 3.8, { type: 'triangle', vol: 0.025, attack: 0.25, out: musicGain }));
    tone(N(ch[0] - 12), t, BEAT * 1.6, { type: 'sine', vol: 0.09, out: musicGain });
    tone(N(ch[0] - 12), t + BEAT * 2, BEAT * 1.6, { type: 'sine', vol: 0.07, out: musicGain });
    const arp = [ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[2] + 12];
    for (let i = 0; i < 8; i++) {
      if ((bar + i) % 3 === 2) continue;
      tone(N(arp[i % 4]), t + i * BEAT / 2, BEAT * 0.45, { type: 'sine', vol: 0.03, out: musicGain });
    }
    for (let i = 0; i < 8; i++) noise(t + i * BEAT / 2, 0.05, i % 2 ? 0.012 : 0.02, musicGain, 7000);
    bar += 1;
  }
  function pump() {
    if (!musicOn || !ctx) return;
    while (nextBar < ctx.currentTime + 1.5) { scheduleBar(nextBar); nextBar += BEAT * 4; }
  }
  function startMusic() {
    if (!ctx || muted) return;
    if (tracks && tracks.length) {
      if (!audioEl) { audioEl = new Audio(); audioEl.loop = false; audioEl.volume = 0.35; audioEl.addEventListener('ended', () => { audioEl.src = tracks[Math.floor(Math.random() * tracks.length)]; audioEl.play().catch(() => {}); }); }
      if (audioEl.paused) { audioEl.src = audioEl.src || tracks[Math.floor(Math.random() * tracks.length)]; audioEl.play().catch(() => {}); }
      return;
    }
    if (musicTimer) return;
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setTargetAtTime(0.5, ctx.currentTime, 0.5);
    nextBar = ctx.currentTime + 0.1;
    musicTimer = setInterval(pump, 250);
    pump();
  }
  function stopMusic() {
    if (audioEl) audioEl.pause();
    if (!musicTimer) return;
    clearInterval(musicTimer); musicTimer = null;
    if (ctx) musicGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
  }
  function music(on) {
    if (on === musicOn) return;
    musicOn = on;
    if (on) startMusic(); else stopMusic();
  }
  fetch('/api/music').then((r) => r.json()).then((d) => { tracks = d.tracks || []; }).catch(() => { tracks = []; });

  function setMuted(m) {
    muted = m;
    localStorage.setItem('pg:mute', m ? '1' : '0');
    if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
    if (audioEl) audioEl.muted = m;
    if (!m && musicOn) startMusic();
  }
  return { play, music, unlock, setMuted, isMuted: () => muted, ready: () => !!ctx && ctx.state === 'running' };
})();

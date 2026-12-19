// TV music and sound effects, plus a few local feedback cues on phones.
// Real files: public/audio/sfx/<name>.mp3 and public/audio/music/<mood>/*.mp3 (listed by /api/audio).
// Anything missing falls back to a small sound generated in the browser.
// Each game can have its own voice: sfx/<gameId>/<name>.mp3 is played instead of sfx/<name>.mp3 while
// that game is on (SFX.game(id), set by the shell). tools/make-sfx.py makes the generated ones.
// Big moments (win, reveal, sting, buzzers) duck the music for a second so they cut through.
window.SFX = (function () {
  let ctx = null, master = null, sfxGain = null, synthMusic = null;
  const saved = (() => { try { return JSON.parse(localStorage.getItem('pg:sound') || 'null') || {}; } catch (e) { return {}; } })();
  let muted = localStorage.getItem('pg:mute') === '1';
  let musicVol = typeof saved.music === 'number' ? saved.music : 0.3;
  let sfxVol = typeof saved.sfx === 'number' ? saved.sfx : 0.45;
  const SFX_TRIM = 0.75; // effects sit under the music, not on top of it
  let files = { sfx: {}, moods: {}, playlists: {} };
  const buffers = {};
  let filesReady = false, audioRole = null;

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
      // Effects bus: a bit quieter than the slider says, the harsh highs softened, and a gentle limiter so
      // stacked sounds (a sting, a cheer and a laugh together) don't get loud. Kris found some effects shrill and loud.
      sfxGain = ctx.createGain();
      sfxGain.gain.value = sfxVol * SFX_TRIM;
      const soften = ctx.createBiquadFilter();
      soften.type = 'highshelf'; soften.frequency.value = 3800; soften.gain.value = -7;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -20; limit.knee.value = 12; limit.ratio.value = 4; limit.attack.value = 0.004; limit.release.value = 0.2;
      sfxGain.connect(soften); soften.connect(limit); limit.connect(master);
      synthMusic = ctx.createGain();
      synthMusic.gain.value = 0;
      synthMusic.connect(master);
      loadBuffers();
    }
    if (ctx.state === 'suspended') ctx.resume();
    if (mood && !muted) playMood(true);
    bedRefresh();
  }
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, unlock, { passive: true }));

  // ---------------------------------------------------------------- generated fallbacks
  function tone(freq, start, dur, opts = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(freq, start);
    if (opts.slide) o.frequency.exponentialRampToValueAtTime(opts.slide, start + dur);
    const v = opts.vol || 0.2;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(v, start + (opts.attack || 0.01));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(opts.out || sfxGain);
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
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(out || sfxGain);
    src.start(start);
  }
  const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // midi note -> Hz
  // Soft mallet / bell: a sine with a quiet octave, quick attack, smooth decay.
  const bell = (n, t, dur, vol, out) => { tone(N(n), t, dur, { type: 'sine', vol, attack: 0.006, out }); tone(N(n + 12), t, dur * 0.5, { type: 'sine', vol: vol * 0.15, attack: 0.006, out }); };
  const SYNTH = {
    pop(t) { tone(N(84), t, 0.12, { type: 'triangle', slide: N(91), vol: 0.18 }); },
    join(t) { tone(N(76), t, 0.1, { type: 'triangle', vol: 0.15 }); tone(N(83), t + 0.08, 0.16, { type: 'triangle', vol: 0.15 }); },
    // Phase change: soft rising two-note chime (was a noise whoosh).
    phase(t) { bell(79, t, 0.5, 0.06); bell(84, t + 0.09, 0.55, 0.07); },
    ding(t) { tone(N(88), t, 0.4, { type: 'sine', vol: 0.12 }); tone(N(95), t, 0.3, { type: 'sine', vol: 0.04 }); },
    start(t) { [72, 76, 79, 84].forEach((n, i) => tone(N(n), t + i * 0.09, 0.25, { type: 'triangle', vol: 0.12 })); },
    win(t) {
      [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [79, 0.52], [84, 0.64]].forEach(([n, d]) => tone(N(n), t + d, 0.32, { type: 'triangle', vol: 0.12 }));
      [60, 64, 67].forEach((n) => tone(N(n), t + 0.64, 0.9, { type: 'triangle', vol: 0.07 }));
    },
    bad(t) { tone(N(55), t, 0.3, { type: 'triangle', slide: N(48), vol: 0.12 }); },
    timeup(t) { bell(84, t, 0.35, 0.09); bell(79, t + 0.16, 0.35, 0.09); bell(72, t + 0.32, 0.8, 0.11); },
    tick(t) { tone(N(96), t, 0.03, { type: 'sine', vol: 0.05 }); },
    vote(t) { tone(N(81), t, 0.06, { type: 'sine', vol: 0.08 }); },
    reveal(t) { [67, 71, 74].forEach((n, i) => tone(N(n), t + i * 0.1, 0.3, { type: 'triangle', vol: 0.09 })); },
    build(t) { tone(N(45), t, 0.12, { type: 'sine', slide: N(38), vol: 0.25 }); noise(t, 0.05, 0.06, sfxGain, 2500); },
    dice(t) { for (let i = 0; i < 5; i++) noise(t + i * 0.07 + Math.random() * 0.03, 0.04, 0.12, sfxGain, 3000); },
    // Dial: soft ticks that speed up then settle.
    needle(t) { for (let i = 0; i < 12; i++) { const x = i / 11; tone(2600, t + 1.0 * (x < 0.5 ? 2 * x * x : 1 - Math.pow(2 - 2 * x, 2) / 2), 0.025, { type: 'sine', vol: 0.03 }); } bell(84, t + 1.05, 0.2, 0.05); },
    cash(t) { noise(t, 0.04, 0.05, sfxGain, 3000); bell(93, t + 0.07, 0.3, 0.06); bell(98, t + 0.17, 0.55, 0.07); },
    jail(t) { tone(N(43), t, 0.5, { type: 'triangle', slide: N(38), vol: 0.14 }); tone(N(55) * 2.32, t, 0.4, { type: 'sine', vol: 0.04 }); noise(t + 0.3, 0.03, 0.05, sfxGain, 2500); },
    gavel(t) { [0, 0.2].forEach((d) => { tone(420, t + d, 0.12, { type: 'sine', slide: 190, vol: 0.2 }); noise(t + d, 0.02, 0.06, sfxGain, 1200); }); }
  };
  const ALIAS = { timeup: 'bad', cheer: 'win', score: 'ding', upgrade: 'build', card: 'pop', trade: 'ding', robber: 'bad', steal: 'pop', flip: 'pop', policy: 'build', sting: 'reveal', needle: 'tick',
    transition: 'phase', correct: 'reveal', wrong: 'bad', buzz: 'bad', chip: 'tick', chips: 'dice', coin: 'cash', drumroll: 'dice', applause: 'win', heartbeat: 'build',
    riser: 'reveal', dial: 'needle', lock: 'vote', skip: 'pop', slide: 'pop', tock: 'tick' };
  // Old names that now play another sound. Kris disliked the whoosh, so any game still asking
  // for 'whoosh' gets the soft phase chime (or the game's own transition sound) instead.
  const REMAP = { whoosh: 'transition' };
  // A few single sounds that are brighter or louder than the rest (a pure high tone, a hiss), played quieter.
  const TAME = { 'sd-vikings-phase': 0.55, 'sd-alien-law': 0.7, 'sd-heroes-phase': 0.7, 'sd-robots-phase': 0.7, 'sd-robots-vote': 0.75, 'sd-alien-bad': 0.7,
    'fibbage/vote': 0.75, trade: 0.75, score: 0.8, tick: 0.8 };
  // Sounds that duck the music: how far down (0-1) and for how long (ms).
  const DUCK = { win: [0.25, 2600], cheer: [0.3, 2200], reveal: [0.55, 1100], sting: [0.2, 2400], timeup: [0.35, 1300], buzz: [0.4, 900],
    correct: [0.55, 900], wrong: [0.5, 900], drumroll: [0.35, 1800], riser: [0.45, 1300], applause: [0.4, 1800], start: [0.5, 900], jail: [0.5, 900], gavel: [0.5, 900], stamp: [0.5, 1000] };

  // ---------------------------------------------------------------- real files
  // The TV preloads shared and selected-game effects as before. Phones prewarm only the original clips
  // used by their own controller UI (dial detents and Cribbage's score animation); no TV bank on QR join.
  const PHONE_SOUNDS = { wavelength: ['wavelength/tick'], cribbage: ['ding', 'cribbage/peg', 'pop'] };
  const OWN_SOUNDS = { secret: 'sd-', cribbage: 'cg-', holdem: 'cg-', president: 'cg-' };
  const isGameSound = (name) => name.includes('/') || /^(sd|cg)-/.test(name);
  function wanted(name, gid) {
    if (!isGameSound(name)) return true;
    if (!gid) return false;
    return name.startsWith(gid + '/') || (!!OWN_SOUNDS[gid] && name.startsWith(OWN_SOUNDS[gid]));
  }
  function fetchSound(name) {
    if (buffers[name] !== undefined || REMAP[name] || !files.sfx[name]) return;
    buffers[name] = null;
    fetch(files.sfx[name]).then((r) => r.arrayBuffer()).then((ab) => ctx.decodeAudioData(ab)).then((b) => { buffers[name] = b; }).catch(() => {});
  }
  let preloadId = null; // the game picked in the lobby, so its sounds are ready when it starts
  function loadBuffers() {
    if (!ctx || !filesReady) return;
    if (audioRole === 'player') {
      if (!muted) (PHONE_SOUNDS[preloadId] || []).forEach(fetchSound);
    } else if (audioRole === 'screen') {
      Object.keys(files.sfx).forEach((name) => { if (wanted(name, gameId) || wanted(name, preloadId)) fetchSound(name); });
    }
  }
  function setRole(role) {
    if (audioRole === role) return;
    audioRole = role;
    if (role !== 'screen') gameId = null;
    preloadId = null;
    loadBuffers();
  }
  // If a tap beats the tiny clip's decode, play its local click/chime now, never replay it later.
  // Wavelength's recorded detent is built from the same 2400/1200 Hz partials.
  function phoneCue(name, opts) {
    const parts = name === 'wavelength/tick' ? [[2400, 0.012, 0.054], [1200, 0.025, 0.027]]
      : name === 'cribbage/peg' ? [[N(86), 0.10, 0.065], [N(90), 0.14, 0.025]]
      : name === 'ding' ? [[N(88), 0.10, 0.1]]
      : name === 'pop' ? [[N(84), 0.04, 0.07]]
      : null;
    if (!parts) return false;
    const rate = opts.rate || 1, vol = opts.vol ?? 1, t = ctx.currentTime + 0.01;
    if (vol > 0) parts.forEach(([n, dur, level]) => tone(n * rate, t, dur / rate, { type: 'sine', vol: level * vol, attack: 0.002 }));
    return true;
  }
  const lastPlayed = {};
  let gameId = null;
  // opts: { rate: 1.12 (pitch/speed), vol: 0.6, force: true (allow quick repeats) }
  function play(name, opts) {
    opts = opts || {};
    name = REMAP[name] || name;
    if (muted || !ctx || ctx.state !== 'running') return;
    const now = performance.now();
    if (!opts.force && lastPlayed[name] && now - lastPlayed[name] < 120) return; // no machine-gun repeats
    lastPlayed[name] = now;
    if (DUCK[name]) duck(DUCK[name][0], DUCK[name][1]);
    // The game's own voice first, then the shared file, then a shared file it stands in for.
    const key = (gameId && buffers[gameId + '/' + name] && gameId + '/' + name) || (buffers[name] && name) || (ALIAS[name] && buffers[ALIAS[name]] && ALIAS[name]);
    const b = key && buffers[key];
    if (b) {
      const src = ctx.createBufferSource();
      src.buffer = b;
      if (opts.rate) src.playbackRate.value = opts.rate;
      let out = sfxGain;
      const vol = (opts.vol !== undefined ? opts.vol : 1) * (TAME[key] || 1);
      if (vol !== 1) { out = ctx.createGain(); out.gain.value = vol; out.connect(sfxGain); }
      src.connect(out); src.start();
      return;
    }
    if (filesReady) { if (gameId) fetchSound(gameId + '/' + name); fetchSound(name); }
    if (audioRole === 'player' && phoneCue(name, opts)) return;
    const fn = SYNTH[name] || SYNTH[ALIAS[name]];
    if (fn) fn(ctx.currentTime + 0.01);
  }
  // Music dips under a big sound effect, then comes back up.
  let duckUntil = 0, duckTimer = null, duckLevel = 1;
  function duck(level, ms) {
    duckUntil = Math.max(duckUntil, performance.now() + ms);
    duckLevel = Math.min(duckLevel, level);
    applyMusicVol(180);
    clearTimeout(duckTimer);
    duckTimer = setTimeout(function release() {
      if (performance.now() < duckUntil) { duckTimer = setTimeout(release, duckUntil - performance.now()); return; }
      duckLevel = 1; applyMusicVol(900);
    }, ms);
  }
  let rampId = 0;
  function applyMusicVol(ms) {
    if (synthTimer) synthMusic.gain.setTargetAtTime(musicVol * duckLevel, ctx.currentTime, ms / 3000);
    const el = current;
    if (!el) return;
    const from = el.volume, to = musicVol * duckLevel, t0 = performance.now(), id = ++rampId;
    const step = () => {
      if (id !== rampId || current !== el) return;
      const k = Math.min(1, (performance.now() - t0) / ms);
      el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }

  // ---------------------------------------------------------------- music by mood
  // Moods: lobby, writing, chill, spy, quirky, dreamy, tense, island, results.
  // Per-game playlists built from songs in several folders ("folder/file" without .mp3), plus every song in
  // music/<name>/ if that folder exists (tools/get-music.js fills those with new songs for each game).
  const MIX = {
    casino: ['results/hot-swing', 'chill/lobby-time', 'quirky/investigations', 'lobby/life-of-riley'],            // Wits & Bets: lounge, swing
    gameshow: ['writing/faster-does-it', 'quirky/jaunty-gumption', 'chill/easy-lemon', 'lobby/cheery-monday'],      // Quiz Night: bright, thinking
    frantic: ['lobby/pixel-peeker-polka', 'lobby/monkeys-spinning-monkeys', 'playful/silly-fun', 'writing/disco-con-tutti'], // Taboo: fast and loud
    jungle: ['quirky/quirky-dog', 'quirky/marty-gots-a-plan', 'playful/sneaky-snitch', 'playful/call-to-adventure'], // Chameleon: sneaky, jungle-ish
    retro: ['writing/groove-grove', 'chill/wallpaper', 'dreamy/dreamy-flashback', 'dreamy/floating-cities'],        // Wavelength: 70s groove, spacey
    tycoon: ['lobby/fluffing-a-duck', 'results/fun-in-a-bottle', 'quirky/marty-gots-a-plan', 'results/the-show-must-be-go', 'quirky/jaunty-gumption'], // Monopoly: bouncy, a bit of swagger
    // Monopoly editions reuse credited tracks already served by the sound library.
    'mo-hawley': ['secret-west/dust-at-sundown', 'island/thatched-villagers'],
    'mo-fargo': ['chill/lobby-time', 'quirky/investigations', 'chill/wallpaper'],
    'mo-northpole': ['secret-krampus/naughty-list', 'lobby/cheery-monday', 'playful/brightly-fancy'],
    'mo-world': ['secret-egypt/sands-of-the-sphinx', 'secret-ninja/moon-over-the-castle', 'secret-pirates/kraken-tide'],
    'mo-companies': ['writing/funkorama', 'writing/groove-grove', 'results/hot-swing'],
    'mo-lotr': ['catan-middle/achaidh-cheide', 'catan-middle/five-armies'],
    'mo-space': ['secret-robots/neon-override', 'dreamy/dreamy-flashback'],
    'mo-starwars': ['secret-alien/signal-from-beyond', 'secret-heroes/signal-in-the-sky', 'dreamy/floating-cities'],
    'mo-parks': ['island/teller-of-the-tales', 'island/village-consort', 'playful/call-to-adventure'],
    'mo-potter': ['secret-witch/midnight-cauldron', 'secret-vampire/castle-at-midnight', 'secret-dragon/hall-of-the-wyrm'],
    'mo-golf': ['island/beach-party', 'chill/easy-lemon', 'cg-holdem/the-river-card'],
    cozy: ['chill/gymnopedie-no-1', 'dreamy/dreams-become-real', 'playful/brightly-fancy', 'lobby/carefree'],        // Mind Match: warm, calm
    casefile: ['quirky/investigations'],                                                                        // Fibbage: its own sneaky jazz (music/casefile) plus one more
  };
  function mixTracks(m) {
    const all = files.moods;
    const own = all[m] || [];
    const picks = (MIX[m] || []).map((key) => {
      const [dir, file] = key.split('/');
      return (all[dir] || []).find((u) => decodeURIComponent(u).endsWith('/' + dir + '/' + file + '.mp3'));
    }).filter(Boolean);
    return own.concat(picks.filter((u) => !own.includes(u)));
  }
  const FALLBACK = { casefile: 'quirky', tycoon: 'quirky', casino: 'quirky', gameshow: 'chill', frantic: 'lobby', jungle: 'quirky', retro: 'dreamy', cozy: 'chill', writing: 'lobby', quirky: 'lobby', playful: 'lobby', spy: 'chill', dreamy: 'chill', tense: 'chill', island: 'chill', results: 'lobby', chill: 'lobby', 'cg-cribbage': 'chill', 'cg-president': 'quirky', 'cg-holdem': 'chill', 'catan-middle': 'island' };
  // If a board's selections are missing or disabled, fall back to the Classic Monopoly playlist.
  Object.keys(MIX).filter((m) => m.startsWith('mo-')).forEach((m) => { FALLBACK[m] = 'tycoon'; });
  let mood = null, current = null, playingMood = null, playingGame = null, forceNext = false;
  // Within one game the song keeps playing across screens: a new mood (Quiplash writing, then voting) only
  // picks the next song. The music changes right away only at real breaks: a new game, the lobby, game over,
  // the host changing the theme, or a skip.
  const steady = (a, b) => !!a && !!b && a !== 'lobby' && b !== 'lobby' && a !== 'results' && b !== 'results';
  const lastTrack = {};
  // Songs taken out of the rotation (saved on this TV).
  let banned = (() => { try { return JSON.parse(localStorage.getItem('pg:musicOff') || '[]'); } catch (e) { return []; } })();
  const failedTracks = new Set();
  const inRotation = (k) => files.playlists[k] || (MIX[k] ? mixTracks(k) : (files.moods[k] || []));
  const usable = (k) => inRotation(k).filter((u) => !banned.includes(u) && !failedTracks.has(u));
  function tracksFor(m) {
    // An empty explicit queue means silence, never a rejected song from another pool.
    if (Object.hasOwn(files.playlists, m)) return usable(m);
    let k = m, guard = 0;
    while (k && !usable(k).length && guard++ < 4) k = FALLBACK[k];
    return k ? usable(k) : [];
  }
  const fading = new Set(), awaitingInitialFade = new WeakSet();
  function releaseTrack(el) {
    fading.delete(el);
    el.pause();
    el.removeAttribute('src');
    el.load();
  }
  function fadeOut(el) {
    if (!el) return;
    fading.add(el);
    const start = el.volume;
    const t0 = performance.now();
    const step = () => {
      if (!fading.has(el)) return;
      const k = Math.min(1, (performance.now() - t0) / 1200);
      el.volume = Math.max(0, start * (1 - k));
      if (k < 1) requestAnimationFrame(step); else releaseTrack(el);
    };
    step();
  }
  function fadeIn(el, to) {
    const t0 = performance.now();
    const step = () => {
      if (current !== el) return;
      const k = Math.min(1, (performance.now() - t0) / 1500);
      el.volume = to * k;
      if (k < 1) requestAnimationFrame(step);
    };
    step();
  }
  function nextTrack(m) {
    const list = tracksFor(m);
    if (!list.length) return null;
    const choices = list.length > 1 ? list.filter((u) => u !== lastTrack[m]) : list;
    const pick = choices[Math.floor(Math.random() * choices.length)];
    lastTrack[m] = pick;
    return pick;
  }
  // Music can be switched off per game on this TV (saved). The lobby keeps its music.
  let gameNow = null;
  let gamesOff = (() => { try { return JSON.parse(localStorage.getItem('pg:musicGames') || '[]'); } catch (e) { return []; } })();
  const want = () => (gameNow && gamesOff.includes(gameNow) && mood !== 'lobby' ? null : mood);
  function playMood(resumeOnly) {
    if (!ctx || muted || !filesReady) return;
    const m = want();
    if (resumeOnly && !forceNext && current && playingMood === m) {
      const el = current;
      if (el.paused) el.play().then(() => {
        if (current !== el || muted) return;
        // A rejected first play leaves this track at zero. Its next genuine
        // gesture must ramp it up rather than 'playing' indefinite silence.
        if (awaitingInitialFade.delete(el)) fadeIn(el, musicVol * duckLevel);
        announce();
      }).catch(() => {});
      return;
    }
    if (playingMood === m && (m === null || (current && !current.paused) || synthTimer)) return;
    if (!forceNext && current && !current.paused && playingGame === gameNow && steady(playingMood, m)) return; // the next song follows the new mood
    forceNext = false;
    const src = m ? nextTrack(m) : null;
    if (current) { fadeOut(current); current = null; }
    stopSynth();
    playingMood = m; playingGame = gameNow;
    if (!m) { announce(); return; }
    if (!src) { if (m === 'lobby') startSynth(); announce(); return; }
    const el = new Audio();
    el.preload = 'auto'; // TV asks for only this track, never the full playlist.
    el.volume = 0;
    current = el;
    awaitingInitialFade.add(el);
    const retryBroken = () => {
      if (current !== el) return;
      const path = new URL(el.src).pathname;
      if (path) failedTracks.add(path);
      current = null;
      releaseTrack(el);
      playingMood = null;
      playMood();
    };
    const start = (url, fade) => {
      el.src = url;
      el.play().then(() => {
        if (current !== el || muted) return;
        if (fade && awaitingInitialFade.delete(el)) fadeIn(el, musicVol * duckLevel);
        announce();
      }).catch((err) => {
        // Autoplay rejection and a rapid switch's AbortError are not corrupt files.
        if (err?.name === 'NotSupportedError') retryBroken();
      });
    };
    el.addEventListener('error', retryBroken);
    el.addEventListener('ended', () => {
      if (current !== el || muted) return;
      const nextMood = want();
      const next = nextMood ? nextTrack(nextMood) : null;
      if (!next) { current = null; releaseTrack(el); playingMood = null; playMood(); return; }
      playingMood = nextMood;
      start(next, false);
    });
    start(src, true);
  }
  let onTrack = null;
  function announce() { if (onTrack) setTimeout(() => { try { onTrack(nowPlaying()); } catch (e) { /* ignore */ } }, 300); }
  // now: change the song right away even inside a game (the host changed the theme).
  function setMood(m, now) {
    m = m || null;
    if (m === mood) return; // same playlist (a look change in the same game): the song carries on
    if (now) forceNext = true;
    mood = m;
    if (!m) bedName = null;
    playMood();
    bedRefresh();
  }
  // Which game the TV is showing (null in the lobby), for the per-game music switch.
  function setGame(g) {
    g = g || null;
    if (g === gameNow) return;
    gameNow = g;
    if (!g) bedName = null;
    playMood();
    bedRefresh();
  }
  function setGameMusic(g, on) {
    gamesOff = gamesOff.filter((x) => x !== g);
    if (!on) gamesOff.push(g);
    localStorage.setItem('pg:musicGames', JSON.stringify(gamesOff));
    playMood();
    bedRefresh();
  }
  // Skip to another song in the same mood.
  function skip() {
    if (!want()) return;
    playingMood = null; forceNext = true;
    playMood();
  }
  function setBanned(url, off) {
    banned = banned.filter((u) => u !== url);
    if (off) banned.push(url);
    localStorage.setItem('pg:musicOff', JSON.stringify(banned));
    if (off && current && decodeURI(current.src).endsWith(decodeURI(url))) skip();
  }
  const titleOf = (url) => decodeURIComponent(String(url || '').split('/').pop()).replace(/\.(mp3|ogg|m4a)$/i, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  function nowPlaying() {
    if (muted || !current || !current.src || current.paused) return null;
    const path = decodeURI(new URL(current.src).pathname);
    const url = Object.values(files.moods).flat().find((u) => decodeURI(u) === path) || path;
    return { url, title: titleOf(url), mood: playingMood };
  }

  // generated lobby loop, only when there are no music files at all
  const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]];
  const BEAT = 60 / 88;
  let synthTimer = null, nextBar = 0, bar = 0;
  function scheduleBar(t) {
    const ch = CHORDS[bar % 4];
    ch.forEach((n) => tone(N(n), t, BEAT * 3.8, { type: 'triangle', vol: 0.02, attack: 0.25, out: synthMusic }));
    tone(N(ch[0] - 12), t, BEAT * 1.6, { type: 'sine', vol: 0.06, out: synthMusic });
    tone(N(ch[0] - 12), t + BEAT * 2, BEAT * 1.6, { type: 'sine', vol: 0.05, out: synthMusic });
    bar += 1;
  }
  function startSynth() {
    if (synthTimer) return;
    synthMusic.gain.setTargetAtTime(musicVol, ctx.currentTime, 0.5);
    nextBar = ctx.currentTime + 0.1;
    synthTimer = setInterval(() => { while (nextBar < ctx.currentTime + 1.5) { scheduleBar(nextBar); nextBar += BEAT * 4; } }, 250);
  }
  function stopSynth() {
    if (!synthTimer) return;
    clearInterval(synthTimer); synthTimer = null;
    synthMusic.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
  }

  fetch('/api/audio').then((r) => r.json()).then((d) => {
    files = { sfx: d.sfx || {}, moods: d.moods || {}, playlists: d.playlists || {} };
    filesReady = true;
    loadBuffers();
    if (mood) playMood();
  }).catch(() => { filesReady = true; });

  // ---------------------------------------------------------------- ambience bed
  // A quiet room sound that loops under the music (wind and crickets at a Werewolf night). A game names one
  // with bed(view) -> file name in public/audio/ambience/. It follows the music volume and switch, and stops
  // when the game or the music stops. Looped in Web Audio so there is no gap at the seam.
  let bedName = null, bedSrc = null, bedGain = null, bedOn = null;
  const bedBufs = {}, bedLoading = {};
  const BED_LEVEL = 0.55;
  const bedTarget = () => musicVol * BED_LEVEL;
  function bedStop() {
    if (!bedSrc) return;
    const src = bedSrc, g = bedGain;
    bedSrc = null; bedGain = null; bedOn = null;
    g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.6);
    setTimeout(() => { try { src.stop(); } catch (e) { /* already stopped */ } }, 2600);
  }
  function bedRefresh() {
    const name = !muted && want() ? bedName : null;
    if (!ctx || name === bedOn) return;
    bedStop();
    if (!name) return;
    const go = (buf) => {
      if (!buf || muted || (want() ? bedName : null) !== name || bedOn === name) return;
      bedOn = name;
      bedGain = ctx.createGain();
      bedGain.gain.value = 0.0001;
      bedGain.connect(master);
      bedSrc = ctx.createBufferSource();
      bedSrc.buffer = buf; bedSrc.loop = true;
      bedSrc.connect(bedGain);
      bedSrc.start();
      bedGain.gain.setTargetAtTime(bedTarget(), ctx.currentTime, 1.2);
    };
    if (bedBufs[name]) return go(bedBufs[name]);
    if (bedLoading[name]) return;
    bedLoading[name] = fetch('/audio/ambience/' + encodeURIComponent(name) + '.mp3')
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((ab) => (ab ? new Promise((res) => ctx.decodeAudioData(ab, res, () => res(null))) : null))
      .then((buf) => { if (buf) { bedBufs[name] = buf; go(buf); } }).catch(() => {})
      .finally(() => { delete bedLoading[name]; });
  }
  function setBed(name) {
    bedName = name || null;
    bedRefresh();
  }

  // ---------------------------------------------------------------- volume
  function persist() { localStorage.setItem('pg:sound', JSON.stringify({ music: musicVol, sfx: sfxVol })); }
  function setMuted(m) {
    muted = m;
    localStorage.setItem('pg:mute', m ? '1' : '0');
    if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.05);
    if (m) {
      if (current) current.pause();
      fading.forEach(releaseTrack);
      stopSynth();
      announce();
    } else {
      if (audioRole === 'player') loadBuffers();
      playMood(true);
    }
    bedRefresh();
  }
  function setMusicVol(v) {
    musicVol = Math.max(0, Math.min(1, v)); persist();
    if (current) current.volume = musicVol * duckLevel;
    if (bedGain) bedGain.gain.setTargetAtTime(bedTarget(), ctx.currentTime, 0.1);
    if (synthTimer) synthMusic.gain.setTargetAtTime(musicVol, ctx.currentTime, 0.1);
  }
  function setSfxVol(v) { sfxVol = Math.max(0, Math.min(1, v)); persist(); if (sfxGain) sfxGain.gain.value = sfxVol * SFX_TRIM; }

  return {
    play, mood: setMood, duck, bed: setBed, setRole,
    game: (id) => { gameId = id || null; setGame(gameId); loadBuffers(); },
    preload: (id) => { if ((id || null) === preloadId) return; preloadId = id || null; loadBuffers(); }, // the game picked in the lobby // per-game sound voice (sfx/<gameId>/...) and music switch
    onTrack: (fn) => { onTrack = fn; },     // called with nowPlaying() when a new song starts
    playlist: (m) => usable(m), moods: () => [...new Set([...Object.keys(files.moods), ...Object.keys(MIX), ...Object.keys(files.playlists)])], unlock, setMuted, isMuted: () => muted,
    music: (on) => setMood(on ? 'lobby' : null), // old name
    musicVolume: () => musicVol, sfxVolume: () => sfxVol, setMusicVolume: setMusicVol, setSfxVolume: setSfxVol,
    ready: () => !!ctx && ctx.state === 'running', currentMood: () => mood,
    skip, nowPlaying, setBanned, isBanned: (u) => banned.includes(u), banned: () => banned.slice(), titleOf, library: () => ({ ...files.moods, ...files.playlists }),
    setGame, setGameMusic, gameMusicOn: (g) => !gamesOff.includes(g)
  };
})();

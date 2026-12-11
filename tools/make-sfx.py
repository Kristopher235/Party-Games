#!/usr/bin/env python3
"""Makes every sound effect in public/audio/sfx from scratch (numpy + ffmpeg). No samples, no licenses.

  python3 tools/make-sfx.py            # writes public/audio/sfx/*.mp3 and public/audio/sfx/<game>/*.mp3

Shared sounds live in sfx/. Each game also gets its own "voice" for the small musical cues
(pop, ding, vote, join, start, reveal, correct, bad, score) in sfx/<gameId>/, played with a timbre
that fits the game: kalimba for Chameleon's jungle, vibraphone for Codenames' spy lounge, a 70s
synth for Wavelength, glass for Mind Match, wood for Catan, game-show bells for Quiz Night, and so on.
The TV looks for sfx/<game>/<name> first, then sfx/<name>, then a generated fallback in sound.js.
"""
import os, subprocess, sys, tempfile, wave
import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio', 'sfx')
rng = np.random.default_rng(7)


def t_(d):
    return np.arange(int(SR * d)) / SR


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def env_exp(d, attack=0.004, decay=0.3):
    t = t_(d)
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-np.maximum(t - attack, 0) / decay)


def env_adsr(d, a=0.01, dcy=0.08, s=0.7, r=0.1):
    n = int(SR * d)
    t = t_(d)
    e = np.ones(n) * s
    e[t < a] = t[t < a] / a
    m = (t >= a) & (t < a + dcy)
    e[m] = 1 - (1 - s) * (t[m] - a) / dcy
    rel = t > d - r
    e[rel] *= np.clip((d - t[rel]) / r, 0, 1)
    return e


def onepole_lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def biquad(x, kind, f0, q=0.7):
    w = 2 * np.pi * f0 / SR
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    if kind == 'bp':
        b = [al, 0, -al]
    elif kind == 'lp':
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2]
    else:  # hp
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
    a = [1 + al, -2 * c, 1 - al]
    b = [v / a[0] for v in b]
    a1, a2 = a[1] / a[0], a[2] / a[0]
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)):
        xi = x[i]
        yi = b[0] * xi + b[1] * x1 + b[2] * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, xi, y1, yi
        y[i] = yi
    return y


def noise(d):
    return rng.uniform(-1, 1, int(SR * d))


def mix(*parts):
    """parts: (offset_seconds, signal)"""
    end = max(int(SR * o) + len(s) for o, s in parts)
    out = np.zeros(end)
    for o, s in parts:
        s = s.copy()
        k = min(len(s), int(SR * .012))
        s[-k:] *= np.linspace(1, 0, k)  # every part ends at zero, no clicks
        i = int(SR * o)
        out[i:i + len(s)] += s
    return out


def reverb(x, wet=0.18, size=1.0):
    """Small Schroeder room so the sounds sit in a space instead of feeling dry."""
    tail = np.concatenate([x, np.zeros(int(SR * 0.6 * size))])
    out = np.zeros_like(tail)
    for dl, g in [(0.0297, .77), (0.0371, .75), (0.0411, .73), (0.0437, .71)]:
        d = int(SR * dl * size)
        buf = tail.copy()
        for i in range(d, len(buf)):
            buf[i] += g * buf[i - d]
        out += buf
    out = out / 4
    for dl, g in [(0.005, .7), (0.0017, .7)]:
        d = int(SR * dl)
        y = np.zeros_like(out)
        for i in range(len(out)):
            xd = out[i - d] if i >= d else 0
            yd = y[i - d] if i >= d else 0
            y[i] = -g * out[i] + xd + g * yd
        out = y
    out = onepole_lp(out, 5000)
    return tail * (1 - wet) + out * wet


# ------------------------------------------------------------------ instruments (one note each)
def marimba(n, d=0.5, v=1.0):
    f = midi(n); t = t_(d)
    s = np.sin(2 * np.pi * f * t) * env_exp(d, .002, .28) + 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * env_exp(d, .001, .05)
    s += 0.12 * np.sin(2 * np.pi * f * 9.2 * t) * env_exp(d, .001, .015)
    return v * s


def kalimba(n, d=0.7, v=1.0):
    f = midi(n); t = t_(d)
    s = np.sin(2 * np.pi * f * t) * env_exp(d, .002, .45)
    s += 0.28 * np.sin(2 * np.pi * f * 5.4 * t) * env_exp(d, .001, .04)  # metal tine ping
    s += 0.18 * np.sin(2 * np.pi * f * 2.0 * t) * env_exp(d, .002, .2)
    # a little woody box thump
    s += 0.15 * np.sin(2 * np.pi * 180 * t) * env_exp(d, .001, .02)
    return v * s


def vibes(n, d=1.1, v=1.0):
    f = midi(n); t = t_(d)
    trem = 1 + 0.25 * np.sin(2 * np.pi * 5.5 * t)
    s = (np.sin(2 * np.pi * f * t) + 0.2 * np.sin(2 * np.pi * f * 4 * t) * env_exp(d, .001, .12)) * env_exp(d, .003, .6) * trem
    return v * s


def bell(n, d=1.2, v=1.0):
    f = midi(n); t = t_(d)
    s = np.zeros_like(t)
    for ratio, amp, dec in [(1, 1, .7), (2.76, .45, .35), (5.4, .25, .18), (8.9, .12, .08), (0.5, .2, .9)]:
        s += amp * np.sin(2 * np.pi * f * ratio * t) * env_exp(d, .001, dec)
    return v * s / 1.6


def glass(n, d=1.4, v=1.0):
    f = midi(n); t = t_(d)
    s = np.sin(2 * np.pi * f * t) * env_exp(d, .01, .8) + 0.3 * np.sin(2 * np.pi * f * 2.01 * t + 0.5) * env_exp(d, .01, .5)
    s += 0.12 * np.sin(2 * np.pi * f * 4.97 * t) * env_exp(d, .005, .2)
    return v * s


def wood(n, d=0.25, v=1.0):
    f = midi(n); t = t_(d)
    s = np.sin(2 * np.pi * f * t) * env_exp(d, .001, .06) + 0.5 * np.sin(2 * np.pi * f * 2.3 * t) * env_exp(d, .001, .03)
    click = biquad(noise(d), 'bp', f * 3, 2) * env_exp(d, .0005, .006)
    return v * (s + 0.6 * click)


def square_retro(n, d=0.35, v=1.0):
    """70s analog synth: soft square through a closing low-pass, slight pitch wobble."""
    f = midi(n); t = t_(d)
    ph = 2 * np.pi * f * t + 0.004 * np.sin(2 * np.pi * 6 * t) * 2 * np.pi
    s = sum((1 / k) * np.sin(k * ph) for k in (1, 3, 5, 7, 9))
    s = onepole_lp(s, 2600) * env_exp(d, .004, d * 0.45)
    return v * s * 0.9


def epiano(n, d=1.0, v=1.0):
    """Lounge Rhodes (FM): warm tine with a bell bark on the attack."""
    f = midi(n); t = t_(d)
    mod = 1.4 * env_exp(d, .001, .15) * np.sin(2 * np.pi * f * t)
    s = np.sin(2 * np.pi * f * t + mod) * env_exp(d, .003, .55)
    s += 0.18 * np.sin(2 * np.pi * f * 14 * t) * env_exp(d, .001, .01)
    return v * s


def brass(n, d=0.4, v=1.0, bright=2400):
    f = midi(n); t = t_(d)
    ph = 2 * np.pi * f * t
    saw = sum(((-1) ** (k + 1)) / k * np.sin(k * ph * (1 + 0.0015 * (k % 2))) for k in range(1, 18))
    cut = bright * (0.4 + 0.6 * np.clip(t / 0.05, 0, 1))
    s = onepole_lp(saw, bright) * env_adsr(d, .025, .08, .75, min(.12, d * .4))
    return v * s * 0.5


def organ(n, d=0.4, v=1.0):
    f = midi(n); t = t_(d)
    s = sum(a * np.sin(2 * np.pi * f * r * t) for r, a in [(1, 1), (2, .5), (3, .3), (4, .2), (6, .1)])
    return v * s * env_adsr(d, .008, .05, .8, .08) / 2


def cartoon(n, d=0.3, v=1.0):
    """Bouncy cartoon blip: sine with a quick upward pitch bend."""
    f = midi(n); t = t_(d)
    bend = f * (1 + 0.5 * np.exp(-t / 0.03))
    ph = 2 * np.pi * np.cumsum(bend) / SR
    s = (np.sin(ph) + 0.25 * np.sin(2 * ph)) * env_exp(d, .002, .12)
    return v * s


# ------------------------------------------------------------------ musical cues, played by a timbre
def cues(inst, root=72, long_=1.0):
    """The same small set of cues for each game, in that game's instrument."""
    R = root
    nt = lambda n, d=0.6, v=1.0: inst(n, d * long_, v)
    return {
        'pop': mix((0, nt(R + 12, .35, .8))),
        'vote': mix((0, nt(R + 19, .3, .55))),
        'join': mix((0, nt(R + 7, .45, .7)), (0.09, nt(R + 14, .55, .7))),
        'ding': mix((0, nt(R + 16, .9, .8)), (0, nt(R + 23, .9, .25))),
        'start': mix(*[(i * .09, nt(R + k, .6, .75)) for i, k in enumerate([0, 4, 7, 12, 16])]),
        'reveal': mix((0, nt(R + 7, .7, .7)), (.11, nt(R + 11, .7, .7)), (.22, nt(R + 14, 1.0, .85)), (.22, nt(R + 19, 1.0, .4))),
        'correct': mix((0, nt(R + 16, .5, .8)), (.13, nt(R + 23, .9, .9))),
        'bad': mix((0, nt(R - 1, .45, .75)), (.16, nt(R - 6, .7, .75))),
        'score': mix((0, nt(R + 19, .25, .6)), (.07, nt(R + 24, .5, .7))),
        'transition': mix((0, nt(R + 7, .5, .45)), (.1, nt(R + 12, .7, .5))),
    }


# ------------------------------------------------------------------ one-off effects (shared)
def fx_tick():
    d = .05
    return 0.7 * biquad(noise(d), 'bp', 3200, 3) * env_exp(d, .0003, .006) + 0.3 * np.sin(2 * np.pi * 1900 * t_(d)) * env_exp(d, .0005, .01)


def fx_tock():
    d = .07
    return 0.7 * biquad(noise(d), 'bp', 1500, 3) * env_exp(d, .0003, .008) + 0.4 * np.sin(2 * np.pi * 900 * t_(d)) * env_exp(d, .0005, .015)


def fx_buzzer(f=92, d=0.75, harsh=True):
    t = t_(d)
    ph = 2 * np.pi * f * t
    sqr = lambda p: sum(np.sin(k * p) / k for k in range(1, 40, 2) if k * f < 5000)
    sq = sqr(ph) * 0.6 + sqr(ph * 1.5 + .3) * 0.4
    s = onepole_lp(sq, 2200 if harsh else 1200) * env_adsr(d, .005, .02, .9, .08)
    return s


def fx_horn():
    d = .9
    a = brass(50, d, 1, 1400) + brass(57, d, .8, 1400) + brass(62, d, .5, 1400)
    return a * np.linspace(1, .8, len(a))


def fx_card():
    d = .12
    snap = biquad(noise(d), 'bp', 3800, 1.2) * env_exp(d, .001, .018)
    body = biquad(noise(d), 'bp', 900, 1.0) * env_exp(d, .004, .03) * 0.5
    return mix((0, snap * .9), (0.028, body), (0.03, snap * .35))


def fx_dice():
    parts = []
    tt = 0.0
    for i in range(9):
        d = .05
        f = rng.uniform(2200, 4200)
        c = biquad(noise(d), 'bp', f, 6) * env_exp(d, .0005, .01) * rng.uniform(.4, 1)
        parts.append((tt, c))
        tt += rng.uniform(.035, .075) * (1 + i * .05)
    land = lambda: biquad(noise(.12), 'bp', 1400, 4) * env_exp(.12, .0005, .025) + 0.4 * np.sin(2 * np.pi * 260 * t_(.12)) * env_exp(.12, .001, .03)
    parts += [(tt + .04, land()), (tt + .13, land() * .7)]
    return mix(*parts)


def fx_chip():
    d = .14
    t = t_(d)
    s = sum(a * np.sin(2 * np.pi * f * t) * env_exp(d, .0005, dc) for f, a, dc in [(3150, 1, .03), (4720, .7, .02), (6080, .5, .012), (2210, .35, .04)])
    click = biquad(noise(d), 'hp', 3000) * env_exp(d, .0003, .003)
    return 0.6 * s + 0.4 * click


def fx_chips(n=6):
    parts = []
    tt = 0
    for i in range(n):
        c = fx_chip() * rng.uniform(.5, 1)
        parts.append((tt, c))
        tt += rng.uniform(.03, .07)
    return mix(*parts)


def fx_coin():
    return mix((0, square_retro(83, .09, .7)), (.08, square_retro(88, .35, .8)))


def fx_thunk():
    d = .3
    t = t_(d)
    f = 140 * np.exp(-t / .08) + 70
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(d, .001, .09)
    return s + 0.5 * biquad(noise(d), 'bp', 1800, 2) * env_exp(d, .0005, .01)


def fx_drumroll(d=1.6):
    parts = []
    tt = 0
    while tt < d:
        k = tt / d
        hit = biquad(noise(.06), 'bp', 2500, .8) * env_exp(.06, .0008, .02) * (0.25 + 0.75 * k ** 1.5)
        parts.append((tt, hit))
        tt += 1 / 26 + rng.uniform(-.004, .004)
    return mix(*parts)


def fx_applause(d=1.8):
    parts = []
    for _ in range(int(d * 260)):
        tt = rng.uniform(0, d) ** 1.25 * d ** -0.25
        c = biquad(noise(.03), 'bp', rng.uniform(1200, 3800), 1.5) * env_exp(.03, .0005, .006) * rng.uniform(.2, 1)
        parts.append((tt, c))
    a = mix(*parts)
    fade = np.ones(len(a))
    k = int(SR * .5)
    fade[-k:] = np.linspace(1, 0, k)
    return a * fade


def fx_fanfare():
    seq = [(0, 72, .14), (.13, 76, .14), (.26, 79, .14), (.39, 84, .6)]
    parts = [(o, brass(n, d + .1, .8, 3200)) for o, n, d in seq]
    parts += [(.39, brass(n, .9, .45, 2600)) for n in (60, 64, 67)]
    parts += [(.39, bell(96, 1.2, .25))]
    return mix(*parts)


def fx_sting():
    boom_d = 1.2
    t = t_(boom_d)
    boom = np.sin(2 * np.pi * np.cumsum(55 * np.exp(-t / .5) + 35) / SR) * env_exp(boom_d, .002, .45)
    hit = biquad(noise(.4), 'lp', 1800) * env_exp(.4, .002, .1)
    stab = brass(49, .7, .5, 1600) + brass(55, .7, .45, 1600) + brass(56, .7, .35, 1600)  # minor 2nd rub
    return mix((0, boom), (0, hit * .6), (0, stab))


def fx_heartbeat():
    def thump(v):
        d = .22
        t = t_(d)
        return v * np.sin(2 * np.pi * np.cumsum(60 * np.exp(-t / .04) + 42) / SR) * env_exp(d, .003, .06)
    return mix((0, thump(1)), (.18, thump(.7)))


def fx_riser(d=1.1):
    t = t_(d)
    f = 300 * 2 ** (t / d * 2)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = (np.sin(ph) + .4 * np.sin(2 * ph) + .2 * np.sin(1.5 * ph)) * (t / d) ** 2
    rel = t > d - .08
    s[rel] *= (d - t[rel]) / .08
    return s * 0.6


def fx_dial(d=1.0):
    """Ratchet clicks that speed up then slow down: a dial being spun."""
    parts = []
    tt = 0
    while tt < d:
        k = tt / d
        gap = 0.012 + 0.07 * (abs(k - 0.4) ** 1.4)
        c = biquad(noise(.02), 'bp', 2600, 5) * env_exp(.02, .0003, .004) * (0.5 + 0.5 * np.sin(np.pi * k))
        parts.append((tt, c))
        tt += gap
    return mix(*parts)


def fx_lock():
    d = .12
    s = np.sin(2 * np.pi * 320 * t_(d)) * env_exp(d, .001, .03) + 0.6 * biquad(noise(d), 'bp', 2000, 2) * env_exp(d, .0005, .006)
    return mix((0, s), (.05, 0.5 * np.sin(2 * np.pi * 640 * t_(.08)) * env_exp(.08, .001, .03)))


def fx_skip():
    return mix((0, marimba(79, .3, .6)), (.08, marimba(72, .4, .6)))


def fx_slide():
    """Card slide across felt: a soft brush, kept short and dark (not a whoosh)."""
    d = .22
    t = t_(d)
    s = onepole_lp(biquad(noise(d), 'bp', 1100, .6), 2400) * np.sin(np.pi * t / d) ** 2
    return s * .5


# ------------------------------------------------------------------ output
# Shared sounds that stay as the real recordings already in sfx/ (Kenney CC0, crowd cheer CC-BY; see CREDITS.md).
# Real cards, dice, wood and crowds beat anything generated. The generated version is only a fallback design.
KEEP = {'bad', 'build', 'card', 'cheer', 'dice', 'ding', 'flip', 'join', 'pop', 'score', 'tick', 'vote'}
# Shared sounds the shell already ships (soft phase chime, dial ticks, time-up bells). The generic
# 'transition' falls back to phase.mp3 in sound.js, so it is not written either. Games still get their own.
KEEP |= {'phase', 'whoosh', 'needle', 'timeup', 'transition'}


# Comedy Club look (Quiplash): a drum rimshot for a clear winner, finger snaps as votes come in,
# and the heavy clunk of a stage spotlight switching on at a reveal.
def fx_rimshot():
    def snare(d, v):
        t = t_(d)
        body = np.sin(2 * np.pi * 190 * t) * env_exp(d, .001, .05)
        sn = biquad(noise(d), 'bp', 3200, .6) * env_exp(d, .001, .11)
        return (body * .6 + sn) * v
    def tom(f, d, v):
        t = t_(d)
        fr = f * (1 + .35 * np.exp(-t / .03))
        return np.sin(2 * np.pi * np.cumsum(fr) / SR) * env_exp(d, .002, .18) * v
    def cym(d):
        n = noise(d)
        x = n - onepole_lp(n, 5000)
        return x * env_exp(d, .002, .55) * .55
    return mix((0, tom(150, .3, .9)), (.17, tom(105, .35, 1.0)), (.36, snare(.25, .9)), (.36, cym(1.3)))


def fx_snap():
    d = .09
    x = biquad(noise(d), 'bp', 2600, 1.4) * env_exp(d, .0006, .012)
    t = t_(d)
    click = np.sin(2 * np.pi * 1400 * t) * env_exp(d, .0004, .006) * .5
    return x + click


def fx_spot():
    d = .9
    t = t_(d)
    thunk = np.sin(2 * np.pi * (70 + 40 * np.exp(-t / .02)) * t) * env_exp(d, .001, .09)
    latch = biquad(noise(d), 'bp', 1800, 2) * env_exp(d, .0005, .015) * .7
    hum = (np.sin(2 * np.pi * 120 * t) * .5 + np.sin(2 * np.pi * 240 * t) * .25) * np.clip((t - .05) / .1, 0, 1) * np.exp(-t / .5) * .25
    return thunk + latch + hum


def write(path, sig, gain=1.0, wet=0.14):
    sig = reverb(sig, wet) if wet else sig
    peak = np.max(np.abs(sig)) or 1
    sig = sig / peak * 0.89 * gain
    # fade the last 30 ms so nothing clicks
    k = min(len(sig), int(SR * .03))
    sig[-k:] *= np.linspace(1, 0, k)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
        wav = tmp.name
    with wave.open(wav, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(sig, -1, 1) * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '80k', path], check=True)
    os.remove(wav)
    print('  ', os.path.relpath(path, ROOT))


def main():
    print('shared sounds ->', ROOT)
    shared = cues(marimba, 72)
    shared.update({
        'tick': fx_tick(), 'tock': fx_tock(), 'timeup': fx_horn(), 'buzz': fx_buzzer(),
        'card': fx_card(), 'flip': fx_card(), 'dice': fx_dice(), 'chip': fx_chip(), 'chips': fx_chips(),
        'coin': fx_coin(), 'build': fx_thunk(), 'drumroll': fx_drumroll(), 'cheer': mix((0, fx_applause()), (0, fx_fanfare() * .5)),
        'applause': fx_applause(), 'win': fx_fanfare(), 'sting': fx_sting(), 'heartbeat': fx_heartbeat(),
        'riser': fx_riser(), 'needle': fx_dial(), 'dial': fx_dial(), 'lock': fx_lock(), 'skip': fx_skip(), 'slide': fx_slide(),
        'wrong': mix((0, fx_buzzer(110, .22, False)), (.26, fx_buzzer(104, .32, False))),
    })
    quiet = {'buzz': .45, 'wrong': .5, 'timeup': .6, 'riser': .5, 'coin': .7, 'correct': .85, 'tick': .5, 'tock': .5, 'vote': .7, 'pop': .8, 'transition': .6, 'whoosh': .6, 'slide': .6, 'dial': .7, 'needle': .7, 'heartbeat': .9,
             'drumroll': .75, 'applause': .7}
    dry = {'tick', 'tock', 'buzz', 'wrong', 'dice', 'chip', 'chips', 'card', 'flip', 'drumroll', 'applause', 'slide', 'dial', 'needle', 'lock'}
    for name, sig in shared.items():
        if name in KEEP:
            continue
        write(os.path.join(ROOT, name + '.mp3'), sig, quiet.get(name, 1.0), 0 if name in dry else 0.14)

    # Each game's own voice for the musical cues.
    voices = {
        'chameleon': (kalimba, 72, 1.0),     # jungle thumb piano
        'codenames': (vibes, 69, 1.0),       # spy lounge vibraphone
        'wavelength': (square_retro, 67, 1.0),  # 70s analog synth
        'justone': (glass, 76, 1.0),         # Mind Match: soft glass, calm and friendly
        'colonists': (wood, 67, 1.0),        # Catan: wooden blocks
        'quiznight': (bell, 76, 1.0),        # game-show bells
        'witsbets': (epiano, 69, 1.0),       # casino lounge Rhodes
        'taboo': (organ, 72, 0.8),           # snappy party organ
        'quiplash': (cartoon, 72, 1.0),      # cartoon game show
    }
    for game, (inst, root, ln) in voices.items():
        print(game)
        for name, sig in cues(inst, root, ln).items():
            write(os.path.join(ROOT, game, name + '.mp3'), sig, quiet.get(name, 1.0) * (0.85 if inst in (square_retro, organ) else 1.0))
    # Game-only extras
    write(os.path.join(ROOT, 'witsbets', 'card.mp3'), fx_chips(4), .8, 0)
    write(os.path.join(ROOT, 'taboo', 'bad.mp3'), fx_buzzer(88, .6), .45, 0)
    write(os.path.join(ROOT, 'quiznight', 'bad.mp3'), mix((0, fx_buzzer(110, .22, False)), (.26, fx_buzzer(104, .32, False))), .5, 0)
    write(os.path.join(ROOT, 'quiplash', 'rimshot.mp3'), fx_rimshot(), .8, .1)
    write(os.path.join(ROOT, 'quiplash', 'snap.mp3'), fx_snap(), .55, .08)
    write(os.path.join(ROOT, 'quiplash', 'spot.mp3'), fx_spot(), .6, .12)


if __name__ == '__main__':
    main()

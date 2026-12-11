#!/usr/bin/env python3
"""Extra sounds for Quiz Night and Wits & Bets, made from scratch (numpy + ffmpeg). No samples, no licenses.

  python3 tools/sfx-quiznight-witsbets.py

Writes:
  sfx/quiznight/lock.mp3      an answer locking in: a short game-show bell over a soft click
  sfx/quiznight/drumroll.mp3  a snare roll that swells before the right answer shows
  sfx/witsbets/chip.mp3       a clay chip landing on the stack
  sfx/witsbets/slot.mp3       a slot-machine style count-up that ends on a ding
"""
import os, subprocess, tempfile, wave
import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio', 'sfx')
rng = np.random.default_rng(11)


def t_(d):
    return np.arange(int(SR * d)) / SR


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def env(d, attack=0.003, decay=0.2):
    t = t_(d)
    return np.clip(t / attack, 0, 1) * np.exp(-np.maximum(t - attack, 0) / decay)


def bp(x, f0, q=1.0):
    w = 2 * np.pi * f0 / SR
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    b0, b1, b2 = al, 0, -al
    a0, a1, a2 = 1 + al, -2 * c, 1 - al
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)):
        v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0
        x2, x1 = x1, x[i]
        y2, y1 = y1, v
        y[i] = v
    return y


def bell(f, d=0.6, decay=0.25):
    t = t_(d)
    s = np.zeros_like(t)
    for k, a in ((1, 1), (2.76, .45), (5.4, .2), (8.9, .08)):
        s += a * np.sin(2 * np.pi * f * k * t) * np.exp(-t / (decay / (1 + k * .3)))
    return s * np.clip(t / .002, 0, 1)


def place(out, sig, at):
    i = int(at * SR)
    n = min(len(sig), len(out) - i)
    if n > 0:
        out[i:i + n] += sig[:n]


def write(name, sig, gain=1.0):
    peak = np.max(np.abs(sig)) or 1
    sig = sig / peak * 0.89 * gain
    k = min(len(sig), int(SR * .03))
    sig[-k:] *= np.linspace(1, 0, k)
    path = os.path.join(ROOT, name + '.mp3')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
        wav = tmp.name
    with wave.open(wav, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(sig, -1, 1) * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '80k', path], check=True)
    os.remove(wav)
    print('  ', name)


def lock():
    out = np.zeros(int(SR * .5))
    click = bp(rng.standard_normal(int(SR * .02)), 3200, 1.2) * env(.02, .001, .006)
    place(out, click * .6, 0)
    place(out, bell(midi(84), .45, .16) * .7, .005)
    place(out, bell(midi(91), .4, .12) * .35, .045)
    return out


def drumroll():
    d = 1.25
    out = np.zeros(int(SR * (d + .3)))
    hit = 0.0
    i = 0
    while hit < d:
        swell = .25 + .75 * (hit / d) ** 1.6
        n = rng.standard_normal(int(SR * .07))
        s = bp(n, 1900 + rng.uniform(-150, 150), .9) * env(.07, .001, .03)
        s += .5 * np.sin(2 * np.pi * 190 * t_(.07)) * env(.07, .001, .02)
        place(out, s * swell * (1 if i % 2 else .82), hit)
        hit += .034 + rng.uniform(-.003, .003)
        i += 1
    # a soft low hit at the end, so the reveal sting lands on top of it
    place(out, np.sin(2 * np.pi * 70 * t_(.3)) * env(.3, .002, .09) * .9, d)
    return out


def chip():
    out = np.zeros(int(SR * .3))
    for k, at in enumerate((0, .045)):
        n = rng.standard_normal(int(SR * .05))
        s = bp(n, 2600 - k * 500, 3.5) * env(.05, .0007, .012)
        s += .4 * np.sin(2 * np.pi * (1450 - k * 200) * t_(.05)) * env(.05, .0007, .01)
        place(out, s * (1 if k == 0 else .6), at)
    return out


def slot():
    out = np.zeros(int(SR * 1.7))
    at, step, n = 0.0, .085, 0
    while at < 1.15:
        f = midi(72 + min(n, 14))
        tick = np.sin(2 * np.pi * f * t_(.05)) * env(.05, .001, .015)
        tick += .3 * bp(rng.standard_normal(int(SR * .05)), 4000, 2) * env(.05, .0005, .004)
        place(out, tick * (.55 + .03 * n), at)
        at += step
        step = max(.045, step * .93)
        n += 1
    place(out, bell(midi(88), .55, .22) * 1.1, at + .02)
    place(out, bell(midi(95), .5, .18) * .6, at + .08)
    return out


def main():
    print('quiz night + wits & bets sounds ->', ROOT)
    write('quiznight/lock', lock(), .7)
    write('quiznight/drumroll', drumroll(), .85)
    write('witsbets/chip', chip(), .7)
    write('witsbets/slot', slot(), .8)


if __name__ == '__main__':
    main()

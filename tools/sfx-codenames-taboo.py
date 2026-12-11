#!/usr/bin/env python3
"""Makes the batch 3 sounds for Codenames and Taboo from scratch (numpy + ffmpeg). No samples, no licenses.

  python3 tools/sfx-codenames-taboo.py

  sfx/codenames/alarm.mp3   the assassin alarm: a two-tone klaxon that whoops three times
  sfx/taboo/count.mp3       the last 10 seconds of a turn: a loud, dry clock beep (the TV raises its pitch)
  sfx/taboo/buzzer.mp3      a big game-show buzzer for the red flash when someone buzzes

The TV plays sfx/<game>/<name> while that game is on (see public/js/sound.js).
"""
import os, subprocess, tempfile, wave
import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio', 'sfx')


def t_(d):
    return np.arange(int(SR * d)) / SR


def lowpass(x, cut):
    # one-pole low-pass, run twice for a softer edge
    a = np.exp(-2 * np.pi * cut / SR)
    for _ in range(2):
        y = np.empty_like(x)
        acc = 0.0
        for i, v in enumerate(x):
            acc = (1 - a) * v + a * acc
            y[i] = acc
        x = y
    return x


def saw(phase):
    return 2 * (phase - np.floor(phase + 0.5))


def fade(x, a=0.004, r=0.03):
    n = len(x)
    e = np.ones(n)
    na, nr = int(SR * a), int(SR * r)
    e[:na] = np.linspace(0, 1, na)
    e[n - nr:] = np.linspace(1, 0, nr)
    return x * e


def alarm():
    # Three rising whoops (440 -> 880 Hz) on a buzzy saw, plus a low pulse under it.
    out = []
    for k in range(3):
        d = 0.42
        t = t_(d)
        f = 440 + 440 * (t / d) ** 0.7
        ph = np.cumsum(f) / SR
        x = 0.6 * saw(ph) + 0.4 * np.sign(np.sin(2 * np.pi * ph * 0.5))
        x = lowpass(x, 2600)
        x = fade(x, 0.01, 0.06) * (1.0 - 0.12 * k)
        out.append(x)
        out.append(np.zeros(int(SR * 0.05)))
    x = np.concatenate(out)
    t = np.arange(len(x)) / SR
    sub = 0.35 * np.sin(2 * np.pi * 70 * t) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 2.2 * t)))
    return fade(x + lowpass(sub, 400), 0.005, 0.15)


def count_beep():
    # A short square beep with a click on top: cuts through a loud room.
    d = 0.16
    t = t_(d)
    x = 0.55 * np.sign(np.sin(2 * np.pi * 1320 * t)) + 0.35 * np.sin(2 * np.pi * 660 * t)
    x = lowpass(x, 5000) * np.exp(-t / 0.07)
    click = np.zeros_like(t)
    n = int(SR * 0.004)
    click[:n] = np.random.default_rng(3).uniform(-1, 1, n) * np.linspace(1, 0, n)
    return fade(x + 0.5 * click, 0.001, 0.02)


def buzzer():
    # Two detuned low saws, square-ish and rough, 0.7 s.
    d = 0.7
    t = t_(d)
    x = saw(t * 110) + saw(t * 113.5) + 0.6 * np.sign(np.sin(2 * np.pi * 55 * t))
    x = lowpass(x, 1800)
    return fade(x, 0.004, 0.08)


def write(path, sig, peak=0.9):
    sig = sig / (np.max(np.abs(sig)) or 1) * peak
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'x.wav')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((sig * 32767).astype('<i2').tobytes())
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', path], check=True)
    print('wrote', os.path.relpath(path, ROOT))


if __name__ == '__main__':
    write(os.path.join(ROOT, 'codenames', 'alarm.mp3'), alarm(), 0.85)
    write(os.path.join(ROOT, 'taboo', 'count.mp3'), count_beep(), 0.95)
    write(os.path.join(ROOT, 'taboo', 'buzzer.mp3'), buzzer(), 0.9)

#!/usr/bin/env python3
"""Makes three extra sounds from scratch (numpy + ffmpeg). No samples, no downloads, no licenses.

  python3 tools/sfx-chameleon-justone.py

  public/audio/sfx/chameleon/rustle.mp3   leaves rustle as a clue lands on the TV
  public/audio/sfx/chameleon/unblend.mp3  a soft shimmer as the Chameleon un-blends out of the leaves
  public/audio/sfx/justone/crumple.mp3    a paper clue crumples and falls away
"""
import os, subprocess, tempfile, wave
import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio', 'sfx')
rng = np.random.default_rng(11)


def t_(d):
    return np.arange(int(SR * d)) / SR


def bandpass(x, lo, hi):
    """Simple FFT band-pass with soft edges."""
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    X = np.fft.rfft(x)
    g = np.clip((f - lo * 0.7) / (lo * 0.3), 0, 1) * np.clip((hi * 1.3 - f) / (hi * 0.3), 0, 1)
    return np.fft.irfft(X * g, n)


def reverb(x, wet=0.15):
    out = x.copy()
    for ms, g in ((29, .5), (41, .4), (53, .32), (71, .24), (97, .16)):
        k = int(SR * ms / 1000)
        out[k:] += x[:-k] * g * wet * 2
    return out


def write(path, sig, wet=0.12):
    sig = reverb(sig, wet) if wet else sig
    sig = sig / (np.max(np.abs(sig)) or 1) * 0.85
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


def rustle():
    # Leaves brushing past each other: a few overlapping swells of airy, band-passed noise,
    # each made of many tiny leaf ticks.
    d = .9
    t = t_(d)
    sig = np.zeros(len(t))
    for start, length, lo, hi in ((0, .55, 2500, 7000), (.12, .5, 1800, 5200), (.28, .55, 3000, 8500)):
        n = int(SR * length)
        s = int(SR * start)
        tt = np.arange(n) / SR
        swell = np.sin(np.pi * tt / length) ** 1.6
        ticks = np.zeros(n)
        for _ in range(int(140 * length)):
            p = rng.integers(0, n - 300)
            ticks[p:p + 300] += rng.normal(0, 1, 300) * np.exp(-np.arange(300) / 40) * rng.uniform(.3, 1)
        body = bandpass(rng.normal(0, 1, n), lo, hi) * .35 + bandpass(ticks, lo, hi)
        sig[s:s + n] += body * swell
    return sig


def unblend():
    # The leaves part (a rustle), then a rising glassy shimmer as the colors shift.
    d = 1.6
    t = t_(d)
    sig = np.zeros(len(t))
    r = rustle()
    sig[:len(r)] += r * .55
    notes = [64, 67, 71, 74, 76, 79]
    for i, m in enumerate(notes):
        f = 440 * 2 ** ((m - 69) / 12)
        s = int(SR * (.25 + i * .12))
        n = len(t) - s
        tt = np.arange(n) / SR
        env = np.clip(tt / .01, 0, 1) * np.exp(-tt / .45)
        tone = np.sin(2 * np.pi * f * tt) + .3 * np.sin(2 * np.pi * f * 2.01 * tt) + .12 * np.sin(2 * np.pi * f * 3.02 * tt)
        sig[s:] += tone * env * .32
    return sig


def crumple():
    # Paper scrunched in a hand: dense crackles that thin out, over a soft papery hiss, then a small thud as it lands.
    d = .75
    t = t_(d)
    n = len(t)
    sig = bandpass(rng.normal(0, 1, n), 1500, 6000) * np.exp(-t / .18) * .25
    for _ in range(170):
        p = int(abs(rng.normal(0, .17)) * SR)
        if p >= n - 400:
            continue
        L = int(rng.integers(80, 400))
        click = rng.normal(0, 1, L) * np.exp(-np.arange(L) / (L / 5))
        sig[p:p + L] += bandpass(np.pad(click, (0, 2048 - L)), 900, 7000)[:L] * rng.uniform(.25, 1)
    land = int(SR * .58)
    tt = np.arange(n - land) / SR
    sig[land:] += np.sin(2 * np.pi * (140 + 60 * np.exp(-tt / .02)) * tt) * np.exp(-tt / .05) * .5
    return sig


def main():
    print('Chameleon + Mind Match extras ->', ROOT)
    write(os.path.join(ROOT, 'chameleon', 'rustle.mp3'), rustle())
    write(os.path.join(ROOT, 'chameleon', 'unblend.mp3'), unblend(), wet=.2)
    write(os.path.join(ROOT, 'justone', 'crumple.mp3'), crumple(), wet=.06)


if __name__ == '__main__':
    main()

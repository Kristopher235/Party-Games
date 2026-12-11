#!/usr/bin/env python3
"""Crowd and dial sounds for Quiplash and Wavelength, made from scratch (numpy + ffmpeg). No samples.

  python3 tools/sfx-quiplash-wavelength.py

Quiplash (sfx/quiplash/): laugh (a comedy-club crowd laugh), ooh (a crowd "ooh" for a close vote),
groan (a crowd "aww" for a tie or a jinx).
Wavelength (sfx/wavelength/): tick (one detent click of the dial), sweep (the reveal sweep),
zone (a soft synth bell, pitched up for each score zone as it lights).
"""
import os, subprocess, tempfile, wave
import numpy as np

SR = 44100
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio', 'sfx')
rng = np.random.default_rng(11)


def t_(d):
    return np.arange(int(SR * d)) / SR


def formant(x, peaks):
    """Shape a signal with resonant peaks [(freq, width, gain)] in the frequency domain."""
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    H = np.zeros_like(f)
    for fc, bw, g in peaks:
        H += g / (1 + ((f - fc) / (bw / 2)) ** 2)
    return np.fft.irfft(X * H, n)


def glottal(f0_curve, jitter=0.01):
    """A buzzy voice source that follows a pitch curve (Hz per sample)."""
    f = f0_curve * (1 + jitter * rng.standard_normal(len(f0_curve)).cumsum() / np.sqrt(len(f0_curve)))
    ph = np.cumsum(f / SR) % 1.0
    return (2 * ph - 1) - 0.5 * np.sin(2 * np.pi * ph)


def reverb(sig, wet=0.2):
    out = sig.copy()
    for d, g in ((0.029, .5), (0.037, .45), (0.043, .4), (0.051, .35), (0.067, .3), (0.083, .25)):
        k = int(SR * d)
        tail = np.zeros(len(sig) + k * 6)
        x = sig.copy()
        for j in range(1, 6):
            tail[k * j:k * j + len(x)] += x * (g ** j)
        out = np.concatenate([out, np.zeros(max(0, len(tail) - len(out)))])
        out[:len(tail)] += wet * tail[:len(out)] / 3
    return out


def write(path, sig, gain=1.0, wet=0.18):
    sig = reverb(sig, wet) if wet else sig
    peak = np.max(np.abs(sig)) or 1
    sig = sig / peak * 0.89 * gain
    k = min(len(sig), int(SR * .04))
    sig[-k:] *= np.linspace(1, 0, k)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tmp:
        wav = tmp.name
    with wave.open(wav, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((np.clip(sig, -1, 1) * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', path], check=True)
    os.remove(wav)
    print('  ', os.path.relpath(path, ROOT))


# ---------------------------------------------------------------- crowd
def crowd(dur, voices, vowel, pitch_shape, burst_rate=None, swell=(0.08, 0.9)):
    """Many voices on one vowel. burst_rate: 'ha ha ha' pulses per second (None = one held sound)."""
    t = t_(dur)
    out = np.zeros(len(t))
    for _ in range(voices):
        start = rng.uniform(0, 0.25)
        f0 = rng.uniform(110, 250)
        curve = f0 * pitch_shape(np.clip((t - start) / (dur - start), 0, 1))
        src = glottal(curve)
        if burst_rate:
            r = burst_rate * rng.uniform(0.8, 1.25)
            ph = rng.uniform(0, 1)
            amp = np.clip(np.sin(2 * np.pi * (r * t + ph)), 0, 1) ** 1.6
        else:
            amp = np.ones(len(t))
        a, d = swell
        env = np.clip((t - start) / a, 0, 1) * np.exp(-np.maximum(t - start - a, 0) / (d * rng.uniform(0.7, 1.3)))
        breath = rng.standard_normal(len(t)) * 0.35
        v = formant(src * 0.8 + breath, vowel) * amp * env * rng.uniform(0.5, 1.0)
        out += v
    # room murmur under it
    out += formant(rng.standard_normal(len(t)), [(500, 900, 1)]) * 0.08 * np.exp(-t / dur)
    return out


AH = [(780, 180, 1.0), (1200, 220, .7), (2500, 400, .25)]   # "ha"
OO = [(330, 120, 1.0), (860, 160, .5), (2300, 400, .12)]   # "ooh"
AW = [(620, 160, 1.0), (980, 200, .6), (2450, 400, .18)]   # "aww"


def laugh():
    # Rising then easing pitch, quick ha-ha bursts, a long tail that dies off.
    return crowd(2.3, 26, AH, lambda u: 1.12 - 0.22 * u, burst_rate=5.2, swell=(0.06, 0.95))


def ooh():
    return crowd(1.5, 22, OO, lambda u: 0.95 + 0.35 * np.sin(np.pi * np.clip(u * 1.3, 0, 1)), swell=(0.18, 0.75))


def groan():
    return crowd(1.4, 22, AW, lambda u: 1.15 - 0.4 * u, swell=(0.08, 0.6))


# ---------------------------------------------------------------- dial
def tick():
    t = t_(0.06)
    click = np.sin(2 * np.pi * 2400 * t) * np.exp(-t / 0.004) + 0.5 * np.sin(2 * np.pi * 1200 * t) * np.exp(-t / 0.009)
    click += rng.standard_normal(len(t)) * np.exp(-t / 0.0015) * 0.4
    return click


def sweep():
    t = t_(1.7)
    f = 180 * (2 ** (2.2 * t / 1.7))
    ph = np.cumsum(f / SR)
    saw = 2 * (ph % 1) - 1
    sig = formant(saw, [(900, 700, 1), (2200, 900, .5)]) * np.clip(t / 0.15, 0, 1) * np.clip((1.7 - t) / 0.35, 0, 1)
    shimmer = np.sin(2 * np.pi * f * 2 * t) * 0.15 * np.clip(t / 1.7, 0, 1)
    return sig + shimmer


def zone():
    t = t_(0.9)
    f = 523.25
    env = np.exp(-t / 0.32) * np.clip(t / 0.004, 0, 1)
    tone = np.sin(2 * np.pi * f * t) + 0.45 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t / 0.15) + 0.2 * np.sin(2 * np.pi * f * 3.01 * t) * np.exp(-t / 0.08)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t)
    return tone * env * vib


if __name__ == '__main__':
    q = os.path.join(ROOT, 'quiplash')
    w = os.path.join(ROOT, 'wavelength')
    write(os.path.join(q, 'laugh.mp3'), laugh(), gain=0.9, wet=0.22)
    write(os.path.join(q, 'ooh.mp3'), ooh(), gain=0.8, wet=0.22)
    write(os.path.join(q, 'groan.mp3'), groan(), gain=0.8, wet=0.22)
    write(os.path.join(w, 'tick.mp3'), tick(), gain=0.6, wet=0)
    write(os.path.join(w, 'sweep.mp3'), sweep(), gain=0.7, wet=0.15)
    write(os.path.join(w, 'zone.mp3'), zone(), gain=0.7, wet=0.2)

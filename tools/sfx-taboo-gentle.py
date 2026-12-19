"""Generate Taboo's short, original, synthesized cues. Requires numpy and ffmpeg."""
from pathlib import Path
import subprocess
import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / 'public' / 'audio' / 'sfx' / 'taboo'

def pluck(f, duration, decay):
    t = np.arange(round(duration * RATE)) / RATE
    return (np.sin(2 * np.pi * f * t) + .25 * np.sin(2 * np.pi * f * 1.98 * t) * np.exp(-42 * t)) * (1-np.exp(-650*t)) * np.exp(-t*decay) * np.minimum(1, (duration-t)/.018)

def render(name, duration, peak, notes):
    y = np.zeros(round(RATE * duration))
    for at, f, t, decay, gain in notes:
        j = round(at * RATE)
        z = pluck(f, t, decay)
        y[j:j+len(z)] += z * gain
    y *= 10**(peak/20) / np.max(np.abs(y))
    subprocess.run(['ffmpeg', '-v','error','-y','-f','f32le','-ar',str(RATE),'-ac','1','-i','-','-map_metadata','-1','-c:a','libmp3lame','-b:a','112k', str(OUT / (name+'.mp3'))],input=y.astype('<f4').tobytes(),check=True)

render('correct', .23, -12, [(0, 440, .12, 27, .85), (.055, 659.25, .16, 24, .72)])
render('start', .31, -14, [(0, 349.23, .15, 24, .8), (.09, 523.25, .20, 23, 1)])
render('turn', .18, -16, [(0, 392, .16, 20, 1)])

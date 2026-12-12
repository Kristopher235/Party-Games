# Original background music for the Catan Middle-earth theme. Pure synthesis (numpy + ffmpeg), no samples,
# no melodies or recordings from any film or game. Usage: python3 catan-middle-music-synth.py <out music dir>
import numpy as np, subprocess, sys, os
SR = 44100
OUT = sys.argv[1]
rng = np.random.default_rng(11)

def note(n): return 440 * 2 ** ((n - 69) / 12)
def tt(d): return np.arange(int(d * SR)) / SR
def expdec(n, tau): return np.exp(-np.arange(int(n)) / (tau * SR))
def adsr(n, a, d, s, r):
    n = int(n); A, D, R = max(int(a * SR), 1), max(int(d * SR), 1), max(int(r * SR), 1)
    H = max(n - A - D - R, 0)
    e = np.concatenate([np.linspace(0, 1, A), np.linspace(1, s, D), np.full(H, s), np.linspace(s, 0, R)])
    out = np.zeros(n); out[:min(n, len(e))] = e[:n]; return out
def smooth(x, k):  # moving-average lowpass, vectorized
    k = max(int(k), 1); c = np.cumsum(np.concatenate([np.zeros(k), x])); return (c[k:] - c[:-k]) / k
def hpn(x, k): return x - smooth(x, k)
def noise(d): return rng.uniform(-1, 1, int(d * SR))
def phase(f, d, vib=0, vrate=5.5, vdelay=.25):
    t = tt(d); ff = f * (1 + vib * np.sin(2 * np.pi * vrate * t) * np.clip(t / max(vdelay, 1e-3), 0, 1)) if vib else np.full(len(t), f)
    return 2 * np.pi * np.cumsum(ff) / SR
def additive(f, d, amps, decay=None, vib=0, nyq=9000, glide=None):
    ph = phase(f, d, vib) if glide is None else 2 * np.pi * np.cumsum(glide) / SR
    o = np.zeros(int(d * SR))
    for k, a in enumerate(amps, 1):
        if f * k > nyq or a == 0: break
        h = a * np.sin(k * ph)
        if decay: h = h * expdec(len(o), decay / (1 + .35 * (k - 1)))
        o += h
    return o

# ---------------------------------------------------------------- instruments
def pluck_bass(f, d, v=1):  # upright / pizzicato bass
    d2 = max(d, .3); return additive(f, d2, [1, .5, .3, .18, .1, .06], decay=.45)[:int(d2 * SR)] * adsr(d2 * SR, .004, .05, .9, .08) * v
def piano(f, d, v=1):
    d2 = d + .4; return additive(f, d2, [1, .45, .25, .14, .09, .05, .03], decay=.9) * adsr(d2 * SR, .003, .1, .85, .35) * v
def epiano(f, d, v=1):
    d2 = d + .5; return (additive(f, d2, [1, .25, .06], decay=1.2) + .25 * additive(f * 7, d2, [1], decay=.06)) * adsr(d2 * SR, .003, .1, .8, .4) * v
def bellv(f, d, v=1):
    d2 = d + 1.2; t = tt(d2); o = np.zeros(len(t))
    for r, a, k in ((1, 1, 1), (2, .3, .5), (3, .12, .3), (4.02, .08, .2)): o += a * np.sin(2 * np.pi * f * r * t) * expdec(len(t), .9 * k)
    return o * (1 + .25 * np.sin(2 * np.pi * 5 * t)) * adsr(len(t), .002, .1, .9, .5) * v
def celesta(f, d, v=1):
    d2 = d + .8; t = tt(d2); o = np.zeros(len(t))
    for r, a, k in ((1, 1, 1), (2, .35, .5), (3, .15, .25), (4.2, .07, .15)): o += a * np.sin(2 * np.pi * f * r * t) * expdec(len(t), .55 * k)
    return o * adsr(len(t), .002, .1, .9, .3) * v
def harpsi(f, d, v=1):
    d2 = d + .25; return additive(f, d2, [.6, .9, .7, .6, .5, .45, .35, .3, .2, .15], decay=.7) * adsr(d2 * SR, .002, .05, .8, .15) * v * .5
def organ(f, d, v=1):
    t = tt(d + .2); o = sum(w * np.sin(2 * np.pi * f * h * t) for h, w in ((.5, .5), (1, 1), (2, .55), (3, .3), (4, .25), (6, .1)) if f * h < 9000)
    return o * (1 + .06 * np.sin(2 * np.pi * 6.5 * t)) * adsr(len(t), .03, .05, .9, .2) * v * .45
def brass(f, d, v=1, bright=10):
    d2 = d + .12; t = tt(d2); ph = phase(f, d2, .006)
    o = np.zeros(len(t)); rise = np.clip(t / .07, 0, 1)
    for k in range(1, bright + 1):
        if f * k > 9000: break
        o += (1 / k) * np.sin(k * ph) * rise ** (1 + .4 * k)
    return o * adsr(len(t), .03, .08, .8, .12) * v * .6
def muted_tp(f, d, v=1):  # muted trumpet with a slow wah
    d2 = d + .1; t = tt(d2); ph = phase(f, d2, .012, 5.2, .3); o = np.zeros(len(t))
    wah = .5 + .5 * np.sin(2 * np.pi * min(1.2, 1 / max(d2, .3)) * t - np.pi / 2)
    for k in range(1, 9):
        if f * k > 9000: break
        fk = f * k; gain = np.exp(-((fk - (700 + 1100 * wah)) / 900) ** 2) + .15 / k
        o += gain * np.sin(k * ph)
    return o * adsr(len(t), .03, .1, .8, .1) * v * .5
def reed(f, d, v=1):  # accordion
    d2 = d + .08; ph = phase(f, d2); ph2 = phase(f * 1.006, d2); o = 0
    for k in range(1, 9):
        if f * k > 9000: break
        o = o + (1 / k) * (np.sin(k * ph) + .8 * np.sin(k * ph2))
    return o * adsr(d2 * SR, .02, .05, .85, .07) * v * .35
def fiddle(f, d, v=1):
    d2 = d + .1; ph = phase(f, d2, .012, 6, .15); o = 0
    for k in range(1, 12):
        if f * k > 9000: break
        o = o + ((1 / k) * (1.4 if 2 <= k <= 4 else 1)) * np.sin(k * ph)
    return o * adsr(d2 * SR, .04, .08, .85, .08) * v * .45
def theremin(f, d, v=1, glide_from=None):
    d2 = d + .3; t = tt(d2)
    f0 = glide_from or f; ff = f + (f0 - f) * np.exp(-t / .09)
    ff = ff * (1 + .018 * np.sin(2 * np.pi * 5.8 * t) * np.clip(t / .35, 0, 1))
    ph = 2 * np.pi * np.cumsum(ff) / SR
    return (np.sin(ph) + .18 * np.sin(2 * ph) + .06 * np.sin(3 * ph)) * adsr(len(t), .12, .1, .9, .3) * v * .6
def choir(f, d, v=1):
    d2 = d + .6; ph = phase(f, d2, .008, 5, .4); ph2 = phase(f * 1.005, d2, .008, 4.6, .5); o = 0
    for k in range(1, 30):
        fk = f * k
        if fk > 6000: break
        g = np.exp(-((fk - 750) / 220) ** 2) + .7 * np.exp(-((fk - 1150) / 260) ** 2) + .25 * np.exp(-((fk - 2600) / 400) ** 2) + .05
        o = o + g * (np.sin(k * ph) + np.sin(k * ph2))
    return o * adsr(d2 * SR, .35, .2, .85, .6) * v * .3
def strings(f, d, v=1):
    d2 = d + .5; ph = phase(f, d2, .006, 5, .3); ph2 = phase(f * 1.004, d2, .006, 5.4, .3); o = 0
    for k in range(1, 10):
        if f * k > 7000: break
        o = o + (1 / k) * (np.sin(k * ph) + np.sin(k * ph2))
    return o * adsr(d2 * SR, .4, .2, .9, .5) * v * .25
def synth_bass(f, d, v=1, bright=6):
    d2 = d + .03; t = tt(d2); ph = phase(f, d2); o = 0; env_f = expdec(len(t), .12)
    for k in range(1, 12):
        if f * k > 5000: break
        o = o + (1 / k) * np.sin(k * ph) * (env_f if k > 2 else 1) ** (k / bright)
    return o * adsr(len(t), .004, .05, .8, .03) * v * .6
def arp_synth(f, d, v=1):
    d2 = d + .05; t = tt(d2); ph = phase(f, d2); o = 0
    for k in range(1, 8, 2):  # square-ish, hollow
        if f * k > 9000: break
        o = o + (1 / k) * np.sin(k * ph) * expdec(len(t), .25 / k)
    return o * adsr(len(t), .003, .05, .7, .04) * v * .45
def tuba(f, d, v=1): return brass(f, d, v, bright=5) * 1.3

# drums
def kick(v=1, f0=110, f1=45, tau=.22):
    t = tt(.5); f = f1 + (f0 - f1) * np.exp(-t / .03); ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sin(ph) * expdec(len(t), tau) + .2 * smooth(noise(.5), 6) * expdec(len(t), .006)) * v
def tom(v=1, f=90): return kick(v, f * 1.6, f, .3)
def snare(v=1):
    t = tt(.3); return (.7 * hpn(noise(.3), 6) * expdec(len(t), .09) + .45 * np.sin(2 * np.pi * 185 * t) * expdec(len(t), .04)) * v
def brush(v=1, d=.22):
    t = tt(d); return smooth(hpn(noise(d), 12), 3) * adsr(len(t), .03, .05, .5, .12) * v * .5
def hat(v=1, open_=False):
    d = .35 if open_ else .06; t = tt(d); return hpn(noise(d), 3) * expdec(len(t), .12 if open_ else .015) * v * .5
def ride(v=1):
    t = tt(1.0); o = hpn(noise(1.0), 3) * expdec(len(t), .25) * .25
    for f in (3150, 4420, 5280): o += .08 * np.sin(2 * np.pi * f * t) * expdec(len(t), .5)
    return o * v
def clap(v=1):
    t = tt(.25); o = np.zeros(len(t))
    for off in (0, .011, .022):
        s = int(off * SR); x = hpn(noise(.25), 5) * expdec(len(t), .02 if off < .02 else .07); o[s:] += x[:len(o) - s]
    return o * v * .6
def tamb(v=1):
    t = tt(.2); o = hpn(noise(.2), 2) * expdec(len(t), .04) * .5
    for f in (5200, 6800, 7900): o += .12 * np.sin(2 * np.pi * f * t) * expdec(len(t), .05)
    return o * v
def sleigh(v=1):
    t = tt(.25); o = hpn(noise(.25), 2) * expdec(len(t), .03) * .3
    for _ in range(6): o += np.sin(2 * np.pi * rng.uniform(3500, 7000) * t) * expdec(len(t), rng.uniform(.03, .08)) * .1
    return o * v
def rim(v=1): t = tt(.08); return (np.sin(2 * np.pi * 1700 * t) * .5 + hpn(noise(.08), 4)) * expdec(len(t), .012) * v * .6
def chains(v=1, d=.9):
    o = np.zeros(int(d * SR))
    for _ in range(8):
        st = int(rng.uniform(0, d * .7) * SR); L = int(.1 * SR); t = tt(.1)
        x = sum(np.sin(2 * np.pi * rng.uniform(1800, 5200) * t) for _ in range(4)) * expdec(L, .02) * .3 + hpn(noise(.1), 5) * expdec(L, .015)
        o[st:st + L] += x[:len(o) - st]
    return o * v
def hey(v=1):  # stadium crowd shout
    t = tt(.35); o = 0
    for f0 in (150, 175, 200, 230, 260):
        ph = 2 * np.pi * np.cumsum(f0 * (1 - .15 * t / .35) * np.ones(len(t))) / SR
        for k in range(1, 30):
            fk = f0 * k
            if fk > 5000: break
            o = o + (np.exp(-((fk - 700) / 250) ** 2) + .6 * np.exp(-((fk - 1200) / 300) ** 2)) * np.sin(k * ph + rng.uniform(0, 6))
    return (o * .2 + hpn(noise(.35), 8) * .3) * adsr(len(t), .01, .05, .7, .15) * v * .5

# ---------------------------------------------------------------- song engine
class Song:
    def __init__(self, bpm, beats):
        self.B = 60 / bpm; self.n = int((beats * self.B + 3) * SR)
        self.L = np.zeros(self.n); self.R = np.zeros(self.n); self.wetL = np.zeros(self.n); self.wetR = np.zeros(self.n)
        self.end = beats * self.B
    def add(self, beat, x, pan=0, wet=.25, gain=1):
        s = int(beat * self.B * SR)
        if s >= self.n: return
        x = x[: self.n - s] * gain
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        self.L[s:s + len(x)] += x * l * (1 - wet); self.R[s:s + len(x)] += x * r * (1 - wet)
        self.wetL[s:s + len(x)] += x * l * wet; self.wetR[s:s + len(x)] += x * r * wet
    def play(self, inst, beat, n, dur, v=1, pan=0, wet=.25, **kw):
        notes = n if isinstance(n, (list, tuple)) else [n]
        for m in notes:
            if m is None: continue
            self.add(beat, inst(note(m), dur * self.B, v, **kw), pan, wet)
    def melody(self, inst, beat, seq, unit=1, v=1, pan=0, wet=.3, swing=False, legato=1.0):
        x = 0.0
        for item in seq:
            m, d = item[0], item[1]
            st, en = beat + x * unit, beat + (x + d) * unit
            if swing:
                def sw(p):
                    fr = p - np.floor(p); return np.floor(p) + (2 / 3 if abs(fr - .5) < 1e-6 else fr)
                st, en = sw(st), sw(en)
            if m is not None: self.play(inst, st, m, (en - st) * legato, v, pan, wet)
            x += d
        return x * unit
    def render(self, name, room=1.8, title=''):
        ir_n = int(room * SR); ir = rng.normal(0, 1, ir_n) * np.exp(-np.arange(ir_n) / (room * SR / 6))
        ir = smooth(ir, 6); ir /= np.sqrt(np.sum(ir ** 2))
        def conv(a):
            N = 1 << int(np.ceil(np.log2(len(a) + ir_n)))
            return np.fft.irfft(np.fft.rfft(a, N) * np.fft.rfft(ir, N), N)[: len(a)]
        L = self.L + conv(self.wetL) * 1.3; R = self.R + conv(self.wetR) * 1.3
        # trim to the musical end plus the reverb tail, fade the tail
        stop = int((self.end + 2.2) * SR); L, R = L[:stop], R[:stop]
        f = int(2.0 * SR); fade = np.linspace(1, 0, f) ** 2; L[-f:] *= fade; R[-f:] *= fade
        st = np.stack([L, R], 1)
        st = st / (np.sqrt(np.mean(st ** 2)) + 1e-9) * 10 ** (-17.5 / 20)  # match the other songs' level
        st = np.tanh(st * 1.2) / 1.2
        pk = np.max(np.abs(st)); st = st * min(1, 10 ** (-1.5 / 20) / pk)
        raw = (np.clip(st, -1, 1) * 32767).astype('<i2').tobytes()
        os.makedirs(os.path.dirname(name), exist_ok=True)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-b:a', '96k',
                        '-metadata', 'title=' + title, '-metadata', 'artist=Party Games (original)', name], input=raw, check=True)
        print('wrote', name, round(len(L) / SR, 1), 's')

def walk(root, nxt, minor=True):
    third = root + (3 if minor else 4)
    return [root, third, root + 7, nxt + (1 if (nxt - root) % 12 < 6 else -1)]

# ---------------------------------------------------------------- folk instruments for this theme
def flute(f, d, v=1):  # a soft wooden flute with a little breath
    d2 = d + .12; ph = phase(f, d2, .007, 5, .35)
    o = np.sin(ph) + .22 * np.sin(2 * ph) + .07 * np.sin(3 * ph)
    o = o + smooth(hpn(noise(d2), 5), 3) * .06
    return o * adsr(d2 * SR, .06, .06, .85, .1) * v * .5
def harp(f, d, v=1):
    d2 = max(d, .2) + 1.2; return additive(f, d2, [1, .38, .16, .07, .03], decay=.9) * adsr(d2 * SR, .002, .05, .9, .3) * v * .55
def frame(v=1):  # a soft frame drum: a low thump and a little skin slap
    o = tom(v * .8, 70) * .9; n = int(.12 * SR)
    o[:n] += smooth(hpn(noise(.12), 30), 4)[:n] * expdec(n, .03) * v * .25
    return o

D, G, A_, Em, Bm = [50, 57, 62, 66], [43, 55, 59, 62], [45, 57, 61, 64], [40, 55, 59, 64], [47, 54, 59, 62]

# ================================================================ Hearth and Hillside: a gentle 6/8 folk tune in D major
def hearth():
    E = 1 / 3  # one eighth note; a beat is a dotted quarter, a bar is 2 beats
    A = [(69, 2), (74, 1), (78, 2), (76, 1), (74, 2), (71, 1), (69, 3), (67, 2), (71, 1), (74, 2), (71, 1), (69, 3), (66, 3),
         (64, 2), (66, 1), (67, 2), (69, 1), (71, 2), (69, 1), (67, 1), (66, 1), (64, 1), (66, 2), (69, 1), (64, 2), (61, 1), (62, 6)]
    Bm_ = [(78, 2), (76, 1), (74, 2), (76, 1), (78, 2), (81, 1), (78, 3), (79, 2), (78, 1), (76, 2), (74, 1), (73, 3), (69, 3),
           (71, 2), (73, 1), (74, 2), (71, 1), (69, 2), (66, 1), (62, 3), (64, 2), (67, 1), (66, 2), (64, 1), (62, 6)]
    chA = [D, D, G, D, Em, G, A_, D]; chB = [D, D, G, A_, G, D, A_, D]
    plan = [('I', [D, G, D, A_]), ('A', chA), ('A2', chA), ('B', chB), ('H', chA), ('A2', chA), ('B2', chB), ('A', chA)]
    S = Song(66, sum(len(p) for _, p in plan) * 2 + 2)
    bar = 0
    for sec, prog in plan:
        b0 = bar * 2
        if sec in ('A', 'A2'): S.melody(flute, b0, A, E, .6, -.1, .35)
        if sec == 'A2': S.melody(fiddle, b0, [(m - 12, d) for m, d in A], E, .22, .25, .35)
        if sec in ('B', 'B2'): S.melody(flute, b0, Bm_, E, .6, -.1, .35)
        if sec == 'B2': S.melody(flute, b0, [(m - 5, d) for m, d in Bm_], E, .3, .2, .35)
        if sec == 'H': S.melody(harp, b0, A, E, .55, 0, .35)
        for ch in prog:
            b = bar * 2
            arp = [ch[1], ch[2], ch[3], ch[2] + 12 if ch[2] + 12 < 80 else ch[2], ch[3], ch[2]]
            for i, mm in enumerate(arp): S.play(harp, b + i * E, mm, E, .32 if sec != 'H' else .2, .3 * np.sin(i), .3)
            S.play(pluck_bass, b, ch[0], 1.4 * E * 3, .4, 0, .1)
            if sec not in ('I', 'H'):
                S.add(b, frame(.5), 0, .2); S.add(b + 1, frame(.35), 0, .2)
                if sec in ('A2', 'B2'): S.add(b + 2 * E, frame(.18), .1, .2); S.add(b + 1 + 2 * E, frame(.18), .1, .2)
            if sec in ('B', 'B2', 'A2'): S.play(strings, b, [ch[1] + 12, ch[2] + 12], 2, .12, 0, .5)
            bar += 1
    S.play(harp, bar * 2, [50, 57, 62, 66, 69, 74], 3, .4, 0, .4); S.play(flute, bar * 2, 74, 2.5, .4, -.1, .4)
    S.render(os.path.join(OUT, 'catan-middle', 'hearth-and-hillside.mp3'), 2.0, 'Hearth and Hillside')

# ================================================================ The Long Road East: a slow horn march in D dorian
def road():
    Dm, Gm_, C, Am, F, Gd = [38, 62, 65, 69], [43, 62, 67, 71], [36, 60, 64, 67], [45, 60, 64, 69], [41, 60, 65, 69], [43, 59, 62, 67]
    P = [[(62, 2), (69, 2), (67, 1), (65, 1), (64, 1), (62, 1), (60, 2), (64, 1), (67, 1), (62, 4)],
         [(62, 2), (69, 2), (71, 1), (72, 1), (74, 2), (72, 1), (69, 1), (67, 1), (64, 1), (69, 4)],
         [(65, 2), (67, 1), (69, 1), (72, 2), (71, 1), (69, 1), (67, 2), (65, 1), (64, 1), (62, 2), (64, 2)],
         [(65, 2), (69, 2), (67, 1), (64, 1), (60, 2), (62, 3), (64, 1), (62, 4)]]
    CH = [[Dm, Gd, C, Dm], [Dm, Gd, Am, Am], [F, C, Gd, Dm], [F, C, Dm, Dm]]
    plan = ['I', 'S', 'H', 'C', 'F']
    S = Song(80, (4 + 16 * 4) * 4 + 4)
    for b in range(0, 16, 4):  # intro: a low drone and a far choir
        S.play(strings, b, [38, 45], 4, .3, 0, .6); S.play(choir, b, [62, 69] if b % 8 == 0 else [62, 67], 4, .22, 0, .6)
    S.add(12, tom(.5, 60), 0, .4); S.add(14, tom(.35, 60), 0, .4)
    bar = 4
    for sec in plan[1:]:
        for pi in range(4):
            b0 = bar * 4; mel = P[pi]
            if sec == 'S': S.melody(strings, b0, mel, 1, .45, -.1, .45)
            if sec == 'H': S.melody(brass, b0, mel, 1, .5, -.1, .35); S.melody(strings, b0, [(m - 12, d) for m, d in mel], 1, .18, .2, .45)
            if sec == 'C': S.melody(choir, b0, mel, 1, .55, 0, .5); S.melody(flute, b0, [(m + 12, d) for m, d in mel], 1, .25, .3, .45)
            if sec == 'F':
                S.melody(brass, b0, mel, 1, .5, -.15, .35); S.melody(brass, b0, [(m - 12, d) for m, d in mel], 1, .35, .15, .35)
                S.melody(strings, b0, [(m + 12, d) for m, d in mel], 1, .16, 0, .5)
            for ch in CH[pi]:
                b = bar * 4
                S.play(strings, b, [ch[0], ch[0] + 7], 4, .22, 0, .4)
                S.play(choir if sec != 'C' else strings, b, ch[1:], 4, .12, 0, .55)
                if sec in ('H', 'F'):
                    S.add(b, tom(.7, 55), 0, .3); S.add(b + 2, tom(.5, 55), 0, .3)
                    S.add(b + 3.5, tom(.3, 70), .15, .3)
                    if sec == 'F': S.add(b + 1, tom(.3, 80), -.2, .3); S.add(b + 3, tom(.35, 80), -.2, .3)
                if sec == 'C':
                    for i in range(4): S.play(harp, b + i, ch[1 + i % 3] + 12, 1, .2, .3 * np.sin(i), .4)
                bar += 1
    S.play(brass, bar * 4, [50, 57, 62, 65, 69], 3.5, .5); S.play(strings, bar * 4, [38, 45], 4, .3); S.add(bar * 4, tom(.9, 50), 0, .4)
    S.render(os.path.join(OUT, 'catan-middle', 'the-long-road-east.mp3'), 2.4, 'The Long Road East')

names = sys.argv[2:] or ['hearth', 'road']
for n in names: globals()[n]()

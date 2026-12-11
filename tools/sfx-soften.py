#!/usr/bin/env python3
"""Softer game voices (Dec 11). Kris found some effects shrill and loud, mostly in Quiplash: its cartoon
blips started at 1.5x pitch and sat around C6 to C7. He likes the Codenames card-pick vibraphone
(top note about 1.7 kHz), so no game's small cues should sit higher than that.

- Quiplash: a new round, low "boop" (a 12% pitch settle, not 50%), root D4 (was C5), and quieter.
- Mind Match (glass), Quiz Night (bells), Chameleon (kalimba) and Taboo (organ): the same instrument,
  moved down a fourth to a sixth so the score and correct chimes stop near 2.5 kHz.

Only sfx/<game>/<cue>.mp3 for these cues is rewritten (pop, vote, join, ding, start, reveal, correct,
bad, score, transition). Game-only extras (crowd laughs, rimshot, crumple, rustle...) stay.
make-sfx.py still has the old roots; run this after it.

  python3 tools/sfx-soften.py
"""
import importlib.util, os
import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('make_sfx', os.path.join(here, 'make-sfx.py'))
M = importlib.util.module_from_spec(spec); spec.loader.exec_module(M)


def toon(n, d=0.4, v=1.0):
    """Soft cartoon boop: sine with a short settle down to pitch, a touch of the octave, rounded off."""
    f = M.midi(n); t = M.t_(d)
    bend = f * (1 + 0.12 * np.exp(-t / 0.02))
    ph = 2 * np.pi * np.cumsum(bend) / M.SR
    s = (np.sin(ph) + 0.18 * np.sin(2 * ph)) * M.env_exp(d, .005, .16)
    return v * M.onepole_lp(s, 2600)


QUIET = {'correct': .85, 'vote': .7, 'pop': .8, 'transition': .6}
# game: (instrument, root note, extra gain)
VOICES = {
    'quiplash': (toon, 62, .8),        # was cartoon at 72
    'justone': (M.glass, 67, .85),     # was 76
    'quiznight': (M.bell, 69, .85),    # was 76
    'chameleon': (M.kalimba, 67, .9),  # was 72
    'taboo': (M.organ, 67, .7),        # was 72 (organ already ran at 0.85)
}

if __name__ == '__main__':
    for game, (inst, root, gain) in VOICES.items():
        print(game)
        for name, sig in M.cues(inst, root, 1.0).items():
            M.write(os.path.join(M.ROOT, game, name + '.mp3'), sig, QUIET.get(name, 1.0) * gain)

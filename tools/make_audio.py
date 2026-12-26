#!/usr/bin/env python3
"""Fruit Merge: Bazaar King — ORIGINAL synthesized audio (2026-12-26).
3 cheerful marimba-style bazaar loops + SFX. No samples, no reuse."""
import math, os, subprocess, wave
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets')
rng = np.random.default_rng(20261226)

def freq(midi): return 440.0 * 2 ** ((midi - 69) / 12)

def pluck(buf, t0, midi, dur=0.55, vol=0.5, bright=1.0):
    """Marimba-ish pluck: fundamental + decaying harmonics."""
    f = freq(midi); n = int(dur * SR); s = int(t0 * SR)
    if s >= len(buf): return
    n = min(n, len(buf) - s)
    t = np.arange(n) / SR
    env = np.exp(-t * 9.0) * (1 - np.exp(-t * 220))
    tone = (np.sin(2*np.pi*f*t) + 0.45*bright*np.sin(2*np.pi*f*2*t)*np.exp(-t*14)
            + 0.18*bright*np.sin(2*np.pi*f*3.98*t)*np.exp(-t*22)
            + 0.06*np.sin(2*np.pi*f*9.2*t)*np.exp(-t*40))
    buf[s:s+n] += vol * env * tone

def bass(buf, t0, midi, dur=0.5, vol=0.34):
    f = freq(midi); n = int(dur * SR); s = int(t0 * SR)
    if s >= len(buf): return
    n = min(n, len(buf) - s); t = np.arange(n) / SR
    env = np.exp(-t * 5.5) * (1 - np.exp(-t * 160))
    buf[s:s+n] += vol * env * (np.sin(2*np.pi*f*t) + 0.25*np.sin(2*np.pi*f*2*t))

def shaker(buf, t0, vol=0.10, dur=0.07):
    n = int(dur * SR); s = int(t0 * SR)
    if s >= len(buf): return
    n = min(n, len(buf) - s)
    noise = rng.standard_normal(n)
    noise = np.diff(np.concatenate([[0], noise]))  # brighten
    env = np.exp(-np.arange(n)/SR * 55)
    buf[s:s+n] += vol * env * noise / 3

def drum(buf, t0, vol=0.30):
    n = int(0.22*SR); s = int(t0*SR)
    if s >= len(buf): return
    n = min(n, len(buf)-s); t = np.arange(n)/SR
    f = 130*np.exp(-t*16)+55
    phase = 2*np.pi*np.cumsum(f)/SR
    buf[s:s+n] += vol*np.exp(-t*13)*np.sin(phase)

# Each track: (name, bpm, bars, chord roots (midi), melody scale degrees per bar pattern)
# Original melodies written for this game.
TRACKS = [
    # Sunny bazaar morning — C major pentatonic bounce
    ('01-bazaar-morning', 112, [48, 45, 41, 43],  # C Am F G
     [[72,76,79,76, 74,76,72,0],[69,72,76,72, 74,72,69,0],
      [65,69,72,69, 74,72,69,0],[67,71,74,79, 76,74,71,0]]),
    # Mango cart groove — G major, syncopated
    ('02-mango-cart', 100, [43, 40, 48, 50],      # G Em C D
     [[74,0,79,74, 76,74,71,0],[76,79,76,74, 71,74,76,0],
      [72,76,79,84, 79,76,74,0],[74,78,81,78, 74,71,74,0]]),
    # Evening lantern fair — F major, lilting
    ('03-lantern-fair', 96, [41, 46, 43, 48],     # F Bb C? (roots F,Bb,G,C)
     [[77,76,74,72, 74,77,81,0],[74,77,82,77, 74,70,74,0],
      [71,74,79,74, 76,74,71,0],[72,76,79,84, 79,76,72,0]]),
]

def make_track(name, bpm, roots, melody):
    beat = 60.0 / bpm; bar = beat * 4; bars = len(roots) * 2
    total = bar * bars
    buf = np.zeros(int(total * SR) + SR)
    for b in range(bars):
        root = roots[b % len(roots)]; t0 = b * bar
        # bass pattern: root, fifth, root octave bounce
        for i, off in enumerate([0, 7, 12, 7]):
            bass(buf, t0 + i*beat, root + off, beat*0.95)
        # chord plucks on off-beats (major triad colour)
        for i in range(4):
            for iv in (12, 16, 19):
                pluck(buf, t0 + i*beat + beat/2, root + iv, 0.34, 0.11, 0.7)
        # melody (8th notes), second pass an octave sparkle echo
        line = melody[b % len(melody)]
        for i, m in enumerate(line):
            if m:
                pluck(buf, t0 + i*beat/2, m, 0.6, 0.42)
                if b >= len(roots):
                    pluck(buf, t0 + i*beat/2 + beat/4, m + 12, 0.3, 0.10, 1.2)
        # percussion
        drum(buf, t0, 0.26); drum(buf, t0 + 2*beat, 0.22)
        for i in range(8):
            shaker(buf, t0 + i*beat/2, 0.07 if i % 2 else 0.045)
    buf = buf[:int(total*SR)]
    # gentle loop crossfade tail into head
    fade = int(0.25*SR)
    buf[:fade] += buf[-fade:] * np.linspace(1, 0, fade)
    buf[-fade:] *= np.linspace(1, 0.25, fade)
    return buf, total

def save_mp3(buf, path, peak=0.82):
    m = np.max(np.abs(buf)) or 1
    buf = buf / m * peak
    wav = path.replace('.mp3', '.wav')
    with wave.open(wav, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((buf * 32767).astype(np.int16).tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav,
                    '-codec:a', 'libmp3lame', '-b:a', '96k', path], check=True)
    os.remove(wav)
    print('wrote', path)

os.makedirs(os.path.join(OUT, 'music'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'sfx'), exist_ok=True)
for name, bpm, roots, melody in TRACKS:
    buf, total = make_track(name, bpm, roots, melody)
    save_mp3(buf, os.path.join(OUT, 'music', name + '.mp3'), 0.78)
    print(f'  {name}: {total:.1f}s loop @ {bpm}bpm')

# ---- SFX (all synthesized) ----
def sfx(name, dur, fn, peak=0.85):
    buf = np.zeros(int(dur*SR) + SR//2)
    fn(buf)
    save_mp3(buf[:int(dur*SR)], os.path.join(OUT, 'sfx', name + '.mp3'), peak)

def sweep(buf, f0, f1, dur, vol=0.6, harm=0.3):
    n = int(dur*SR); t = np.arange(n)/SR
    f = f0 * (f1/f0) ** (t/dur)
    ph = 2*np.pi*np.cumsum(f)/SR
    env = np.sin(np.pi*np.minimum(t/dur, 1))**0.7
    buf[:n] += vol*env*(np.sin(ph) + harm*np.sin(2*ph)*np.exp(-t*8))

sfx('drop', 0.28, lambda b: sweep(b, 520, 180, 0.24, 0.55))
sfx('merge', 0.45, lambda b: (sweep(b, 380, 980, 0.22, 0.6),
                              pluck(b, 0.10, 88, 0.35, 0.4), pluck(b, 0.16, 93, 0.35, 0.32)))
sfx('combo', 0.7, lambda b: [pluck(b, i*0.09, m, 0.4, 0.42)
                             for i, m in enumerate([79, 84, 88, 91, 96])])
sfx('button', 0.18, lambda b: pluck(b, 0, 84, 0.16, 0.5))
sfx('select', 0.2, lambda b: pluck(b, 0, 76, 0.18, 0.45))
sfx('powerup', 0.8, lambda b: (sweep(b, 300, 1400, 0.5, 0.45),
                               [pluck(b, 0.3+i*0.08, m, 0.4, 0.36)
                                for i, m in enumerate([84, 88, 91, 96])]))
sfx('coin', 0.5, lambda b: (pluck(b, 0, 95, 0.3, 0.45, 1.3),
                            pluck(b, 0.09, 100, 0.45, 0.45, 1.3)))
sfx('gameover', 1.4, lambda b: [pluck(b, i*0.26, m, 0.7, 0.45, 0.8)
                                for i, m in enumerate([72, 69, 65, 60])])
sfx('win', 1.2, lambda b: [pluck(b, i*0.13, m, 0.6, 0.45)
                           for i, m in enumerate([72, 76, 79, 84, 88, 91])])
sfx('shake', 0.6, lambda b: [shaker(b, i*0.05, 0.16, 0.09) for i in range(10)])
sfx('bomb', 0.7, lambda b: (drum(b, 0, 0.9), sweep(b, 900, 90, 0.5, 0.5, 0.1)))
print('audio done')

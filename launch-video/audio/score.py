# Beat-synced score + SFX + VO mix for the launch films.
# Samples: Sonic Pi sample library, all CC0 (public domain). Voice: Kokoro (Apache-2.0).
# Usage: python3 score.py vyaya|studyflow   -> ../out/<prod>-mix.wav and ../timeline/<prod>.json
import json, sys, numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly, fftconvolve

SR = 44100
BPM = 120; BEAT = 60 / BPM; BAR = 4 * BEAT
LIB = '/opt/samples/sonic-pi/etc/samples/'
prod = sys.argv[1]
_cache = {}

def load(n):
    if n not in _cache:
        d, sr = sf.read(LIB + n + '.flac', dtype='float32')
        if d.ndim == 1: d = np.stack([d, d], 1)
        _cache[n] = d
    return _cache[n].copy()

def shift(x, semis):
    if semis == 0: return x
    r = 2 ** (semis / 12); up, down = int(round(1000 / r)), 1000
    return np.stack([resample_poly(x[:, c], up, down) for c in range(2)], 1).astype('float32')

def lay(*xs):
    n = max(len(x) for x, g in xs); o = np.zeros((n, 2), 'float32')
    for x, g in xs: o[:len(x)] += x * g
    return o
def rev(x): return x[::-1].copy()
def lp(x, fc, order=2): return sosfilt(butter(order, fc, 'low', fs=SR, output='sos'), x, axis=0).astype('float32')
def hp(x, fc, order=2): return sosfilt(butter(order, fc, 'high', fs=SR, output='sos'), x, axis=0).astype('float32')

class Bus:
    def __init__(s, secs): s.b = np.zeros((int(secs * SR) + SR * 8, 2), 'float32')
    def add(s, x, t, g=1.0, pan=0.0):
        i = int(round(t * SR));
        if i < 0: x = x[-i:]; i = 0
        L = min(len(x), len(s.b) - i)
        if L <= 0: return
        gl, gr = g * min(1, 1 - pan), g * min(1, 1 + pan)
        s.b[i:i + L, 0] += x[:L, 0] * gl; s.b[i:i + L, 1] += x[:L, 1] * gr

def note_hz(m): return 440 * 2 ** ((m - 69) / 12)
def env(n, a, r):
    e = np.ones(n, 'float32'); A = int(a * SR); R = int(r * SR)
    if A: e[:A] = np.linspace(0, 1, A)
    if R: e[-R:] *= np.linspace(1, 0, R)
    return e

def pad_chord(midis, dur, bright=1.0, seed=0):
    n = int(dur * SR); t = np.arange(n) / SR; out = np.zeros((n, 2), 'float32'); rng = np.random.default_rng(seed)
    for m in midis:
        for k, det in enumerate([-0.11, -0.04, 0.05, 0.12]):
            f = note_hz(m + det); ph = rng.random()
            saw = 2 * ((t * f + ph) % 1) - 1
            out[:, k % 2] += saw.astype('float32') * 0.05
    out = lp(out, 500 + 1800 * bright, 2)
    return out * env(n, min(0.6, dur / 3), min(0.8, dur / 3))[:, None]

def reverb(x, secs=2.2, mix=0.25, seed=1):
    rng = np.random.default_rng(seed); n = int(secs * SR)
    ir = rng.standard_normal((n, 2)).astype('float32') * np.exp(-np.linspace(0, 7, n))[:, None]
    ir = lp(ir, 5000); wet = np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1)
    wet *= np.abs(x).max() / (np.abs(wet).max() + 1e-9)
    return (x * (1 - mix) + wet * mix).astype('float32')

# ---------- timelines: scene starts, VO cue times, sfx and section plans --------------------
# Every scene start sits on a beat (0.5 s grid). The HTML composition reads the same JSON.
TL = {
 'vyaya': {
  'duration': 60.0,
  'scenes': [('hook', 0.0), ('problem', 4.5), ('reveal', 8.0), ('log', 11.0), ('assist', 17.5), ('viz', 27.5), ('sankey', 30.0), ('cols3d', 34.5), ('months', 39.5), ('wall', 43.0), ('proof', 48.0), ('cta', 54.0)],
  'vo': [('hook', 0.35), ('prob', 4.8), ('meet', 9.05), ('log', 11.35), ('asst', 17.8), ('viz1', 27.7), ('viz2', 30.3), ('viz3', 35.0), ('viz4', 40.0), ('proof', 48.5), ('cta', 54.6)],
  # music sections: (start, end, kind)
  'music': [(0, 4.5, 'hits'), (4.5, 8.0, 'drone'), (8.0, 11.0, 'reveal'), (11.0, 27.5, 'groove1'), (27.5, 43.0, 'groove2'), (43.0, 48.0, 'groove3'), (48.0, 54.0, 'break'), (54.0, 60.0, 'end')],
  'hits': [0.35, 1.74, 3.05],
 },
 'studyflow': {
  'duration': 60.0,
  'scenes': [('hook', 0.0), ('problem', 4.0), ('reveal', 8.5), ('plan', 11.5), ('focus', 17.0), ('save', 24.0), ('stats', 30.0), ('heat', 36.5), ('wall', 41.5), ('proof', 47.0), ('cta', 53.0)],
  'vo': [('hook', 0.3), ('hook2', 2.2), ('prob', 4.3), ('meet', 9.3), ('plan', 11.8), ('focus', 17.3), ('save', 24.3), ('stats1', 30.3), ('stats2', 32.3), ('proof', 47.4), ('cta', 53.8)],
  'music': [(0, 4.0, 'hits'), (4.0, 8.5, 'drone'), (8.5, 11.5, 'reveal'), (11.5, 30.0, 'groove1'), (30.0, 41.5, 'groove2'), (41.5, 47.0, 'groove3'), (47.0, 53.0, 'break'), (53.0, 60.0, 'end')],
  'hits': [0.3, 2.2],
 },
}[prod]
vo_meta = {m['key']: m for m in json.load(open(f'{prod}-vo.json'))}

DUR = TL['duration']; mus = Bus(DUR); drums = Bus(DUR); fx = Bus(DUR); vo = Bus(DUR)
# A minor for Vyaya (calm, precise); D major-ish lift for StudyFlow (bright, motivating)
if prod == 'vyaya':
    prog = [(57, [57, 60, 64]), (53, [53, 57, 60]), (48, [48, 52, 55, 59]), (55, [55, 59, 62])]   # Am F Cmaj7 G
else:
    prog = [(50, [50, 54, 57]), (55, [55, 59, 62, 66]), (47, [47, 50, 54]), (57, [57, 61, 64])]   # D Gmaj7 Bm A
def chord_at(t): return prog[int(t // BAR) % 4]

def sec(kind):
    return [(a, b) for a, b, k in TL['music'] if k == kind]

kick = lay((load('bd_haus'), 1.0), (lp(load('bd_tek'), 3000), 0.6))
clap = lay((load('sn_dolf'), 0.55), (load('perc_snap'), 0.25))
hat = hp(load('hat_tap'), 6000) * 0.32
ohat = hp(load('drum_cymbal_open'), 7000)[: int(0.45 * SR)] * 0.18
keys = load('tbd_highkey_c4')
bass_s = load('bass_trance_c')

def bars(a, b):
    t = a
    while t < b - 1e-6: yield t; t += BAR

# hits: one deep hit per spoken number, tick bed
for a, b in sec('hits'):
    for h in TL['hits']:
        mus.add(load('bd_boom'), h, 0.9); fx.add(load('perc_impact2'), h, 0.35)
        mus.add(pad_chord([45, 52], 1.2, 0.3), h, 0.6)
    for i in range(int((b - a) / BEAT * 2)):
        fx.add(load('elec_tick'), a + i * BEAT / 2, 0.25 if i % 2 == 0 else 0.12)
# drone under the problem: tension, low-passed, rising filter
for a, b in sec('drone'):
    d = shift(load('ambi_glass_hum'), -12 if prod == 'vyaya' else -7)[: int((b - a + 1.5) * SR)]
    mus.add(lp(d, 900) * env(len(d), 0.8, 1.2)[:, None], a, 0.8)
    mus.add(pad_chord([45, 52, 57] if prod == 'vyaya' else [38, 45, 50], b - a + 0.5, 0.25, 3), a, 0.8)
    for i in range(int((b - a) / BEAT)):
        drums.add(lp(kick, 300), a + i * BEAT, 0.5)  # heartbeat
    r = rev(load('ambi_swoosh')); fx.add(r, b - len(r) / SR, 0.8)
    r2 = rev(hp(load('drum_cymbal_open'), 2000)); fx.add(r2, b - len(r2) / SR, 0.55)
# reveal: a breath of silence, then the hit and a held chord
for a, b in sec('reveal'):
    hit = a + 0.5
    mus.add(load('misc_cineboom'), hit, 0.9); drums.add(load('bd_boom'), hit, 1.0)
    fx.add(load('drum_splash_hard'), hit, 0.35)
    root, ch = prog[0]
    mus.add(reverb(pad_chord([root - 12] + ch, b - hit + 1.0, 0.6, 5), 3.0, 0.4), hit, 1.0)
    for i, m in enumerate(ch + [ch[0] + 12]):
        k = shift(keys, m + 12 - 72); mus.add(reverb(k, 2.0, 0.35), hit + 0.25 + i * BEAT / 2, 0.22, -0.4 + 0.25 * i)

def groove(a, b, level):
    for t0 in bars(a, b):
        root, ch = chord_at(t0 - a)
        L = min(BAR, b - t0)
        mus.add(pad_chord(ch, L + 0.3, 0.35 + 0.25 * level, int(t0)), t0, 0.55 + 0.15 * level)
        # bass: root on 1, octave pulses on 8ths in the higher levels
        bsig = shift(bass_s, root - 12 - 36)
        for i in range(8 if level >= 2 else 4):
            step = BEAT / 2 if level >= 2 else BEAT
            s = bsig[: int(step * 0.92 * SR)] * env(int(step * 0.92 * SR), 0.004, 0.05)[:, None]
            mus.add(lp(s, 1400), t0 + i * step, 0.5 if i % 2 == 0 else 0.38)
        for i in range(4):
            drums.add(kick, t0 + i * BEAT, 0.95)
            if i in (1, 3): drums.add(clap, t0 + i * BEAT, 0.7)
            drums.add(hat, t0 + i * BEAT + BEAT / 2, 1.0, 0.25)
            if level >= 2: drums.add(hat, t0 + i * BEAT + BEAT / 4, 0.4, -0.25); drums.add(hat, t0 + i * BEAT + 3 * BEAT / 4, 0.4, -0.25)
        if level >= 1:  # arpeggio, 16ths
            arp = ch + [ch[0] + 12]
            for i in range(16):
                m = arp[(i * (1 if level < 3 else 3)) % len(arp)] + 12
                k = shift(keys, m - 72)[: int(0.22 * SR)] * env(int(0.22 * SR), 0.002, 0.12)[:, None]
                mus.add(k, t0 + i * BEAT / 4, 0.16 if i % 4 else 0.22, 0.35 if i % 2 else -0.35)
        if level >= 3: drums.add(ohat, t0 + 3.5 * BEAT, 1.0)

for k, lvl in (('groove1', 1), ('groove2', 2), ('groove3', 3)):
    for a, b in sec(k): groove(a, b, lvl)
# crash at the start of each groove section
for k in ('groove1', 'groove2', 'groove3'):
    for a, b in sec(k): fx.add(hp(load('drum_splash_hard'), 3000), a, 0.28); drums.add(load('bd_boom'), a, 0.55)
# break: pads only + rising riser into the end
for a, b in sec('break'):
    root, ch = prog[2]
    mus.add(reverb(pad_chord(ch + [ch[0] + 12], b - a + 0.5, 0.5, 9), 3.0, 0.45), a, 0.85)
    for i in range(int((b - a) / BEAT)):
        k = shift(keys, ch[i % len(ch)] + 24 - 72)[: int(0.5 * SR)] * env(int(0.5 * SR), 0.002, 0.3)[:, None]
        mus.add(reverb(k, 1.6, 0.4), a + i * BEAT, 0.13, 0.3 * ((-1) ** i))
    roll = load('drum_roll'); L = int(min(len(roll) / SR, 2.5) * SR); rr = roll[:L] * np.linspace(0, 1, L)[:, None] ** 2
    drums.add(rr, b - L / SR, 0.35)
    r = rev(load('ambi_dark_woosh')); fx.add(r, b - len(r) / SR, 0.7)
# end: the big final hit, ring out
for a, b in sec('end'):
    hit = a + 0.5
    mus.add(load('misc_cineboom'), a, 1.0); drums.add(load('bd_boom'), a, 1.0); fx.add(load('drum_splash_hard'), a, 0.4)
    root, ch = prog[0]
    mus.add(reverb(pad_chord([root - 12] + ch + [ch[1] + 12], b - a + 2.0, 0.55, 11), 3.5, 0.45), a, 1.0)
    for i, m in enumerate([ch[0], ch[1], ch[2], ch[0] + 12, ch[1] + 12]):
        k = shift(keys, m + 12 - 72); mus.add(reverb(k, 2.5, 0.4), a + 0.5 + i * BEAT / 2, 0.2, -0.5 + 0.25 * i)

# whooshes on every scene cut (except first), ticks on scene starts
for name, t in TL['scenes'][1:]:
    w = load('perc_swoosh'); fx.add(w, t - 0.18, 0.45)
    fx.add(load('elec_plip'), t, 0.12)

# ---------- voice: mastered (HPF, presence, compression, gentle room) -------------
def master_voice(x):
    x = hp(x, 85, 2)
    pres = sosfilt(butter(2, [2500, 6000], 'band', fs=SR, output='sos'), x, axis=0) * 0.35
    x = x + pres
    # soft-knee compression via smoothed envelope
    e = np.abs(x).mean(1); k = int(0.01 * SR); e = np.convolve(e, np.ones(k) / k, 'same')
    thr = 0.12; g = np.where(e > thr, (thr / (e + 1e-9)) ** 0.55, 1.0)[:, None]
    x = x * g
    return reverb(x, 0.9, 0.08, 4)
for key, t in TL['vo']:
    d, sr = sf.read(f'{prod}-{key}.wav', dtype='float32')
    if sr != SR: d = resample_poly(d, SR, sr).astype('float32')
    d = np.stack([d, d], 1); vo.add(master_voice(d), t, 1.0)

# ---------- mix: duck music under voice -------------------------------------------
n = int((DUR + 1.5) * SR)
V, M, D, F = vo.b[:n], mus.b[:n], drums.b[:n], fx.b[:n]
def norm(x, peak): return x * (peak / (np.abs(x).max() + 1e-9))
V = norm(V, 0.9)
ve = np.abs(V).mean(1); k = int(0.12 * SR); ve = np.convolve(ve, np.ones(k) / k, 'same')
duck = 1 - 0.45 * np.clip(ve / 0.05, 0, 1)
k2 = int(0.15 * SR); duck = np.convolve(duck, np.ones(k2) / k2, 'same')[:, None]
bed = norm(M, 0.5) + norm(D, 0.55)
bed = bed * duck
mix = V * 1.0 + bed * 0.62 + norm(F, 0.45) * 0.8
fade = int(1.2 * SR); mix[-fade:] *= np.linspace(1, 0, fade)[:, None]
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
import os; os.makedirs('../out', exist_ok=True); os.makedirs('../timeline', exist_ok=True)
sf.write(f'../out/{prod}-mix.wav', mix, SR)
sf.write(f'../out/{prod}-vo-only.wav', V, SR)
ons = json.load(open('onsets.json'))
vo_out = [{'key': k, 't': t, 'dur': vo_meta[k]['dur'], 'text': vo_meta[k]['text'], 'onsets': [round(t + o, 2) for o in ons[f'{prod}-{k}']]} for k, t in TL['vo']]
json.dump({'duration': DUR, 'bpm': BPM, 'scenes': [{'name': n, 't': t} for n, t in TL['scenes']], 'vo': vo_out}, open(f'../timeline/{prod}.json', 'w'), indent=1)
print('ok', prod, round(len(mix) / SR, 2), 's')
for k, t in TL['vo']: print(f'  {k:7s} {t:6.2f} -> {t + vo_meta[k]["dur"]:6.2f}')

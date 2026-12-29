#!/usr/bin/env python3
"""Analyse the 30s song segment: beat grid (tempo/phase), onsets, loudness,
16 log-spaced band energies at 60 Hz, kick/snare/hat envelopes -> js/sync-data.js"""
import sys, json, base64, struct
import numpy as np
SR = 44100; HOP = 735; FPS = 60          # 735 samples = exactly 1/60 s
NFFT = 4096
pcm = np.fromfile(sys.argv[1], dtype=np.float32)
root = sys.argv[2]
n = len(pcm) // HOP
win = np.hanning(NFFT)
pad = np.concatenate([np.zeros(NFFT // 2), pcm, np.zeros(NFFT)])
freqs = np.fft.rfftfreq(NFFT, 1 / SR)
edges = np.geomspace(40, 16000, 17)
band_idx = [np.where((freqs >= edges[i]) & (freqs < edges[i + 1]))[0] for i in range(16)]
bands = np.zeros((n, 16), np.float32); flux = np.zeros(n); lowE = np.zeros(n); midE = np.zeros(n); hiE = np.zeros(n); loud = np.zeros(n)
prev = None
for i in range(n):
    seg = pad[i * HOP: i * HOP + NFFT] * win
    spec = np.abs(np.fft.rfft(seg))
    P = spec ** 2
    for b in range(16):
        bands[i, b] = P[band_idx[b]].sum()
    lowE[i] = P[(freqs >= 30) & (freqs < 130)].sum()
    midE[i] = P[(freqs >= 1500) & (freqs < 5000)].sum()
    hiE[i] = P[(freqs >= 7000) & (freqs < 15000)].sum()
    loud[i] = P.sum()
    mag = np.log1p(spec * 50)
    flux[i] = 0 if prev is None else np.maximum(mag - prev, 0).sum()
    prev = mag
def db_norm(x, floor_db=-50.0):
    x = np.maximum(x, 1e-12)
    r = 10 * np.log10(x)
    r = r - r.max()
    out = (r - floor_db) / (-floor_db)
    return np.clip(out, 0, 1)
def smooth(x, k):
    kk = np.ones(k) / k
    return np.convolve(x, kk, mode='same')
# bands: per-band normalized (dB), smoothed a little
B = np.stack([db_norm(bands[:, b], -42) for b in range(16)], 1)
B = np.stack([smooth(B[:, b], 2) for b in range(16)], 1)
# kick: low band with fast attack / slow release, normalized by a rolling max
low = db_norm(lowE, -36)
kick = np.zeros(n)
for i in range(n):
    a = low[i] - low[i - 1] if i > 0 else 0
    prevk = kick[i - 1] if i > 0 else 0
    kick[i] = max(prevk * 0.86, low[i] * 0.9) if a <= 0.0 else max(low[i], prevk * 0.86)
mid = smooth(db_norm(midE, -40), 2); hi = smooth(db_norm(hiE, -36), 1)
# tempo by autocorrelation of flux at 60 Hz lags (60-180 bpm)
fl = flux - flux.mean()
ac = np.correlate(fl, fl, mode='full')[len(fl) - 1:]
bpms = np.arange(60, 181, 0.5); lags = 60 * FPS / bpms
scores = [sum(ac[int(round(l * m))] * w for m, w in ((1, 1.0), (2, 0.6), (4, 0.3), (0.5, 0.3)) if int(round(l * m)) < n) for l in lags]
bpm = float(bpms[int(np.argmax(scores))])
beat = 60 * FPS / bpm
# phase: maximise summed flux at grid positions
best = (-1, 0)
for ph in np.arange(0, beat, 0.25):
    s = sum(fl[int(round(ph + k * beat))] for k in range(int((n - ph) / beat)))
    if s > best[0]: best = (s, ph)
phase = best[1] / FPS
# onsets: flux peaks
on = []
for i in range(1, n - 1):
    if flux[i] > flux[i - 1] and flux[i] >= flux[i + 1] and flux[i] > np.mean(flux) + 0.6 * np.std(flux):
        on.append(round(i / FPS, 3))
        on = on[-1:] if False else on
# merge onsets closer than 0.12 s
merged = []
for o in on:
    if merged and o - merged[-1] < 0.12: continue
    merged.append(o)
# downbeat guess: beat index with max average low energy (bars of 4)
beat_times = [phase + k * beat for k in range(int((n / FPS - phase) / beat) + 1)]
bar_scores = [0.0] * 4
for k, bt in enumerate(beat_times):
    i0 = int(bt * FPS); bar_scores[k % 4] += low[i0:i0 + 12].sum() if i0 + 12 < n else 0
downbeat = int(np.argmax(bar_scores))
# sections by loudness (10 Hz) -> 4 sections of equal length plus energy envelope
L10 = [round(float(np.mean(loud[int(i * 6):int(i * 6) + 6]) / loud.max()), 3) for i in range(n // 6)]
def b64(a): return base64.b64encode(a.astype(np.uint8).tobytes()).decode()
data = {
    "duration": round(len(pcm) / SR, 3), "fps": FPS,
    "bpm": round(bpm, 2), "beat": round(60 / bpm, 5), "phase": round(phase, 4), "downbeat": downbeat,
    "onsets": merged[:400], "levels": L10,
    "bands": b64(np.round(B * 255)), "nbands": 16,
    "kick": b64(np.round(np.clip(kick, 0, 1) * 255)),
    "snare": b64(np.round(np.clip(mid, 0, 1) * 255)),
    "hat": b64(np.round(np.clip(hi, 0, 1) * 255)),
}
src = "// Sync data: analysed from assets/vevo-30s.mp3 (see tools/analyze_audio.py).\n// Beat grid, onsets, loudness, 16 spectrum bands + kick/snare/hat envelopes (60 Hz, base64 bytes 0-255).\nwindow.SYNC = " + json.dumps(data, separators=(',', ':')) + ";\n"
open(root + "/js/sync-data.js", "w").write(src)
print(json.dumps({k: (v if k not in ("bands", "kick", "snare", "hat", "onsets", "levels") else (len(v) if isinstance(v, str) else len(v))) for k, v in data.items()}))
print("onsets:", merged[:60])

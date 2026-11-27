import soundfile as sf, numpy as np, json, sys, glob
out = {}
for f in sorted(glob.glob('*-*.wav')):
    if 'mix' in f: continue
    d, sr = sf.read(f); e = np.convolve(np.abs(d), np.ones(int(.02*sr))/int(.02*sr), 'same'); on = e > 0.02
    # phrase starts after >=180ms silence
    starts = [0.0]; sil = 0
    for i in range(0, len(on), int(.01*sr)):
        if not on[i]: sil += .01
        else:
            if sil >= .18 and i/sr > .05: starts.append(round(i/sr, 2))
            sil = 0
    out[f[:-4]] = starts
json.dump(out, open('onsets.json', 'w'), indent=0)
for k, v in out.items(): print(k, v)

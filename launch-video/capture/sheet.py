import sys, glob, json
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 8
fs = sorted(glob.glob(d + '/f*.jpg')); pick = [fs[int(i * (len(fs) - 1) / (n - 1))] for i in range(n)]
ims = [Image.open(f) for f in pick]; w, h = ims[0].size; sc = 360 / h if h > w else 300 / h
tw, th = int(w * sc), int(h * sc); S = Image.new('RGB', (tw * min(n, 8), th * ((n + 7) // 8)), 'black'); D = ImageDraw.Draw(S)
for i, (f, im) in enumerate(zip(pick, ims)):
    S.paste(im.resize((tw, th)), ((i % 8) * tw, (i // 8) * th)); D.text(((i % 8) * tw + 4, (i // 8) * th + 4), f.split('/')[-1], fill='yellow')
S.save(out)

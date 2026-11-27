import sys, glob
from PIL import Image, ImageDraw
pat, out = sys.argv[1], sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 4
fs = sorted(glob.glob(pat), key=lambda f: float(f.rsplit('-', 1)[1][:-4]))
im0 = Image.open(fs[0]); w, h = im0.size; tw = 480 if w > h else 270; th = int(h * tw / w)
S = Image.new('RGB', (tw * cols, th * ((len(fs) + cols - 1) // cols)), 'black'); D = ImageDraw.Draw(S)
for i, f in enumerate(fs):
    S.paste(Image.open(f).resize((tw, th)), ((i % cols) * tw, (i // cols) * th)); D.text(((i % cols) * tw + 4, (i // cols) * th + 4), f.rsplit('-', 1)[1][:-4], fill='yellow')
S.save(out)

# Klipper ut ett föremål ur ett mobilfoto mot ljust bord och lägger en mjuk tecknad skugga under.
# python verktyg/utklipp.py in.webp ut.png [radie] [tröskel] [kanttröskel] [diagnos.jpg]
# Selja: radie 26, Noret: radie 8; tröskel 0.72, kanttröskel 0.06. Diagnosbilden visar konturen i rött på fotot.
import sys, numpy as np
from PIL import Image, ImageFilter, ImageDraw
src, dst = sys.argv[1], sys.argv[2]
R = int(sys.argv[3]) if len(sys.argv) > 3 else 24
T = float(sys.argv[4]) if len(sys.argv) > 4 else 0.5
E = float(sys.argv[5]) if len(sys.argv) > 5 else 0.05
diag = sys.argv[6] if len(sys.argv) > 6 else None
img = Image.open(src).convert('RGB')
im = np.asarray(img).astype(np.float32) / 255
h, w, _ = im.shape
b = 24
border = np.concatenate([im[:b].reshape(-1,3), im[-b:].reshape(-1,3), im[:, :b].reshape(-1,3), im[:, -b:].reshape(-1,3)])
bg = np.percentile(border, 75, axis=0)
v = np.clip(im / bg, 0, 1)
a = np.clip((1 - v.min(axis=2) - 0.075) / 0.925, 0, 1)
L = Image.fromarray((v.mean(axis=2) * 255).astype(np.uint8))
hp = np.abs(np.asarray(L).astype(np.float32) - np.asarray(L.filter(ImageFilter.GaussianBlur(2.5))).astype(np.float32)) / 255
seed = (a > T) | (hp > E)
# ta bort enstaka prickar (bordets struktur): kräver lite grannar
dens = np.asarray(Image.fromarray(seed.astype(np.uint8) * 255).filter(ImageFilter.BoxBlur(3))).astype(np.float32) / 255
seed = seed & (dens > 0.18)
def konv(m, r):
    yy, xx = np.mgrid[-r:r+1, -r:r+1]; k = ((xx*xx + yy*yy) <= r*r).astype(np.float32)
    H, W = m.shape[0] + 2*r + 1, m.shape[1] + 2*r + 1
    f = np.fft.irfft2(np.fft.rfft2(m, (H, W)) * np.fft.rfft2(k, (H, W)), (H, W))
    return f[r:r+m.shape[0], r:r+m.shape[1]], k.sum()
def dilate(m, r): c, _ = konv(m.astype(np.float32), r); return c > 0.5
def erode(m, r): c, s = konv(m.astype(np.float32), r); return c > s - 0.5
P = R + 4
m = np.pad(seed, P)
m = erode(dilate(m, R), R)
mk = Image.fromarray((m * 255).astype(np.uint8)).copy()
ImageDraw.floodfill(mk, (0, 0), 128)
fylld = np.asarray(mk) != 128
fylld = fylld[P:-P, P:-P]
# största delen: fyll från tyngdpunkten av den största massan
mk2 = Image.fromarray((fylld * 255).astype(np.uint8)).copy()
ys, xs = np.where(fylld)
cy, cx = int(np.median(ys)), int(np.median(xs))
if not fylld[cy, cx]:
    i = np.argmin((ys - cy)**2 + (xs - cx)**2); cy, cx = int(ys[i]), int(xs[i])
ImageDraw.floodfill(mk2, (cx, cy), 200)
obj = (np.asarray(mk2) == 200)
# lätt in-erodering så att ingen bordskant syns, sedan mjuk kant
obj = erode(obj, 2)
o = Image.fromarray((obj * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2)).point(lambda p: 255 if p > 128 else 0).filter(ImageFilter.GaussianBlur(0.8))
keep = np.asarray(o).astype(np.float32) / 255
if diag:
    e = np.asarray(Image.fromarray((keep > .5).astype(np.uint8)*255).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.FIND_EDGES)) > 0
    d = np.asarray(img).copy(); d[e] = [255, 0, 0]; Image.fromarray(d).save(diag, quality=85)
# större duk så att skuggan inte klipps
pad = int(max(w, h) * 0.12)
keep = np.pad(keep, pad); v = np.pad(v, ((pad, pad), (pad, pad), (0, 0)), constant_values=1)
h2, w2 = keep.shape
ys, xs = np.where(keep > 0.5)
x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
ow, oh = float(x1 - x0), float(y1 - y0)
sk = Image.new('L', (w2, h2), 0); dr = ImageDraw.Draw(sk)
cx, cy = (x0 + x1) / 2 + ow * 0.03, y1 - oh * 0.04
dr.ellipse((cx - ow * 0.44, cy - ow * 0.065, cx + ow * 0.44, cy + ow * 0.065), fill=120)
sk = np.asarray(sk.filter(ImageFilter.GaussianBlur(ow * 0.055))).astype(np.float32) / 255
kontakt = Image.fromarray((keep * 255).astype(np.uint8)).transform((w2, h2), Image.AFFINE, (1, 0, 0, 0, 1, -oh * 0.025))
kontakt = np.asarray(kontakt.filter(ImageFilter.GaussianBlur(ow * 0.015))).astype(np.float32) / 255 * 0.28
sh = np.clip(sk + kontakt, 0, 0.6) * (1 - keep)
alpha = keep + sh
warm = np.array([0.20, 0.07, 0.04], np.float32)
rgb = v * keep[..., None] + warm * (1 - keep[..., None])
ut = Image.fromarray((np.dstack([np.clip(rgb, 0, 1), np.clip(alpha, 0, 1)]) * 255).round().astype(np.uint8), 'RGBA')
ut.crop(ut.getbbox()).save(dst)

# Gör om sidans bilder från utklippen (PNG från verktyg/utklipp.py) i mappen R:
# hero (genomskinliga), varurutor 1000 x 1250 på rosa, A:et och Stripe-bilderna.
# Kör från repots rot: python verktyg/bilder.py <mapp med selja-1..3.png, noret-1..4.png, noret-a.png> .
import sys
from PIL import Image
R, UT = sys.argv[1], sys.argv[2]
ROSA = (233, 206, 194, 255)
def las(n):
    im = Image.open(f'{R}/{n}.png').convert('RGBA'); return im.crop(im.getbbox())
def ruta(im, W, H, frac, cy=0.48, bakgrund=ROSA):
    s = frac * W / im.width
    if im.height * s > H * 0.86: s = H * 0.86 / im.height
    o = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    b = Image.new('RGBA', (W, H), bakgrund)
    b.alpha_composite(o, (round((W - o.width) / 2), round(H * cy - o.height / 2)))
    return b
def spara(im, p, **kw):
    if p.endswith('.jpg'): im.convert('RGB').save(p, quality=88, **kw)
    else: im.save(p, quality=86, method=6, **kw)
# hero: bredd som förut, genomskinlig
for n, bredd in (('selja-1', 904), ('noret-1', 740)):
    im = las(n); namn = n.split('-')[0]
    for w, suf in ((bredd, ''), (600, '-600')):
        spara(im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), f'{UT}/img/hero/{namn}{suf}.webp')
for namn, antal, frac in (('selja', 4, 0.76), ('noret', 4, 0.66)):
    for i in range(1, antal + 1):
        r = ruta(las(f'{namn}-{i}'), 1000, 1250, frac)
        spara(r.convert('RGB'), f'{UT}/img/vara/{namn}-{i}.webp')
        spara(r.convert('RGB').resize((500, 625), Image.LANCZOS), f'{UT}/img/vara/{namn}-{i}-500.webp')
    spara(ruta(las(f'{namn}-1'), 800, 800, 0.74, 0.5), f'{UT}/img/stripe-{namn}.jpg')
spara(ruta(las('noret-a'), 1000, 1000, 0.7, 0.5).convert('RGB'), f'{UT}/img/signatur-a.webp')
for n in ('selja', 'noret'):
    im = Image.open(f'{UT}/img/hero/{n}.webp'); print(n, im.size)

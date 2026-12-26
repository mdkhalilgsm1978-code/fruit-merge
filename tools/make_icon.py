#!/usr/bin/env python3
"""Fruit Merge: Bazaar King — launcher icon + splash art (original, PIL)."""
import math, os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..')

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def radial(size, cx, cy, r, inner, outer):
    img = Image.new('RGB', (size, size), outer)
    d = ImageDraw.Draw(img)
    steps = 60
    for i in range(steps, 0, -1):
        t = i / steps
        d.ellipse([cx - r*t, cy - r*t, cx + r*t, cy + r*t], fill=lerp(inner, outer, t))
    return img

def watermelon(d, cx, cy, r):
    d.ellipse([cx-r, cy-r, cx+r, cy+r], fill=(22, 163, 74), outline=(20, 83, 45), width=max(2,int(r//22)))
    # stripes clipped to the circle via an overlay layer
    S = int(r * 2) + 4
    layer = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(layer)
    for i in range(-3, 4):
        x = S/2 + i * r * 0.34
        pts = [(x + math.sin(t/22*math.pi) * i * r * 0.045, 2 + t/22*2*r) for t in range(23)]
        ld.line(pts, fill=(10, 90, 45, 255), width=max(3, int(r*0.13)))
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).ellipse([2, 2, S-2, S-2], fill=255)
    base = d._image
    base.paste(layer, (int(cx-r)-2, int(cy-r)-2), Image.composite(
        layer.split()[3], Image.new('L', (S, S), 0), mask))
    d.ellipse([cx-r, cy-r, cx+r, cy+r], outline=(20, 83, 45), width=max(2,int(r//22)))
    # face
    er = r * 0.085
    for s in (-1, 1):
        ex, ey = cx + s*r*0.34, cy - r*0.05
        d.ellipse([ex-er, ey-er*1.25, ex+er, ey+er*1.25], fill=(50, 30, 10))
        d.ellipse([ex-er*0.7, ey-er*0.85, ex-er*0.05, ey-er*0.2], fill=(255, 255, 255))
        d.ellipse([cx+s*r*0.58-r*0.15, cy+r*0.07, cx+s*r*0.58+r*0.15, cy+r*0.25], fill=(255, 140, 160))
    d.arc([cx-r*0.2, cy-r*0.02, cx+r*0.2, cy+r*0.34], 15, 165, fill=(50, 30, 10), width=max(3,int(r//18)))
    # crown
    w, h, top = r*0.66, r*0.42, cy - r*0.98
    pts = [(cx-w/2, top), (cx-w/2, top-h*0.75), (cx-w*0.22, top-h*0.35),
           (cx, top-h), (cx+w*0.22, top-h*0.35), (cx+w/2, top-h*0.75), (cx+w/2, top)]
    d.polygon(pts, fill=(250, 204, 21), outline=(146, 64, 14))
    d.ellipse([cx-r*0.07, top-h*0.36, cx+r*0.07, top-h*0.14], fill=(225, 29, 72))

def mango(d, cx, cy, r):
    d.ellipse([cx-r, cy-r*0.94, cx+r, cy+r*0.94], fill=(245, 158, 11), outline=(180, 83, 9), width=max(2,int(r//20)))
    d.ellipse([cx+r*0.05, cy+r*0.05, cx+r*0.95, cy+r*0.9], fill=(244, 114, 80))
    d.line([(cx, cy-r*0.9), (cx+r*0.25, cy-r*1.15)], fill=(109, 76, 31), width=max(3,int(r//12)))
    er = r*0.09
    for s in (-1, 1):
        ex, ey = cx + s*r*0.32, cy - r*0.05
        d.ellipse([ex-er, ey-er*1.25, ex+er, ey+er*1.25], fill=(50, 30, 10))
        d.ellipse([ex-er*0.7, ey-er*0.85, ex, ey-er*0.2], fill=(255, 255, 255))
    d.arc([cx-r*0.18, cy, cx+r*0.18, cy+r*0.32], 15, 165, fill=(50, 30, 10), width=max(3,int(r//16)))

def strawberry(d, cx, cy, r):
    d.ellipse([cx-r, cy-r, cx+r, cy+r], fill=(244, 63, 94), outline=(159, 18, 57), width=max(2,int(r//20)))
    for row in range(4):
        for i in range(4):
            x = cx + (i-1.5)*r*0.4 + (row % 2)*r*0.18
            y = cy + (row-1.4)*r*0.36
            if (x-cx)**2 + (y-cy)**2 < (r*0.82)**2:
                d.ellipse([x-r*0.05, y-r*0.08, x+r*0.05, y+r*0.08], fill=(255, 240, 200))
    for i in range(-2, 3):
        d.polygon([(cx+i*r*0.18, cy-r*0.82), (cx+i*r*0.34, cy-r*1.22), (cx+(i+1)*r*0.18, cy-r*0.8)],
                  fill=(34, 160, 75))
    er = r*0.1
    for s in (-1, 1):
        ex, ey = cx + s*r*0.3, cy + r*0.02
        d.ellipse([ex-er, ey-er*1.25, ex+er, ey+er*1.25], fill=(50, 30, 10))
        d.ellipse([ex-er*0.7, ey-er*0.85, ex, ey-er*0.2], fill=(255, 255, 255))
    d.arc([cx-r*0.16, cy+r*0.06, cx+r*0.16, cy+r*0.36], 15, 165, fill=(50, 30, 10), width=max(3,int(r//15)))

def awning(d, w, h):
    stripe = w / 8
    for i in range(8):
        col = (225, 29, 72) if i % 2 == 0 else (255, 247, 224)
        d.rectangle([i*stripe, 0, (i+1)*stripe, h], fill=col)
        d.pieslice([i*stripe, h-stripe/2, (i+1)*stripe, h+stripe/2], 0, 180, fill=col)
    d.line([(0, h), (w, h)], fill=(185, 28, 28), width=max(2, w//160))

def icon_art(size, transparent=False):
    S = size * 4
    if transparent:
        img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    else:
        img = radial(S, S*0.5, S*0.42, S*0.85, (255, 247, 221), (255, 205, 120)).convert('RGBA')
    d = ImageDraw.Draw(img)
    if not transparent:
        awning(d, S, int(S*0.13))
    mango(d, S*0.24, S*0.68, S*0.185)
    strawberry(d, S*0.78, S*0.70, S*0.165)
    watermelon(d, S*0.51, S*0.55, S*0.30)
    return img.resize((size, size), Image.LANCZOS)

def splash(w, h):
    S = 2
    img = radial(max(w, h)*S, w*S/2, h*S*0.4, max(w, h)*S*0.8,
                 (20, 96, 74), (8, 57, 44)).crop((0, 0, w*S, h*S)).convert('RGBA')
    d = ImageDraw.Draw(img)
    awning(d, w*S, int(h*S*0.07))
    r = min(w, h) * S * 0.30
    mango(d, w*S*0.22, h*S*0.62, r*0.55)
    strawberry(d, w*S*0.79, h*S*0.63, r*0.5)
    watermelon(d, w*S*0.5, h*S*0.52, r)
    return img.resize((w, h), Image.LANCZOS)

# store icon 512 + public copy
icon_art(512).save(os.path.join(ROOT, 'icon-512.png'))
icon_art(512).save(os.path.join(ROOT, 'public', 'assets', 'icon-512.png'))

densities = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
res = os.path.join(ROOT, 'android/app/src/main/res')
for dens, px in densities.items():
    folder = os.path.join(res, f'mipmap-{dens}')
    icon_art(px).save(os.path.join(folder, 'ic_launcher.png'))
    # round: circular mask
    img = icon_art(px)
    mask = Image.new('L', (px, px), 0)
    ImageDraw.Draw(mask).ellipse([0, 0, px, px], fill=255)
    out = Image.new('RGBA', (px, px), (0, 0, 0, 0)); out.paste(img, (0, 0), mask)
    out.save(os.path.join(folder, 'ic_launcher_round.png'))
    # adaptive foreground: transparent, art inside safe zone (66%)
    fg = Image.new('RGBA', (px, px), (0, 0, 0, 0))
    art = icon_art(int(px*0.82), transparent=True)
    fg.paste(art, ((px-art.width)//2, (px-art.height)//2), art)
    fg.save(os.path.join(folder, 'ic_launcher_foreground.png'))

# adaptive background colour -> warm cream
bg = os.path.join(res, 'values/ic_launcher_background.xml')
with open(bg, 'w') as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
            '    <color name="ic_launcher_background">#FFF3D6</color>\n</resources>\n')

# splash screens: regenerate at each existing size
for folder in sorted(os.listdir(res)):
    path = os.path.join(res, folder, 'splash.png')
    if folder.startswith('drawable') and os.path.exists(path):
        with Image.open(path) as old:
            w, h = old.size
        splash(w, h).save(path)
        print('splash', folder, w, h)
print('icons done')

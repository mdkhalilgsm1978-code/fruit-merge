#!/usr/bin/env python3
"""Process AI-generated art (assets-src/) into game assets (public/assets/).
Fruit sprite sheet (4x3, magenta bg) -> chroma-keyed transparent sprites.
Background, logo emblem, launcher icon + mipmaps + splash screens."""
import os
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'assets-src')
OUT = os.path.join(ROOT, 'public', 'assets')
NAMES = ['litchi', 'strawberry', 'lemon', 'orange', 'apple', 'guava',
         'mango', 'pineapple', 'coconut', 'jackfruit', 'watermelon']

sheet = Image.open(os.path.join(
    SRC, 'media-generation-mobile-game-fruit-sprite-sheet-0-d8b60574-677c-474a-972e-a2c9f566743c.webp')).convert('RGB')
W, H = sheet.size
cw, ch = W // 4, H // 3
os.makedirs(os.path.join(OUT, 'fruits'), exist_ok=True)
for i, name in enumerate(NAMES):
    cell = sheet.crop(((i % 4) * cw, (i // 4) * ch, (i % 4 + 1) * cw, (i // 4 + 1) * ch))
    px = cell.load()
    alpha = Image.new('L', cell.size, 0)
    ap = alpha.load()
    for y in range(cell.size[1]):
        for x in range(cell.size[0]):
            r, g, b = px[x, y]
            # magenta-ness: high R+B, low G
            m = min(r, b) - g
            if m > 90:
                ap[x, y] = 0
            elif m > 35:
                ap[x, y] = int(255 * (90 - m) / 55)
                # despill: pull magenta fringe toward green channel
                px[x, y] = (min(r, g + 60), g, min(b, g + 60))
            else:
                ap[x, y] = 255
    alpha = alpha.filter(ImageFilter.GaussianBlur(1.2))
    sprite = cell.convert('RGBA')
    sprite.putalpha(alpha)
    bbox = alpha.getbbox()
    sprite = sprite.crop(bbox)
    # pad to square, fruit centered
    side = max(sprite.size)
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.alpha_composite(sprite, ((side - sprite.size[0]) // 2, (side - sprite.size[1]) // 2))
    sq = sq.resize((256, 256), Image.LANCZOS)
    sq.save(os.path.join(OUT, 'fruits', f'{i:02d}-{name}.webp'), quality=86, method=6)
    print(name, 'bbox', bbox, '->', sq.size)

# Background: portrait bazaar
bg = Image.open(os.path.join(
    SRC, 'media-generation-vertical-portrait-mobile-game-0-1cfb9db1-bf45-47d1-8e82-6f9619f8338e.webp')).convert('RGB')
bg.resize((720, 1280), Image.LANCZOS).save(
    os.path.join(OUT, 'bg-bazaar.jpg'), quality=84, optimize=True)
print('bg-bazaar.jpg', os.path.getsize(os.path.join(OUT, 'bg-bazaar.jpg')))

# Logo emblem: autocrop near-cream border, keep a little margin
logo = Image.open(os.path.join(
    SRC, 'media-generation-beautiful-mobile-game-logo-emb-0-75f197d6-451d-47fa-ac3c-5fc0ca2bacbe.webp')).convert('RGB')
small = logo.resize((logo.size[0] // 4, logo.size[1] // 4))
sp = small.load()
mask = Image.new('L', small.size, 0)
mp = mask.load()
for y in range(small.size[1]):
    for x in range(small.size[0]):
        r, g, b = sp[x, y]
        if not (r > 238 and g > 228 and b > 210):
            mp[x, y] = 255
bb = mask.getbbox()
box = (max(0, bb[0] * 4 - 30), max(0, bb[1] * 4 - 30),
       min(logo.size[0], bb[2] * 4 + 30), min(logo.size[1], bb[3] * 4 + 30))
logo.crop(box).resize((880, int(880 * (box[3] - box[1]) / (box[2] - box[0]))), Image.LANCZOS).save(
    os.path.join(OUT, 'logo-emblem.jpg'), quality=88, optimize=True)
print('logo-emblem.jpg', box, os.path.getsize(os.path.join(OUT, 'logo-emblem.jpg')))

# Launcher icon + mipmaps + adaptive foreground + splash
icon = Image.open(os.path.join(
    SRC, 'media-generation-fruit-merge-icon-0-3ab35133-80e8-4421-86e7-1ab53df4547a.webp')).convert('RGB')
icon.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, 'icon-512.png'), optimize=True)
icon.resize((512, 512), Image.LANCZOS).save(os.path.join(ROOT, 'icon-512.png'), optimize=True)
RES = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
for density, size in [('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)]:
    d = os.path.join(RES, f'mipmap-{density}')
    icon.resize((size, size), Image.LANCZOS).save(os.path.join(d, 'ic_launcher.png'))
    # round mask
    rnd = icon.resize((size, size), Image.LANCZOS).convert('RGBA')
    m = Image.new('L', (size * 4, size * 4), 0)
    from PIL import ImageDraw
    ImageDraw.Draw(m).ellipse((0, 0, size * 4, size * 4), fill=255)
    rnd.putalpha(m.resize((size, size), Image.LANCZOS))
    rnd.save(os.path.join(d, 'ic_launcher_round.png'))
    # adaptive foreground: icon padded into safe zone on cream
    fg_size = size * 108 // 48
    fg = Image.new('RGB', (fg_size, fg_size), (255, 243, 214))
    inner = int(fg_size * 0.78)
    fg.paste(icon.resize((inner, inner), Image.LANCZOS),
             ((fg_size - inner) // 2, (fg_size - inner) // 2))
    fg.save(os.path.join(d, 'ic_launcher_foreground.png'))
print('mipmaps done')

for path in [os.path.join(RES, d, 'splash.png') for d in os.listdir(RES)
             if os.path.exists(os.path.join(RES, d, 'splash.png'))]:
    w, h = Image.open(path).size
    sp_img = Image.new('RGB', (w, h), (255, 243, 214))
    side = int(min(w, h) * 0.72)
    sp_img.paste(icon.resize((side, side), Image.LANCZOS), ((w - side) // 2, (h - side) // 2))
    sp_img.save(path)
    print('splash', path, (w, h))

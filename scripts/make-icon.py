"""Generates build/icon.png (512) and build/icon.ico from scratch. Run: python3 scripts/make-icon.py"""
from PIL import Image, ImageDraw, ImageFilter
import math, os

S = 1024
os.makedirs('build', exist_ok=True)

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

# diagonal gradient violet -> indigo -> cyan
c1, c2, c3 = (139, 92, 246), (79, 70, 229), (34, 211, 238)
grad = Image.new('RGB', (S, S))
px = grad.load()
for y in range(S):
    for x in range(S):
        t = (x * 0.55 + y * 0.9) / (S * 1.45)
        px[x, y] = lerp(c1, c2, t / 0.55) if t < 0.55 else lerp(c2, c3, (t - 0.55) / 0.45)

mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle((40, 40, S - 40, S - 40), radius=230, fill=255)
img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
img.paste(grad, (0, 0), mask)

# soft highlight
hl = Image.new('RGBA', (S, S), (0, 0, 0, 0))
ImageDraw.Draw(hl).ellipse((-200, -420, S + 200, 420), fill=(255, 255, 255, 46))
hl = hl.filter(ImageFilter.GaussianBlur(40))
img = Image.alpha_composite(img, Image.composite(hl, Image.new('RGBA', (S, S), (0, 0, 0, 0)), mask))

d = ImageDraw.Draw(img)
# film frame
fx0, fy0, fx1, fy1 = 250, 290, 774, 734
d.rounded_rectangle((fx0, fy0, fx1, fy1), radius=64, outline=(255, 255, 255, 255), width=40)
# sprocket holes
for i in range(4):
    y = fy0 + 70 + i * 92
    d.rounded_rectangle((fx0 + 4 - 4, y, fx0 + 4 + 0, y), radius=0, fill=None)
for side in (fx0 + 14, fx1 - 14 - 34):
    for i in range(4):
        y = fy0 + 60 + i * 96
        d.rounded_rectangle((side - 2, y, side + 34 - 2, y + 40), radius=10, fill=(255, 255, 255, 235))
# play triangle (check-ish accent)
cx, cy = 512, 512
d.polygon([(cx - 56, cy - 84), (cx - 56, cy + 84), (cx + 96, cy)], fill=(255, 255, 255, 255))

img.resize((512, 512), Image.LANCZOS).save('build/icon.png')
img.resize((256, 256), Image.LANCZOS).save('build/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
print('ok')

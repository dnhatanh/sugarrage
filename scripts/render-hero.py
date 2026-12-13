"""Renders the spinning cookie hero video from a cookie cut-out. Needs OpenCV, NumPy and ffmpeg.

    python3 scripts/render-hero.py
"""
import subprocess, tempfile
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent / 'public'
W, H, FPS, N = 900, 700, 30, 240          # 8 second seamless loop
BG = np.array([31, 43, 171], np.float32)  # #ab2b1f in BGR
CX, CY, DIAM, TILT, THICK = W / 2, 318, 540, 0.66, 58

src = cv2.imread(str(ROOT / 'img/sea-salt-chunk.webp'), cv2.IMREAD_UNCHANGED).astype(np.float32)
src[..., 3] /= 255
src[..., :3] *= src[..., 3:]              # premultiplied alpha
S = src.shape[0]
rng = np.random.default_rng(7)

# golden baked rim on the top face, so the edge reads as cookie rather than a flat photo
dist = cv2.distanceTransform((src[..., 3] > .5).astype(np.uint8), cv2.DIST_L2, 5)
rim = np.clip(1 - dist / (S * .11), 0, 1)[..., None] ** 1.6
src[..., :3] *= 1 - rim * (1 - np.array([.50, .70, .86], np.float32))

def noise(cell, seed):
    g = np.random.default_rng(seed).random((S // cell + 2, S // cell + 2)).astype(np.float32)
    return cv2.resize(g, (S, S), interpolation=cv2.INTER_CUBIC)

# side of the cookie: crumbly dough, a different texture at each depth so nothing streaks
outline = (src[..., 3] > .5).astype(np.uint8)
sides = []
for i in range(THICK // 2):
    v = .55 * noise(22, i // 3) + .3 * noise(9, 100 + i // 2) + .15 * noise(4, 200 + i)
    v = np.clip((v - .5) * 1.9 + .5, 0, 1)[..., None]
    col = np.array([38, 88, 148], np.float32) * (1 - v) + np.array([92, 160, 222], np.float32) * v
    k = i / (THICK // 2) * 2                        # blend between depth fields so chips stay rounded
    a0, b0 = noise(24, 300 + int(k)), noise(24, 301 + int(k))
    choc = np.clip((a0 + (b0 - a0) * (k % 1) - .73) * 6, 0, .9)[..., None]
    col = col * (1 - choc) + np.array([22, 34, 62], np.float32) * choc
    depth = i / (THICK // 2 - 1)                    # 0 = just under the top, 1 = bottom
    col *= 1.02 - .5 * depth ** 1.5
    a = src[..., 3:]
    sides.append(np.dstack([col * a, a]).astype(np.float32))

def matrix(angle, scale, cx, cy, squash):
    m = cv2.getRotationMatrix2D((S / 2, S / 2), angle, scale)
    m[0, 2] += cx - S / 2
    m[1] *= squash
    m[1, 2] += cy - S / 2 * squash
    return m

def over(dst, layer):
    dst *= 1 - layer[..., 3:]
    dst += layer[..., :3]

def warp(img, m, size=(W, H)):
    return cv2.warpAffine(img, m, size, flags=cv2.INTER_LINEAR)

# crumbs: small irregular pieces cut out of the cookie itself
def crumb(r):
    while True:
        x, y = rng.integers(60, S - 60, 2)
        if src[y, x, 3] > .99:
            break
    patch = src[y - r:y + r, x - r:x + r].copy()
    pts = [(r + np.cos(a) * r * rng.uniform(.55, .95), r + np.sin(a) * r * rng.uniform(.55, .95)) for a in np.linspace(0, 2 * np.pi, 8)[:-1]]
    mask = np.zeros((2 * r, 2 * r), np.uint8)
    cv2.fillPoly(mask, [np.array(pts, np.int32)], 255, cv2.LINE_AA)
    patch *= mask[..., None].astype(np.float32) / 255
    return patch

crumbs = [(crumb(int(rng.integers(9, 27))), i / 18 * 2 * np.pi + rng.uniform(-.15, .15), rng.uniform(345, 415),
           rng.uniform(-70, 70), int(rng.choice([-2, -1, 1, 2]))) for i in range(18)]

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
glow = np.clip(1 - np.hypot((xx - CX) / 420, (yy - CY) / 330), 0, 1)[..., None] ** 2
backdrop = BG + glow * np.array([20, 45, 40], np.float32)
light = np.clip(1.08 - ((xx - CX + 160) ** 2 + (yy - CY + 150) ** 2) / 900000, .84, 1.08)[..., None]

tmp = Path(tempfile.mkdtemp())
for f in range(N):
    t = f / N
    angle = -360 * t
    bob = 12 * np.sin(2 * np.pi * t * 2)
    frame = backdrop.copy()

    shadow = np.zeros((H // 4, W // 4), np.float32)
    k = 1 - bob / 140
    cv2.ellipse(shadow, (int(CX / 4), 140), (int(62 * k), int(16 * k)), 0, 0, 360, .5, -1, cv2.LINE_AA)
    shadow = cv2.resize(cv2.GaussianBlur(shadow, (0, 0), 6), (W, H))[..., None]
    frame *= 1 - shadow

    def draw_crumbs(front):
        for img, phase, radius, lift, turns in crumbs:
            a = phase + 2 * np.pi * t
            depth = np.sin(a)
            if (depth > 0) != front:
                continue
            r = img.shape[0] / 2
            scale = 1 + .32 * depth
            x = CX + np.cos(a) * radius
            y = CY + depth * 150 + lift + 9 * np.sin(2 * np.pi * t * 3 + phase)
            size = int(r * 4)
            m = cv2.getRotationMatrix2D((r, r), 360 * t * turns + phase * 57, scale)
            m[:, 2] += size / 2 - r
            piece = warp(img, m, (size, size))
            if depth < -.4:
                piece = cv2.GaussianBlur(piece, (0, 0), 1.6)
            x0, y0 = int(x - size / 2), int(y - size / 2)
            sx, sy = max(0, -x0), max(0, -y0)
            ex, ey = min(size, W - x0), min(size, H - y0)
            if ex > sx and ey > sy:
                over(frame[y0 + sy:y0 + ey, x0 + sx:x0 + ex], piece[sy:ey, sx:ex])

    draw_crumbs(False)
    scale = DIAM / S
    for i in range(len(sides) - 1, -1, -1):      # stacked slices, rounded towards the bottom
        depth = i / (len(sides) - 1)
        bulge = 1.012 - .075 * depth ** 3
        over(frame, warp(sides[i], matrix(angle, scale * bulge, CX, CY + bob + 2 * (i + 1), TILT)))
    top = warp(src, matrix(angle, scale, CX, CY + bob, TILT))
    top[..., :3] = np.minimum(top[..., :3] * light, top[..., 3:] * 255)
    over(frame, top)
    draw_crumbs(True)
    cv2.imwrite(str(tmp / f'{f:04d}.png'), np.clip(frame, 0, 255).astype(np.uint8))
    if f == 0:
        cv2.imwrite(str(ROOT / 'video/hero-poster.jpg'), np.clip(frame, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])

common = ['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', str(tmp / '%04d.png'),
          '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
          '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
subprocess.run(common + ['-c:v', 'libx264', '-crf', '22', '-preset', 'slow', '-movflags', '+faststart', str(ROOT / 'video/hero.mp4')], check=True)
subprocess.run(common + ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '34', '-row-mt', '1', str(ROOT / 'video/hero.webm')], check=True)
for p in tmp.iterdir():
    p.unlink()
tmp.rmdir()

# /// script
# dependencies = ["numpy", "pillow"]
# ///
"""Draw the pictures for the library tiles on the home page.

Usage: uv run scripts/build-tiles.py

Every picture is computed from scratch, so there is no outside artwork to credit. The bottom left of each
one is kept calm because the library's name goes there. Writes tiles/<collection type>.webp.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 960, 540
OUT = Path(__file__).resolve().parent.parent / "tiles"
Y, X = np.mgrid[0:H, 0:W].astype(np.float64)
U, V = X / W, Y / H  # 0 to 1 across and down


def color(*rgb):
    return np.array(rgb, float)


def blend(image, amount, rgb):
    amount = np.clip(amount, 0, 1)[..., None]
    return image * (1 - amount) + rgb * amount


def glow(image, amount, rgb):
    return image + np.clip(amount, 0, None)[..., None] * color(*rgb)


def ramp(position, *stops):
    """A gradient along `position`; stops are (place, (r, g, b))."""
    places = [place for place, _ in stops]
    return np.stack([np.interp(position, places, [rgb[c] for _, rgb in stops]) for c in range(3)], -1)


def noise(columns, rows, octaves, seed):
    """Soft cloudy noise between 0 and 1."""
    random, total, weight, sum_of_weights = np.random.default_rng(seed), np.zeros((H, W)), 1.0, 0.0
    for _ in range(octaves):
        grid = Image.fromarray((random.random((rows + 2, columns + 2)) * 255).astype(np.uint8))
        total += weight * np.asarray(grid.resize((W, H), Image.BICUBIC), float) / 255
        sum_of_weights += weight
        weight, columns, rows = weight / 2, columns * 2, rows * 2
    return total / sum_of_weights


def movies():
    """A projector beam in a dark theater."""
    image = ramp(V, (0, (10, 14, 34)), (1, (4, 5, 14)))
    dx, dy = X - W * 1.02, Y - H * 0.06
    angle, distance = np.arctan2(dy, -dx), np.hypot(dx, dy) / W
    dust = 0.72 + 0.6 * noise(14, 8, 5, 4)
    beam = np.exp(-(((angle - 0.42) / 0.24) ** 4)) * np.exp(-distance * 0.85) * dust
    rays = 0.82 + 0.18 * np.sin(angle * 90 + 3 * np.sin(angle * 31))
    image = glow(image, beam * rays * 0.95, (255, 196, 118))
    return glow(image, np.exp(-distance * 11) * 1.4, (255, 236, 200))


def tvshows():
    """A city at night: every lit window is somebody else's story."""
    image = ramp(V, (0, (18, 14, 52)), (0.55, (94, 42, 112)), (0.82, (222, 104, 96)), (1, (255, 168, 104)))
    random = np.random.default_rng(11)
    for depth, (base, shade, size) in enumerate([(0.46, (58, 34, 88), 46), (0.56, (32, 20, 58), 62), (0.7, (10, 8, 24), 84)]):
        x = -20
        while x < W:
            width, top = int(size * random.uniform(0.7, 1.4)), int(H * (base + random.uniform(-0.2, 0.13)))
            image[max(top, 0):, max(x, 0):x + width] = shade
            step = 9 + depth * 3
            for wy in range(top + step, H, step + 3):
                for wx in range(x + step // 2, x + width - step // 2, step):
                    if random.random() < 0.3 and 0 <= wx < W - 6:
                        warm = random.random() < 0.8
                        image[wy:wy + 4 + depth, wx:wx + 3 + depth] = np.array((255, 206, 128) if warm else (150, 204, 255)) * (0.5 + 0.22 * depth)
            x += width + int(random.uniform(0, 9))
    return image


def music():
    """Light raking across the grooves of a record."""
    dx, dy = X - W * 0.8, Y - H * 0.62
    radius, angle = np.hypot(dx, dy), np.arctan2(dy, dx)
    grooves = 0.5 + 0.5 * np.sin(radius * 1.55 + 1.5 * np.sin(radius * 0.05))
    shine = np.exp(-(np.sin(angle - 0.75) / 0.2) ** 2) + 0.55 * np.exp(-(np.sin(angle - 2.0) / 0.12) ** 2)
    image = np.zeros((H, W, 3)) + color(11, 10, 15)
    image = glow(image, shine * (0.25 + 0.75 * grooves) * 0.62, (236, 120, 176))
    image = glow(image, np.exp(-(np.sin(angle - 0.95) / 0.13) ** 2) * grooves * 0.5, (110, 130, 255))
    gap = np.exp(-(((radius - 262) / 5) ** 2)) + np.exp(-(((radius - 402) / 5) ** 2))
    image = blend(image, gap * 0.8, color(6, 6, 9))
    label = ramp(np.clip((dy + 120) / 240, 0, 1), (0, (255, 126, 96)), (1, (206, 40, 92)))
    image = blend(image, 118 - radius, label)
    return blend(image, 9 - radius, color(12, 10, 14))


def musicvideos():
    """Stage lights over a crowd."""
    image = ramp(V, (0, (24, 6, 46)), (1, (6, 4, 18)))
    haze = 0.65 + 0.7 * noise(10, 6, 5, 21)
    for place, lean, rgb in [(0.12, 0.42, (255, 60, 150)), (0.34, 0.12, (120, 90, 255)), (0.55, -0.1, (60, 190, 255)), (0.76, -0.3, (255, 70, 170)), (0.95, -0.52, (150, 100, 255))]:
        across = X - (W * place + lean * (Y + 40))
        image = glow(image, np.exp(-(across / (12 + Y * 0.17)) ** 2) * np.exp(-V * 1.25) * haze * 0.8, rgb)
        image = glow(image, np.exp(-np.hypot(X - W * place, Y + 4) / 26) * 1.3, (255, 240, 250))
    random, crowd = np.random.default_rng(5), np.full(W, float(H))
    for center in np.arange(0, W, 23):
        size, height = random.uniform(15, 23), random.uniform(0, 30)
        reach = np.clip(1 - ((np.arange(W) - center) / size) ** 2, 0, None)
        crowd = np.minimum(crowd, np.where(reach > 0, H - 38 - height - size * np.sqrt(reach), H - 38 - height * 0.2))
    return blend(image, Y - crowd[None], color(5, 3, 12))


def books():
    """The edges of open pages, lit from one side."""
    image = ramp(V, (0, (64, 24, 26)), (1, (24, 9, 14)))
    for i in range(34):
        t = i / 33
        edge = H * (0.2 + 0.95 * t) - 130 * np.sin(np.clip(U[0] * 1.15 - 0.1, 0, 1) * np.pi) * (1 - t) ** 0.6 + 26 * np.sin(U[0] * 5 + t * 2.4)
        page = ramp(U[0], (0, (118, 62, 44)), (0.55, (238, 190, 132)), (1, (255, 226, 180)))[None] * (0.42 + 0.58 * (i % 2) * 0.28 + 0.4 * (1 - t))
        image = blend(image, (Y - edge[None]) / 2, page * np.exp(-np.clip(Y - edge[None], 0, None) / 75)[..., None] + color(34, 14, 16))
    return image


def homevideos():
    """Afternoon sun, slightly out of focus."""
    image = ramp(V, (0, (255, 186, 108)), (0.5, (246, 128, 84)), (0.56, (196, 92, 88)), (1, (76, 40, 70)))
    image = glow(image, np.exp(-np.hypot(X - W * 0.7, Y - H * 0.34) / 170) * 0.85, (255, 226, 160))
    layer, random = Image.new("RGB", (W, H)), np.random.default_rng(8)
    draw = ImageDraw.Draw(layer)
    for _ in range(46):
        x, y, r = random.uniform(W * 0.2, W), random.uniform(H * 0.42, H), random.uniform(10, 44)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=tuple(int(c * random.uniform(0.12, 0.42)) for c in (255, 206, 140)))
    return image + np.asarray(layer.filter(ImageFilter.GaussianBlur(3)), float)


def livetv():
    """A signal spreading from a mast."""
    image = ramp(V, (0, (4, 22, 44)), (0.75, (8, 62, 84)), (1, (6, 34, 48)))
    x, y = W * 0.76, H * 0.52
    distance = np.hypot(X - x, Y - y)
    waves = np.exp(-(np.sin(distance * 0.052) / 0.2) ** 2) * np.exp(-distance / 330) * np.clip(distance / 30, 0, 1)
    image = glow(image, waves * 0.85, (92, 238, 232))
    image = glow(image, np.exp(-distance / 34) * 1.2, (220, 255, 250))
    ground = H * 0.87 - 24 * noise(5, 1, 4, 3)[0]
    image = blend(image, Y - ground[None], color(3, 14, 22))
    mast = np.clip((2.4 + (Y - y) * 0.05) - np.abs(X - x), 0, 1) * (Y > y)
    return blend(image, mast, color(3, 14, 22))


def boxsets():
    """A fanned stack of cases."""
    image = Image.fromarray(ramp(V, (0, (34, 16, 70)), (1, (14, 8, 34))).astype(np.uint8)).convert("RGBA")
    for i, (top, bottom) in enumerate([((64, 40, 140), (40, 24, 96)), ((104, 58, 190), (62, 34, 132)), ((170, 84, 220), (98, 46, 160)), ((255, 138, 196), (170, 66, 186))]):
        case = Image.fromarray(np.repeat(np.linspace(top, bottom, 420)[:, None], 280, 1).astype(np.uint8)).convert("RGBA")
        mask = Image.new("L", case.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle((0, 0, 279, 419), 26, fill=255)
        case.putalpha(mask)
        case = case.rotate(18 - i * 11, Image.BICUBIC, expand=True)
        place = (int(W * (0.36 + 0.115 * i)), int(H * 0.52 - case.height / 2 + 6 * i))
        shadow = Image.new("RGBA", image.size)
        shadow.paste((0, 0, 0, 150), (place[0] - 6, place[1] + 14), case.getchannel("A"))
        image = Image.alpha_composite(image, shadow.filter(ImageFilter.GaussianBlur(16)))
        image.alpha_composite(case, place)
    return np.asarray(image.convert("RGB"), float)


def playlists():
    """An equalizer."""
    image = ramp(V, (0, (6, 30, 38)), (1, (3, 12, 20)))
    count, random = 26, np.random.default_rng(14)
    for i in range(count):
        t = i / (count - 1)
        height = H * (0.14 + 0.62 * abs(np.sin(t * 6.1 + 0.6)) * random.uniform(0.7, 1.08) * (0.35 + 0.65 * t))
        left, width = W * (0.02 + 0.97 * t) - 13, 21
        inside = np.clip(np.minimum(X - left, left + width - X), 0, 1) * np.clip(Y - (H * 0.9 - height), 0, 1) * (Y < H * 0.9)
        image = blend(image, inside * (0.35 + 0.65 * t), ramp(V, (0.1, (150, 255, 190)), (0.9, (0, 150, 190))))
    return image


def other():
    """Slow waves, for mixed libraries and anything else."""
    image = ramp(V, (0, (28, 40, 66)), (1, (12, 16, 30)))
    for i in range(7):
        t = i / 6
        line = H * (0.28 + 0.62 * t) + 46 * np.sin(U[0] * (3.2 + i * 0.35) + i * 1.3) + 18 * np.sin(U[0] * 9 + i * 2.1)
        shade = color(74, 104, 160) * (1 - t) + color(14, 20, 38) * t
        depth = np.clip((Y - line[None]) / 150, 0, 1)[..., None]
        image = blend(image, Y - line[None], shade * (1.25 - 0.6 * depth))
    return image


OUT.mkdir(exist_ok=True)
for draw in (movies, tvshows, music, musicvideos, books, homevideos, livetv, boxsets, playlists, other):
    grain = np.random.default_rng(1).normal(0, 1.6, (H, W, 1))
    path = OUT / f"{draw.__name__}.webp"
    Image.fromarray(np.clip(draw() + grain, 0, 255).astype(np.uint8)).resize((800, 450), Image.LANCZOS).save(path, quality=80, method=6)
    print(f"{path.name:18s}{path.stat().st_size / 1024:6.1f} KB")

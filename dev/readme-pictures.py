# /// script
# dependencies = ["pillow"]
# ///
"""Make the README's pictures from screenshots of the test server.

Take the screenshots first (see dev/shots.mjs), then run: uv run dev/readme-pictures.py
With names after it, such as live-tv, it makes only those and leaves the others alone.

  node dev/shots.mjs desktop --only home,show,lyrics,login,guide
  node dev/shots.mjs desktop --only home --theme <each color theme>
  (the home pages leave out Next Up, to make room for posters:
   --css '.homeSectionsContainer .verticalSection:has(a[href*="nextup"]){display:none}')
  node dev/shots.mjs desktop --only season-list --css ':root{--sf-spoiler-guard:blur(14px)}' --tag guard
  node dev/shots.mjs phone --only home,show,movies,album,lyrics
  node dev/shots.mjs tv --only artwork

Lettering on the posters, the library tiles and the interface is all the theme's own font.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SHOTS, DOCS = ROOT / ".dev/shots", ROOT / "docs"


def shot(name, width, radius=0):
    """A screenshot at this width, with rounded corners and a hairline edge so it holds up on white and on black."""
    image = Image.open(SHOTS / f"{name}.png").convert("RGB")
    image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
    corners = Image.new("L", (image.width * 2, image.height * 2), 0)
    ImageDraw.Draw(corners).rounded_rectangle((0, 0, corners.width - 1, corners.height - 1), radius * 2, fill=255)
    image.putalpha(corners.resize(image.size, Image.LANCZOS))
    edge = Image.new("RGBA", image.size)
    ImageDraw.Draw(edge).rounded_rectangle((0, 0, image.width - 1, image.height - 1), radius, outline=(140, 140, 150, 90), width=2)
    return Image.alpha_composite(image, edge)


def grid(images, columns, gap):
    width, height = images[0].size
    rows = -(-len(images) // columns)
    sheet = Image.new("RGBA", (columns * width + (columns - 1) * gap, rows * height + (rows - 1) * gap))
    for i, image in enumerate(images):
        sheet.alpha_composite(image, (i % columns * (width + gap), i // columns * (height + gap)))
    return sheet


def save(image, name):
    path = DOCS / f"{name}.webp"
    image.save(path, quality=84, method=6)
    print(f"{path.name:16s}{image.width} x {image.height}  {path.stat().st_size / 1024:.0f} KB")


PICTURES = {
    "home": lambda: shot("desktop-home", 1440, 22),
    "show": lambda: shot("desktop-show", 1440, 22),
    "colors": lambda: grid([shot(f"desktop-home@{theme}", 640, 14) for theme in ("dark", "wmc", "blueradiance", "purplehaze", "light", "appletv")], 3, 20),
    "lyrics": lambda: shot("desktop-lyrics", 960, 18),
    "spoilers": lambda: shot("desktop-season-list@guard", 960, 18),
    "login": lambda: shot("desktop-login", 960, 18),
    "tv": lambda: shot("tv-artwork", 960, 18),
    "live-tv": lambda: shot("desktop-guide", 1440, 22),
    "phone": lambda: grid([shot(f"phone-{page}", 390, 40) for page in ("home", "show", "movies", "album", "lyrics")], 5, 24),
    "builder": lambda: shot("builder", 1440, 22),
}
for name in sys.argv[1:] or PICTURES:
    save(PICTURES[name](), name)

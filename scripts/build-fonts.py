# /// script
# dependencies = ["fonttools", "brotli"]
# ///
"""Build the web fonts and the icon stylesheet from a local copy of SF Pro.

Usage: uv run scripts/build-fonts.py <SF-Pro.ttf>

Writes:
  fonts/International*.woff2        text, split by script so browsers fetch only what a page needs
  fonts/International-Symbols.woff2 icons, placed at the character codes Jellyfin already uses
  src/icons.css                     the same icons as masks, for the parts of Jellyfin that use SVG

Apple's copyright and license records are kept inside every font file.
"""
import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.fontBuilder import FontBuilder
from fontTools.misc.transform import Transform
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import flagOverlapSimple
from fontTools.varLib import instancer

SOURCE = sys.argv[1]
ROOT = Path(__file__).resolve().parent.parent
ICONS = json.loads((ROOT / "scripts/icons.json").read_text())
CIRCLE = 0x10004C  # plus.circle, the reference for icon size
KEEP_NAMES = [0, 1, 2, 3, 4, 5, 6, 7, 13, 14]  # 0, 7, 13 and 14 are copyright, trademark and license

TEXT = {
    "International": "20-7E,A0-FF,131,152-153,2BB-2BC,2C6,2DA,2DC,2000-206F,20AC,2122,2190-2193,2212,2215,2219,221E,2248,2260,2264-2265,25CF",
    "International-latin-ext": "100-130,132-151,154-24F,259,1E00-1EFF,20A0-20AB,20AD-20BF",
    "International-cyrillic-greek": "370-3FF,400-52F",
}


def codepoints(ranges):
    out = set()
    for part in ranges.split(","):
        first, _, last = part.partition("-")
        out |= set(range(int(first, 16), int(last or first, 16) + 1))
    return out


def load(points, features):
    options = subset.Options(layout_features=features, name_IDs=KEEP_NAMES, notdef_outline=True)
    options.drop_tables += ["MERG", "meta", "trak", "bsln"]
    font = subset.load_font(SOURCE, options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=points)
    subsetter.subset(font)
    return font


def save(font, name):
    path = ROOT / "fonts" / f"{name}.woff2"
    font.flavor = "woff2"
    font.save(path)
    print(f"{path.name:38s}{path.stat().st_size / 1024:6.1f} KB")


def build_text():
    for name, ranges in TEXT.items():
        font = load(codepoints(ranges), ["kern", "liga", "calt", "ccmp", "locl", "mark", "tnum", "pnum", "case"])
        save(instancer.instantiateVariableFont(font, {"wght": (400, 800)}), name)


def build_icons():
    wanted = {int(v[1], 16) for v in ICONS["font"].values()} | {int(v, 16) for v in [*ICONS["svg"].values(), *ICONS["extra"].values()]}
    source = instancer.instantiateVariableFont(load(wanted, []), {"wght": 500, "opsz": 28})
    glyphs, names = source.getGlyphSet(), source.getBestCmap()
    cap_middle = source["OS/2"].sCapHeight / 2

    # One scale for every icon keeps Apple's optical balance: a circle ends up 84% of the box.
    bounds = BoundsPen(glyphs)
    glyphs[names[CIRCLE]].draw(bounds)
    scale = 840 / (bounds.bounds[2] - bounds.bounds[0])

    def fit(point):
        """Center a symbol in a 1000 x 1000 box, shrinking only the unusually wide ones."""
        pen = BoundsPen(glyphs)
        glyphs[names[point]].draw(pen)
        left, _, right, _ = pen.bounds
        size = min(scale, 980 / (right - left))
        return Transform().translate(500 - size * (left + right) / 2, 500 - size * cap_middle).scale(size)

    # The icon font: Apple's shapes at Material's codes, plus a few extras at Apple's own codes
    placed = {int(stock, 16): int(symbol, 16) for stock, symbol in ICONS["font"].values()}
    placed |= {int(symbol, 16): int(symbol, 16) for symbol in ICONS["extra"].values()}
    outlines, order = {".notdef": TTGlyphPen(None).glyph()}, [".notdef"]
    cmap = {}
    for code, point in sorted(placed.items()):
        name = f"icon{point:X}"
        cmap[code] = name
        if name not in outlines:
            shape, pen = DecomposingRecordingPen(glyphs), TTGlyphPen(None)
            glyphs[names[point]].draw(shape)
            shape.replay(TransformPen(pen, fit(point)))
            outlines[name] = pen.glyph()
            outlines[name].flags[0] |= flagOverlapSimple
            order.append(name)
    builder = FontBuilder(1000, isTTF=True)
    builder.setupGlyphOrder(order)
    builder.setupCharacterMap(cmap)
    builder.setupGlyf(outlines)
    builder.setupHorizontalMetrics({name: (1000, builder.font["glyf"][name].xMin if name != ".notdef" else 0) for name in order})
    builder.setupHorizontalHeader(ascent=1000, descent=0)
    builder.setupOS2(sTypoAscender=1000, sTypoDescender=0, usWinAscent=1000, usWinDescent=0)
    builder.setupPost()
    builder.font["name"] = source["name"]
    save(builder.font, "International-Symbols")

    # The stylesheet: same shapes as masks, matched by the test ids Jellyfin's SVG icons carry
    def mask(point):
        pen = SVGPathPen(glyphs, ntos=lambda n: f"{n:.0f}")
        glyphs[names[point]].draw(TransformPen(pen, Transform(1, 0, 0, -1, 0, 1000).transform(fit(point))))
        return f"url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1000 1000'%3E%3Cpath d='{pen.getCommands()}'/%3E%3C/svg%3E\")"

    by_shape = {}
    for name, symbol in ICONS["svg"].items():
        by_shape.setdefault(int(symbol, 16), []).append(f'svg[data-testid="{name}Icon"]')
    everything = ",\n".join(selector for group in by_shape.values() for selector in group)
    css = ["/* Generated by scripts/build-fonts.py from scripts/icons.json. Do not edit by hand. */",
           f"{everything} {{\n    fill: none;\n    background: currentColor;\n    -webkit-mask: var(--icon) center / contain no-repeat;\n    mask: var(--icon) center / contain no-repeat;\n}}"]
    css += [f"{', '.join(group)} {{ --icon: {mask(point)}; }}" for point, group in by_shape.items()]
    (ROOT / "src/icons.css").write_text("\n".join(css) + "\n")
    print(f"src/icons.css with {len(ICONS['svg'])} icons")


build_text()
build_icons()

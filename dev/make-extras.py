# /// script
# dependencies = ["pillow"]
# ///
"""Add Live TV, books, home videos and a mixed library to the test media.

Usage: uv run dev/make-extras.py <font.ttf> <media-dir>

Pictures and books are made once. The TV guide is written again on every run, because it has to be about today.
"""
import io
import sys
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image, ImageDraw, ImageFont, ImageOps

FONT, OUT = sys.argv[1], Path(sys.argv[2])
ART = Path(__file__).parent / "art"
WEB = "http://127.0.0.1:8096/web/livetv"  # start.sh mounts the livetv folder there, so the server can fetch from itself


def font(size, weight=800):
    face = ImageFont.truetype(FONT, size)
    face.set_variation_by_axes([28, weight])
    return face


def art(name, size, center=(0.6, 0.5)):
    return ImageOps.fit(Image.open(ART / f"{name}.jpg").convert("RGB"), size, Image.LANCZOS, centering=center)


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


# ---- Live TV ----

# number, name, logo color (None: no logo at all), programs as (title, minutes, category, picture, marks)
CHANNELS = [
    (1, "North One", "#ffffff", [("Morning on One", 60, "Series", "tidewater", ""), ("Northline", 60, "Drama", "northline", "new"), ("The Long Way Home", 90, "Series", "quiet", ""), ("Harbor Quiz", 30, "Game Show", "lanterns", "")]),
    (4, "Harbor News 24", "#e5483d", [("News at the Hour", 30, "News", "meridian", "live"), ("The Briefing", 60, "News", "meridian", "live"), ("World Tonight", 30, "News", "tidewater", "live")]),
    (7, "Pitch Sports", "#3ddc84", [("Rovers v. Athletic", 120, "Sports", "saltglass", "live"), ("Extra Time", 30, "Sports", "saltglass", ""), ("Classic Finals: The One With the Dog on the Pitch", 90, "Sports", "meridian", "previously-shown")]),
    (12, "Lantern Movies", "#ffb340", [("Paper Lanterns", 105, "Movie", "lanterns", ""), ("Red Meridian", 120, "Movie", "meridian", "premiere"), ("Saltglass", 110, "Movie", "saltglass", ""), ("Vega Nine", 145, "Movie", "vega", "premiere")]),
    (15, "Tiny Planet", "#5ac8fa", [("Moon Jelly and Friends", 30, "Kids", "medusa", "new"), ("Little Tugboat", 15, "Kids", "tidewater", ""), ("Count to Ten", 15, "Kids", "lanterns", "previously-shown")]),
    (21, "Vega Science", "#af52de", [("Deep Field", 60, "Science", "medusa", ""), ("How Big Is It", 30, "Science", "vega", "new"), ("Signals", 45, "Science", "northline", "")]),
    (28, "Old Reel", "#111111", [("The Lighthouse, 1931", 95, "Movie", "tidewater", ""), ("Two-Reel Comedies", 55, "Comedy", "quiet", "previously-shown")]),
    (33, "Kitchen Table", "#ff6482", [("Night Market", 60, "Cooking", "lanterns", ""), ("Soup", 30, "Cooking", "saltglass", "")]),
    (40, "Low Tide Music", "#64d2ff", [("Night Ferry, Live at the Pier", 75, "Music", "tidewater", "new"), ("Videos", 60, "Music", "medusa", "")]),
    (52, "Arctic Nature", "#a8e05f", [("The Ice Road", 60, "Documentary", "northline", ""), ("Thaw", 50, "Documentary", "quiet", "new")]),
    (60, "Channel 60", None, [("Teleshopping", 240, "Shopping", None, "")]),
]

tv = OUT / "livetv"
(tv / "logos").mkdir(parents=True, exist_ok=True)
m3u, guide = ["#EXTM3U"], ['<?xml version="1.0" encoding="utf-8"?>', "<tv>"]
today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
for name in ("tidewater", "northline", "quiet", "lanterns", "meridian", "saltglass", "vega", "medusa"):
    if not (tv / f"{name}.jpg").exists():
        art(name, (960, 540)).save(tv / f"{name}.jpg", quality=88)
for number, name, color, programs in CHANNELS:
    slug = name.lower().replace(" ", "-")
    if color and not (tv / "logos" / f"{slug}.png").exists():
        canvas = Image.new("RGBA", (480, 270))
        draw = ImageDraw.Draw(canvas)
        draw.rounded_rectangle((20, 75, 140, 195), 34, fill=color)
        draw.text((80, 134), str(number), font=font(58), fill="black" if color != "#111111" else "white", anchor="mm")
        lines, face = name.split(" ", 1), font(60)
        for i, line in enumerate(lines):
            draw.text((164, 135 + (i - (len(lines) - 1) / 2) * 58), line, font=face, fill=color, anchor="lm")
        canvas.save(tv / "logos" / f"{slug}.png")
    logo = f' tvg-logo="{WEB}/logos/{slug}.png"' if color else ""
    m3u += [f'#EXTINF:-1 tvg-id="{slug}" tvg-chno="{number}" tvg-name="{name}"{logo},{name}', f"http://127.0.0.1:8099/stream.ts?channel={number}"]  # see start.sh
    guide.append(f'<channel id="{slug}"><display-name>{escape(name)}</display-name></channel>')
    # Every day starts over at midnight, so writing the guide again does not move anything that is set to record
    at, i = today - timedelta(days=1), 0
    while at < today + timedelta(days=2):
        title, minutes, category, picture, marks = programs[i % len(programs)]
        midnight = (at + timedelta(days=1)).replace(hour=0, minute=0)
        end = min(at + timedelta(minutes=minutes), midnight)
        episode = f'<sub-title>Part {i + 1}</sub-title><episode-num system="xmltv_ns">0.{i}.</episode-num>' if category in ("Series", "Drama", "Kids", "Science", "Documentary") else ""
        icon = f'<icon src="{WEB}/{picture}.jpg"/>' if picture else ""
        mark = f"<{marks}/>" if marks else ""
        guide.append(f'<programme start="{at:%Y%m%d%H%M%S} +0000" stop="{end:%Y%m%d%H%M%S} +0000" channel="{slug}"><title>{escape(title)}</title>{episode}'
                     f"<desc>{escape(title)} on {escape(name)}. A made-up program for testing, with a description long enough to wrap onto a second line.</desc>"
                     f"<category>{category}</category>{icon}{mark}</programme>")
        at, i = end, i + 1
        if at.date() != (at - timedelta(minutes=1)).date():
            i = 0
(tv / "channels.m3u").write_text("\n".join(m3u) + "\n")
(tv / "guide.xml").write_text("\n".join([*guide, "</tv>"]))

# ---- Books ----

BOOKS = [("The Lantern Keeper", "Lena Marsh", "lanterns", "Novel"), ("Forty Miles of Weather", "Owen Tate", "saltglass", "Western"),
         ("A Field Guide to Quiet", "June Halvorsen", "quiet", "Essays"), ("The Relay Station", "Theo Okafor", "vega", "Science Fiction"),
         ("Letters from the Ferry", "Mara Ellison", "tidewater", "Novel"), ("Small Lights", "Priya Nadar", "medusa", "Poetry")]
CHAPTERS = ["The Logbook", "High Water", "What the Pilot Said", "Fog", "Eleven Bells", "The Other Boat", "Home Port"]
TEXT = ("The harbor was quiet when she found the first note. It was folded twice and tucked behind the tide table, where nobody looked "
        "unless the water had surprised them. She read it standing up. Then she turned the page over and wrote her answer on the back.")


def cover(title, author, picture):
    canvas = art(picture, (800, 1200), (0.62, 0.5))
    shade = Image.linear_gradient("L").resize((800, 1200)).point(lambda x: int(max(0, x - 90) * 1.35))
    canvas = Image.composite(Image.new("RGB", canvas.size, (8, 8, 14)), canvas, shade)
    draw, y = ImageDraw.Draw(canvas), 90
    for line in title.split(" ") if len(title) < 14 else [" ".join(title.split(" ")[i:i + 2]) for i in range(0, len(title.split(" ")), 2)]:
        draw.text((400, y), line, font=font(104), fill="white", anchor="ma")
        y += 108
    draw.text((400, 1090), author, font=font(46, 600), fill="white", anchor="ma")
    data = io.BytesIO()
    canvas.save(data, "JPEG", quality=88)
    return data.getvalue()


def epub(path, title, author, genre, picture):
    path.parent.mkdir(parents=True, exist_ok=True)
    page = '<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>{0}</title></head><body>{1}</body></html>'
    chapters = "".join(f'<item id="c{i}" href="c{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(len(CHAPTERS)))
    order = "".join(f'<itemref idref="c{i}"/>' for i in range(len(CHAPTERS)))
    links = "".join(f'<li><a href="c{i}.xhtml">{name}</a></li>' for i, name in enumerate(CHAPTERS))
    with zipfile.ZipFile(path, "w") as book:
        book.writestr("mimetype", "application/epub+zip", zipfile.ZIP_STORED)
        book.writestr("META-INF/container.xml", '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        book.writestr("OEBPS/content.opf", f'''<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
<dc:identifier id="id">{path.stem}</dc:identifier><dc:title>{title}</dc:title><dc:creator opf:role="aut">{author}</dc:creator><dc:language>en</dc:language><dc:date>2024-05-01</dc:date><dc:publisher>Lantern House</dc:publisher><dc:subject>{genre}</dc:subject>
<dc:description>{escape(TEXT)}</dc:description><meta property="dcterms:modified">2024-05-01T00:00:00Z</meta></metadata>
<manifest><item id="cover" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>{chapters}</manifest><spine>{order}</spine></package>''')
        book.writestr("OEBPS/cover.jpg", cover(title, author, picture))
        book.writestr("OEBPS/nav.xhtml", page.format(title, f'<nav epub:type="toc"><ol>{links}</ol></nav>'))
        for i, name in enumerate(CHAPTERS):
            book.writestr(f"OEBPS/c{i}.xhtml", page.format(name, f"<h1>{i + 1}. {name}</h1>" + f"<p>{TEXT}</p>" * 9))


if not (OUT / "books").exists():
    for title, author, picture, genre in BOOKS:
        epub(OUT / "books" / author / title / f"{title}.epub", title, author, genre, picture)
    pages = []
    for i, picture in enumerate(("medusa", "tidewater", "lanterns", "vega")):
        page = Image.new("RGB", (1000, 1500), "white")
        for y in range(3):
            page.paste(art(picture, (920, 450), (0.3 * y, 0.5)), (40, 40 + y * 480))
        ImageDraw.Draw(page).text((70, 60), f"MOON JELLY {i + 1}", font=font(48), fill="white")
        pages.append(page)
    comic = OUT / "books" / "Moon Jelly" / "Moon Jelly 001.cbz"
    comic.parent.mkdir(parents=True)
    with zipfile.ZipFile(comic, "w") as book:
        for i, page in enumerate(pages):
            data = io.BytesIO()
            page.save(data, "JPEG", quality=85)
            book.writestr(f"{i:03}.jpg", data.getvalue())
    pages[0].save(comic.with_name("cover.jpg"), quality=85)
    manual = OUT / "books" / "Tide Tables" / "Tide Tables.pdf"
    manual.parent.mkdir(parents=True)
    pages[1].save(manual, save_all=True, append_images=pages[2:])

# ---- "Other": home videos and photos. "Custom": movies and shows in one library ----

trip = OUT / "other" / "Lake Trip"
trip.mkdir(parents=True, exist_ok=True)
for i, picture in enumerate(("tidewater", "quiet", "northline", "saltglass", "lanterns", "medusa")):
    if not (trip / f"IMG_{i + 1:04}.jpg").exists():
        art(picture, (1600, 1200) if i % 3 else (1200, 1600)).save(trip / f"IMG_{i + 1:04}.jpg", quality=88)


def poster(title, picture, path):
    canvas = art(picture, (600, 900), (0.4, 0.5))
    ImageDraw.Draw(canvas).multiline_text((300, 700), title.upper().replace(" ", "\n"), font=font(92), fill="white", anchor="ma", align="center", spacing=0)
    canvas.save(path, quality=88)


for title, picture, episodes in (("Harbor Nights (2021)", "tidewater", 0), ("Copper Line (2023)", "saltglass", 0), ("Signal Fires (2024)", "northline", 3)):
    folder, plain = OUT / "custom" / title, title[:-7]
    if folder.exists():
        continue
    files = [folder / "Season 01" / f"{plain} S01E{n:02}.webm" for n in range(1, episodes + 1)] or [folder / f"{title}.webm"]
    for file in files:
        file.parent.mkdir(parents=True, exist_ok=True)
        file.with_suffix(".clip").touch()  # make-av.sh puts a video next to each of these
    poster(plain, picture, folder / "poster.jpg")
    art(picture, (1920, 1080)).save(folder / "backdrop.jpg", quality=88)
    kind = "tvshow" if episodes else "movie"
    write(folder / f"{kind}.nfo", f"<{kind}><title>{plain}</title><year>{title[-5:-1]}</year><plot>{escape(TEXT)}</plot><lockdata>true</lockdata></{kind}>")
print("Live TV, books, Other and Custom written to", OUT)

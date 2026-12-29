# /// script
# dependencies = ["pillow"]
# ///
"""Build a small fictional media library for the test server.

Usage: uv run dev/make-media.py <font.ttf> <output-dir>

Writes posters, backdrops, logos, NFO metadata and subtitles. The video and audio files are
added afterwards by dev/start.sh, which has ffmpeg available inside the Jellyfin image.
"""
import colorsys
import sys
from pathlib import Path
from xml.sax.saxutils import escape

from PIL import Image, ImageDraw, ImageFont, ImageOps

FONT, OUT = sys.argv[1], Path(sys.argv[2])
ART = Path(__file__).parent / "art"

# title, year, art, hue shift, mirrored, minutes, rating, critics, certificate, genres, has logo, plot
MOVIES = [
    ("Tidewater", 2026, "tidewater", 0, False, 118, 7.9, 91, "PG-13", ["Drama", "Romance"], True,
     "Two ferry pilots who have never met keep leaving each other notes in the same logbook."),
    ("Vega Nine", 2025, "vega", 0, False, 141, 8.3, 88, "PG-13", ["Science Fiction", "Adventure"], True,
     "The last crew to service a dying relay station finds it has been answering calls without them."),
    ("Saltglass", 2024, "saltglass", 0, False, 104, 7.1, 76, "R", ["Western", "Thriller"], True,
     "A glassblower crosses the flats with a stolen map and forty miles of bad weather behind her."),
    ("Moon Jelly", 2026, "medusa", 0, False, 87, 8.0, 97, "G", ["Documentary", "Family"], True,
     "A year in the life of one very small animal, filmed almost entirely in the dark."),
    ("The Long Quiet", 2023, "quiet", 0, False, 129, 7.6, 84, "PG", ["Drama", "Mystery"], False,
     "When a mountain town loses its power for the winter, one family decides not to leave."),
    ("Red Meridian", 2025, "meridian", 0, False, 112, 6.8, 63, "R", ["Action", "Thriller"], True,
     "A border surveyor discovers the line he drew has moved, and that people are dying over it."),
    ("Paper Lanterns", 2022, "lanterns", 0, False, 98, 7.4, 90, "PG", ["Romance", "Comedy"], False,
     "Every lantern in the festival carries a wish. This year, someone is answering them."),
    ("Low Orbit", 2021, "vega", 0.42, True, 95, 6.5, 58, "PG-13", ["Science Fiction"], False,
     "A salvage pilot has ninety-five minutes of air and one very talkative satellite."),
    ("Cold Harvest", 2020, "quiet", 0.45, True, 121, 7.2, 81, "R", ["Horror", "Mystery"], True,
     "The frost came early. So did the visitors."),
    ("Night Market", 2024, "lanterns", 0.55, True, 107, 7.7, 89, "PG-13", ["Crime", "Comedy"], True,
     "A noodle cook, a pickpocket and a retired magician share one stall and one terrible plan."),
    ("Copper Sky", 2019, "saltglass", 0.5, True, 133, 7.0, 72, "PG-13", ["Adventure", "Drama"], False,
     "Three generations of the same family try to fly the same broken airplane."),
    ("Glass Harbor", 2023, "tidewater", 0.55, True, 116, 7.8, 93, "PG", ["Drama"], True,
     "A lighthouse keeper's daughter returns to sell the light, and finds it still has work to do."),
    ("Ember Line", 2022, "meridian", 0.09, True, 109, 6.9, 66, "PG-13", ["Action"], False,
     "Twelve firefighters, one ridge, and a wind that keeps changing its mind."),
    ("Deep Field", 2020, "medusa", 0.62, True, 92, 8.1, 95, "PG", ["Documentary"], True,
     "What happens when you point the most expensive camera ever built at nothing."),
]
TAGLINES = {"Tidewater": "Two pilots. One logbook.", "Vega Nine": "Someone kept the lights on.", "Red Meridian": "The line has moved.",
            "Moon Jelly": "Small life. Big dark.", "Cold Harvest": "Bring them in before nightfall."}
CAST = [("Mara Ellison", "Ines"), ("Theo Okafor", "Captain Bright"), ("June Halvorsen", "Dr. Vale"),
        ("Rafael Quist", "Sam"), ("Priya Nadar", "The Operator"), ("Owen Tate", "Marshal Reed"),
        ("Lena Marsh", "Aunt Cora"), ("Kit Yamada", "Finch")]
CREW = [("Sofia Brandt", "Director"), ("Emil Navarro", "Writer")]
EPISODES = {
    1: ["First Signal", "Static", "The Ice Road", "Answering Back"],
    2: ["Thaw", "Dead Air", "Two Voices", "Blue Hour"],
}
STILLS = ["quiet", "northline", "vega", "tidewater", "medusa", "lanterns", "meridian", "northline"]
LYRICS = ["The harbor lights are going out", "One by one along the bay", "I can hear the engines turning", "Carry all the night away",
          "Hold the line and hold it steady", "We are closer than we were", "Every wave a little softer", "Every light a little blur",
          "Bring me in on quiet water", "Bring me in before the dawn", "Leave the lantern in the window", "I will know which way is home"]
TRACKS = ["Harbor Lights", "Low Tide", "Ferry Song", "Undertow", "Night Crossing", "Home Port"]


def load(art, hue=0.0, mirror=False):
    image = Image.open(ART / f"{art}.jpg").convert("RGB")
    if mirror:
        image = ImageOps.mirror(image)
    if hue:
        h, s, v = image.convert("HSV").split()
        image = Image.merge("HSV", (h.point(lambda x: int(x + hue * 255) % 256), s, v)).convert("RGB")
    return image


def font(size, weight=800):
    face = ImageFont.truetype(FONT, size)
    face.set_variation_by_axes([28, weight])
    return face


def fit(text, width, start, weight=800):
    size = start
    while font(size, weight).getlength(text) > width:
        size -= 2
    return font(size, weight)


def poster(image, title, path):
    canvas = ImageOps.fit(image, (600, 900), Image.LANCZOS, centering=(0.62, 0.5))
    shade = Image.linear_gradient("L").resize((600, 900)).point(lambda x: int(max(0, x - 120) * 1.3))
    canvas = Image.composite(Image.new("RGB", canvas.size, (6, 6, 12)), canvas, shade)
    draw = ImageDraw.Draw(canvas)
    lines = title.upper().split(" ")
    face = fit(max(lines, key=len), 500, 118)
    y = 850 - len(lines) * int(face.size * 0.98)
    for line in lines:
        draw.text((300, y), line, font=face, fill="white", anchor="ma")
        y += int(face.size * 0.98)
    canvas.save(path, quality=90)


def logo(title, path):
    face = fit(title.upper(), 1100, 190)
    left, top, right, bottom = face.getbbox(title.upper())
    canvas = Image.new("RGBA", (right - left + 8, bottom - top + 8))
    ImageDraw.Draw(canvas).text((4 - left, 4 - top), title.upper(), font=face, fill="white")
    canvas.save(path)


def landscape(image, title, path):
    canvas = image.resize((960, 540), Image.LANCZOS)
    ImageDraw.Draw(canvas).text((48, 44), title.upper(), font=fit(title.upper(), 520, 64), fill="white")
    canvas.save(path, quality=90)


def people():
    rows = [(n, r, "Actor") for n, r in CAST] + [(n, "", t) for n, t in CREW]
    return "".join(f"<actor><name>{n}</name><role>{r}</role><type>{t}</type></actor>" for n, r, t in rows)


def nfo(path, tag, **fields):
    body = "".join(
        "".join(f"<{k}>{escape(str(v))}</{k}>" for v in (value if isinstance(value, list) else [value]))
        for k, value in fields.items())
    path.write_text(f'<?xml version="1.0" encoding="utf-8"?>\n<{tag}>{body}{people()}<lockdata>true</lockdata></{tag}>')


def subtitles(path):
    lines = ["Is anyone out there?", "We hear you.\nPlease keep talking.", "That isn't possible."]
    path.write_text("\n".join(
        f"{i + 1}\n00:{m:02}:{s:02},000 --> 00:{m:02}:{s + 5:02},000\n{line}\n"
        for i, (m, s, line) in enumerate((m, s, lines[(m * 10 + s // 6) % 3]) for m in range(50) for s in range(0, 54, 6))))


for title, year, art, hue, mirror, minutes, rating, critics, cert, genres, has_logo, plot in MOVIES:
    folder = OUT / "movies" / f"{title} ({year})"
    folder.mkdir(parents=True, exist_ok=True)
    image = load(art, hue, mirror)
    poster(image, title, folder / "poster.jpg")
    image.resize((1920, 1080), Image.LANCZOS).save(folder / "backdrop.jpg", quality=90)
    landscape(image, title, folder / "landscape.jpg")
    if has_logo:
        logo(title, folder / "logo.png")
    nfo(folder / "movie.nfo", "movie", title=title, year=year, plot=plot, tagline=TAGLINES.get(title, ""),
        rating=rating, criticrating=critics, mpaa=cert, genre=genres, studio=["Lantern House"], premiered=f"{year}-10-0{len(title) % 9 + 1}")
    (folder / "minutes.txt").write_text(str(minutes))
    subtitles(folder / f"{title} ({year}).en.srt")

show = OUT / "shows" / "Northline (2026)"
show.mkdir(parents=True, exist_ok=True)
main = load("northline")
poster(main, "Northline", show / "poster.jpg")
main.resize((1920, 1080), Image.LANCZOS).save(show / "backdrop.jpg", quality=90)
landscape(main, "Northline", show / "landscape.jpg")
logo("Northline", show / "logo.png")
nfo(show / "tvshow.nfo", "tvshow", title="Northline", year=2026, rating=8.4, mpaa="TV-14", genre=["Mystery", "Drama"],
    studio=["Lantern House"], status="Continuing", premiered="2026-01-09",
    plot="A radio operator at the edge of the Arctic hears a signal that shouldn't exist, and it's answering back.")
still = iter(STILLS)
for season, names in EPISODES.items():
    folder = show / f"Season {season:02}"
    folder.mkdir(exist_ok=True)
    poster(load("northline", 0.12 * (season - 1)), f"Season {season}", folder / "poster.jpg")
    for number, name in enumerate(names, 1):
        stem = f"Northline S{season:02}E{number:02}"
        load(next(still), 0.05 * number).resize((960, 540), Image.LANCZOS).save(folder / f"{stem}-thumb.jpg", quality=88)
        nfo(folder / f"{stem}.nfo", "episodedetails", title=name, season=season, episode=number, rating=7.5 + number / 5,
            aired=f"2026-0{season * 2}-{number * 7:02}", plot=f"{name}. The signal changes, and so does the person listening to it.")
        subtitles(folder / f"{stem}.en.srt")

album = OUT / "music" / "Night Ferry" / "Low Tide"
album.mkdir(parents=True, exist_ok=True)
ImageOps.fit(load("tidewater", 0.6), (800, 800), Image.LANCZOS, centering=(0.62, 0.5)).save(album / "cover.jpg", quality=90)
ImageOps.fit(load("quiet"), (800, 800), Image.LANCZOS).save(album.parent / "folder.jpg", quality=90)
load("quiet").resize((1920, 1080), Image.LANCZOS).save(album.parent / "backdrop.jpg", quality=90)
(album / "tracks.txt").write_text("\n".join(TRACKS) + "\n")
(album / f"01 - {TRACKS[0]}.lrc").write_text("\n".join(f"[00:{i * 2:02}.00]{line}" for i, line in enumerate(LYRICS)) + "\n")

faces = OUT / "people"
faces.mkdir(exist_ok=True)
for i, (name, _) in enumerate(CAST + CREW):
    r, g, b = (int(255 * c) for c in colorsys.hsv_to_rgb(i / 10, 0.45, 0.72))
    canvas = Image.composite(Image.new("RGB", (600, 900), (r // 3, g // 3, b // 3)), Image.new("RGB", (600, 900), (r, g, b)),
                             Image.linear_gradient("L").resize((600, 900)))
    draw = ImageDraw.Draw(canvas)
    draw.ellipse((190, 190, 410, 440), fill=(r // 2 + 110, g // 2 + 100, b // 2 + 90))
    draw.ellipse((90, 480, 510, 1100), fill=(r // 2 + 40, g // 2 + 40, b // 2 + 50))
    canvas.save(faces / f"{name}.jpg", quality=88)
print("media written to", OUT)

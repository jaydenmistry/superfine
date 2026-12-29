# Superfine

A cinematic, all-black theme for Jellyfin 12. Artwork fills the page, white is the only accent, and glass appears only on controls that float over a picture.

![Home page](docs/home.webp)

## Install

In Jellyfin, open **Dashboard > Branding** and paste this into **Custom CSS code**:

```css
@import url("https://cdn.jsdelivr.net/gh/jaydenmistry/superfine@main/superfine.css");
```

Save, then refresh. If you once picked a **Legacy** display mode on a device, set **Settings > Display > Display mode** back to **Auto** there to get the new top bar.

To try it for yourself first, paste the same line into **Settings > Display > Custom CSS code** instead. That only affects the browser you are using.

## What it covers

| | |
|---|---|
| Works with | Jellyfin 12, in its default (Modern) layout |
| Phones and tablets | Yes, in the browser and in Jellyfin's Android and iOS apps |
| LG and Samsung TVs | Yes. The TV layout is tested in Chromium 69, the browser inside Samsung TVs from 2020 |
| Not affected | Apps with their own interface (Android TV, Apple TV, Roku, Swiftfin) and the admin dashboard, because Jellyfin does not load custom CSS there |

![Show page](docs/show.webp)

<p>
  <img src="docs/phone-home.webp" width="24%" alt="Home page on a phone">
  <img src="docs/phone-show.webp" width="24%" alt="Show page on a phone">
  <img src="docs/phone-library.webp" width="24%" alt="Library on a phone">
  <img src="docs/phone-album.webp" width="24%" alt="Album on a phone">
</p>

## Options

Add any of these after the import:

```css
:root {
    --sf-accent: #fff;            /* highlight color */
    --sf-on-accent: #000;         /* text on the highlight color */
    --sf-radius: 12px;            /* corners of posters and thumbnails */
    --sf-poster-labels: none;     /* block: show titles under posters on the home page */
    --sf-card-buttons: none;      /* inline-flex: show watched and favorite buttons on cards */
    --sf-hover-scale: 1.05;       /* 1: cards stay still when you point at them */
    --sf-resume-scale: 1;         /* 1.25: bigger Continue Watching and Next Up cards */
    --sf-page-align: left;        /* center: centered titles and buttons on movie pages */
    --sf-glass-blur: blur(22px) saturate(1.7);   /* none: no blur */
    --sf-glass-fill: rgba(34, 34, 38, 0.56);     /* #1c1c1e: solid instead of glass */
}
```

## If something looks old

Browsers can hold on to the previous version for up to a week. A hard refresh (Ctrl+F5, or Cmd+Shift+R on a Mac) loads the new one. The version you have is at the bottom of the Settings page.

## Working on it

```sh
npm install
npm run watch                          # rebuilds superfine.css when src/ changes
dev/start.sh path/to/SF-Pro.ttf        # test server with a made-up library, at http://127.0.0.1:8097 (dev / dev)
CHROME=/path/to/chrome npm run shots   # screenshots of every page, on every screen size
```

The test server needs Docker and [uv](https://docs.astral.sh/uv/). Your working copy is mounted inside it, so rebuilding and refreshing is enough to see a change.

The TV layout has to work in Chromium 69, which is what a 2020 Samsung TV runs. The build stops if `src/tv.css` uses CSS that browser does not support. Set `CHROME_TV` to a Chromium 69 binary to test it for real.

## Credits and license

Superfine started from [ElegantFin](https://github.com/lscambo13/ElegantFin) by lscambo13 and is released under the same license, the [GNU GPL version 2](LICENSE).

The files in `fonts/` are not covered by that license. They belong to their original owner, whose copyright and license notices are inside each file. The posters and artwork in the screenshots are made up for this project.

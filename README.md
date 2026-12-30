# Superfine

A cinematic theme for Jellyfin 12. Artwork fills the page, the interface stays out of its way, and glass appears only on controls that float over a picture.

![Home page](docs/home.webp)

## Install

In Jellyfin, open **Dashboard > Branding** and paste this into **Custom CSS code**:

```css
@import url("https://cdn.jsdelivr.net/gh/jaydenmistry/superfine@main/superfine.css");
```

Save, then refresh. If you once picked a **Legacy** display mode on a device, set **Settings > Display > Display mode** back to **Auto** there to get the new top bar.

To try it for yourself first, paste the same line into **Settings > Display > Custom CSS code** instead. That only affects the browser you are using.

## Make it yours

**[Open the theme builder](https://jaydenmistry.github.io/superfine/)** to change colors, sizes and what is shown, see it on real Jellyfin pages, and copy the finished CSS.

[![Theme builder](docs/builder.webp)](https://jaydenmistry.github.io/superfine/)

### Colors

Everyone on your server can pick their own in **Settings > Display > Theme**. No CSS needed.

| Theme in Jellyfin | Superfine color |
|---|---|
| Dark | Black (the default) |
| WMC | Charcoal |
| Blue Radiance | Deep blue |
| Purple Haze | Plum |
| Light | Light |
| Apple TV | Silver |

![The six colors](docs/colors.webp)

## What it does

![Show page](docs/show.webp)

| | |
|---|---|
| **Lyrics** in large type, over the album's own colors<br><br><img src="docs/lyrics.webp" alt="Lyrics page"> | **Spoiler guard** blurs episodes you have not started until you point at them (off by default)<br><br><img src="docs/spoilers.webp" alt="Episode list with later episodes blurred"> |
| **Your posters behind the sign-in page**, once you turn on **Dashboard > Branding > Enable the splash screen image**<br><br><img src="docs/login.webp" alt="Sign-in page"> | **Full-screen artwork on TVs**, once you turn on **Settings > Display > Backdrops** on the TV<br><br><img src="docs/tv.webp" alt="Movie page on a TV"> |

Jellyfin picks the sign-in posters itself: movies and shows rated PG-13 or lower, plus anything without a rating. Anyone who can open your sign-in page can see them. To choose the picture yourself, use **Upload Custom Image** on the same page.

Superfine also covers Live TV and the book and comic readers, draws its own pictures for your libraries, matches Jellyfin's icons and subtitles to the rest of the interface, and works with a keyboard and with right-to-left languages.

![Live TV guide](docs/live-tv.webp)

![On a phone](docs/phone.webp)

### Where it works

| | |
|---|---|
| Jellyfin 12, in its default (Modern) layout | Yes |
| Phones and tablets | Yes, in the browser and in Jellyfin's Android and iOS apps |
| LG and Samsung TVs | Yes. The TV layout is tested in Chromium 69, the browser inside Samsung TVs from 2020 |
| Browsers | Tested in Chrome, in Firefox and in WebKit, the engine inside Safari |
| Apps with their own interface: Android TV, Apple TV, Roku, Swiftfin | No, they do not load custom CSS |
| The admin dashboard | No, Jellyfin does not load custom CSS there |

## Options

The theme builder writes these for you. By hand, add any of them after the import:

```css
:root {
    /* Look */
    --sf-accent: #0a84ff;           /* highlight color */
    --sf-on-accent: #fff;           /* text on the highlight color */
    --sf-radius: 12px;              /* corners of posters and thumbnails */
    --sf-poster-size: 1;            /* 1.25: 25% bigger posters */
    --sf-resume-scale: 1;           /* 1.25: bigger Continue Watching and Next Up */
    --sf-hover-scale: 1.05;         /* 1: posters stay still when you point at them */
    --sf-page-align: left;          /* center: centered titles and buttons on movie pages */
    --sf-glass-blur: blur(22px) saturate(1.7);   /* none: no blur behind glass */
    --sf-library-tiles: block;      /* none: Jellyfin's library pictures, or the ones you uploaded */
    --sf-music-art: block;          /* none: plain background behind lyrics */

    /* Watching */
    --sf-spoiler-guard: none;       /* blur(14px): hide episodes you have not started */
    --sf-watched-opacity: 1;        /* 0.4: fade posters of things you have watched */

    /* Show or hide. none hides any of these */
    --sf-poster-labels: none;       /* block: titles under posters on the home page */
    --sf-card-buttons: none;        /* inline-flex: watched and favorite on posters, and play on phones */
    --sf-syncplay-button: inline-flex;
    --sf-cast-button: inline-flex;
    --sf-favorites-link: inline-flex;
    --sf-star-rating: inline-flex;
    --sf-critic-rating: flex;
    --sf-ends-at: block;
    --sf-external-links: block;     /* IMDb and other links on movie pages */
}
```

The spoiler guard and faded posters need a recent browser, so they do nothing on TVs from before 2024.

## Updates

You get new versions automatically, and [Releases](https://github.com/jaydenmistry/superfine/releases) lists what changed in each one. Browsers can hold on to the previous version for up to a week. A hard refresh (Ctrl+F5, or Cmd+Shift+R on a Mac) loads the new one. The version you have is at the bottom of the Settings page.

To stay on one version, put its number in the import line instead of `main`:

```css
@import url("https://cdn.jsdelivr.net/gh/jaydenmistry/superfine@0.2.1/superfine.css");
```

## Working on it

```sh
npm install
npm run watch                          # rebuilds superfine.css when src/ changes
dev/start.sh path/to/SF-Pro.ttf        # test server with a made-up library, at http://127.0.0.1:8097 (dev / dev)
CHROME=/path/to/chrome npm run shots   # screenshots of every page, on every screen size
dev/other-browsers.sh                  # the same in Firefox and WebKit, as a Mac and as an iPhone
CHROME=/path/to/chrome npm run snapshot   # refresh the pages in the theme builder's preview
```

The test server needs Docker and [uv](https://docs.astral.sh/uv/). Your working copy is mounted inside it, so rebuilding and refreshing is enough to see a change. Sign in as `more` (password `dev`) for Live TV, books, home videos, collections and playlists.

The TV layout has to work in Chromium 69, so the build stops if `src/tv.css` uses CSS that browser does not support. Set `CHROME_TV` to a Chromium 69 binary to test it for real.

## Credits and license

Superfine started from [ElegantFin](https://github.com/lscambo13/ElegantFin) by lscambo13 and is released under the same license, the [GNU GPL version 2](LICENSE). The pages in `builder/preview/` are captured from [Jellyfin Web](https://github.com/jellyfin/jellyfin-web), which uses that license too.

The files in `fonts/` are not covered by it. They belong to their original owner, whose copyright and license notices are inside each file. All artwork, including the movies and shows in the pictures, was made up for this project.

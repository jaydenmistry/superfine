// Turn pages of the test server into static files for the theme builder's preview.
//
//   CHROME=/path/to/chrome node dev/snapshot.mjs
//
// Each snapshot is a real Jellyfin page: its markup, the parts of Jellyfin's own CSS that apply to it, and its
// pictures. The theme itself is left out and linked instead, so the preview always shows the current superfine.css.
// Run it again after a Jellyfin update. Writes builder/preview/.
import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { launch } from './browser.mjs';
import { BASE, openPage } from './pages.mjs';

const OUT = new URL('../builder/preview/', import.meta.url);
const SNAPSHOTS = {
    desktop: { home: 'home', show: 'show', episodes: 'season', library: 'movies', lyrics: 'lyrics', login: 'login' },
    phone: { home: 'home', show: 'show', episodes: 'season', library: 'movies', lyrics: 'lyrics', login: 'login' },
    'tv-new': { home: 'home', show: 'artwork-show', episodes: 'season', library: 'movies', lyrics: 'lyrics', login: 'login' }
};

/** Runs inside the page. Returns its markup and the CSS rules that match something on it. */
function freeze() {
    const passing = /::?(hover|focus-visible|focus-within|focus|active|before|after|disabled|enabled|checked|placeholder|selection|backdrop|cue|-webkit-[\w-]+|-moz-[\w-]+|-ms-[\w-]+)(\([^()]*\))?/g;
    const matches = selector => {
        try {
            // Test the element a rule is about, not its momentary state. Where ":hover" stood alone, "*" takes its place.
            const still = selector.replace(passing, (...found) => (/[\w\])*-]/.test(selector[found.at(-2) - 1] ?? '') ? '' : '*'));
            return Boolean(document.querySelector(still));
        } catch {
            return false;
        }
    };
    const keep = rules => [...rules].map(rule => {
        if (rule instanceof CSSStyleRule) return matches(rule.selectorText) ? rule.cssText : '';
        if (rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule) {
            const inside = keep(rule.cssRules);
            const name = rule instanceof CSSMediaRule ? 'media' : 'supports';
            return inside && `@${name} ${rule.conditionText}{${inside}}`;
        }
        return '';
    }).join('');
    const isTheme = sheet => sheet.ownerNode?.textContent.includes('superfine.css');
    const absolute = (text, base) => text.replace(/url\("(?!data:|https?:)([^"]+)"\)/g, (_, path) => `url("${new URL(path, base)}")`);
    const css = [...document.styleSheets].filter(sheet => !isTheme(sheet)).map(sheet => {
        try { return absolute(keep(sheet.cssRules), sheet.href ?? location.href); } catch { return ''; }
    }).join('');
    for (const image of document.images) image.setAttribute('src', image.src);

    // Sliders keep their position in a property, not in the markup
    for (const input of document.querySelectorAll('input')) input.setAttribute('value', input.value);
    const copy = document.documentElement.cloneNode(true);
    copy.querySelectorAll('script, style, link, iframe, noscript, canvas, video, audio, head').forEach(node => node.remove());
    copy.querySelectorAll('.hide').forEach(node => node.replaceChildren());
    // Scripts may nest a paragraph in a paragraph, but written-out HTML may not: the outer one would close early
    for (const outer of copy.querySelectorAll('p:has(p)')) {
        const box = document.createElement('div');
        for (const { name, value } of outer.attributes) box.setAttribute(name, value);
        box.append(...outer.childNodes);
        outer.replaceWith(box);
    }
    for (const node of copy.querySelectorAll('*')) {
        for (const { name } of [...node.attributes]) {
            if (/^(href|onclick|srcset|is|data-(id|serverid|path|prefix|mediatype|channelid|index|context|parentid|action|isfolder|playlistitemid|timer.*))$/.test(name)) node.removeAttribute(name);
        }
    }
    const { className, dir, lang, dataset } = document.documentElement;
    return { css, html: copy.querySelector('body').innerHTML, bodyClass: document.body.className, bodyDir: document.body.dir, className, dir, lang, theme: dataset.theme };
}

const pictures = new Map();
async function localPicture(address) {
    const key = address.replaceAll('&amp;', '&');
    if (!pictures.has(key)) {
        pictures.set(key, (async () => {
            const url = new URL(key);
            url.searchParams.set('format', 'Webp');
            url.searchParams.set('quality', '78');
            const data = Buffer.from(await (await fetch(url)).arrayBuffer());
            const type = url.pathname.startsWith('/web/') ? url.pathname.split('.').pop() : 'webp';
            const name = `${createHash('sha1').update(data).digest('hex').slice(0, 12)}.${type}`;
            await writeFile(new URL(`images/${name}`, OUT), data);
            return `images/${name}`;
        })());
    }
    return pictures.get(key);
}

async function snapshot(device, name, source) {
    const browser = await launch();
    try {
        const { page, found } = await openPage(browser, device, source);
        if (!found) throw new Error(`${device}/${name}: the page never got ready`);
        await page.run('scrollTo(0, 0)');
        const frozen = await page.run(`(${freeze})()`);
        let body = frozen.html;
        let css = frozen.css;
        // Longest first, so that no address is cut short by another that it begins with
        const addresses = [...new Set(`${body} ${css}`.match(/http:\/\/127\.0\.0\.1:\d+\/[^"')\s]*?(?=&quot;|["')\s])/g) ?? [])].sort((a, b) => b.length - a.length);
        for (const address of addresses) {
            if (!/\/(Items|Users|Branding|UserImage)\b|\.(png|svg|jpg|webp)$/.test(address)) continue;
            const local = await localPicture(address);
            body = body.replaceAll(address, local);
            css = css.replaceAll(address, local);
        }
        const file = `${device.replace('-new', '')}-${name}.html`;
        await writeFile(new URL(file, OUT), `<!DOCTYPE html>
<html class="${frozen.className}" dir="${frozen.dir || 'ltr'}" lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex">
<title>Preview</title>
<style>${css.replaceAll('</', '<\\/')}</style>
<link rel="stylesheet" href="../../superfine.css">
<style id="options"></style>
</head>
<body class="${frozen.bodyClass}"${frozen.bodyDir && ` dir="${frozen.bodyDir}"`}>
${body}
<script>addEventListener('click', event => event.preventDefault(), true);</script>
</body>
</html>
`);
        console.log(`${file.padEnd(24)} markup ${(body.length / 1024).toFixed(0)} KB, styles ${(css.length / 1024).toFixed(0)} KB`);
    } finally {
        await browser.close();
    }
}

await rm(OUT, { recursive: true, force: true });
await mkdir(new URL('images/', OUT), { recursive: true });
const jobs = Object.entries(SNAPSHOTS).flatMap(([device, pages]) => Object.entries(pages).map(([name, source]) => [device, name, source]));
await Promise.all(Array.from({ length: 9 }, async () => { while (jobs.length) await snapshot(...jobs.shift()); }));
console.log(`${pictures.size} pictures`);

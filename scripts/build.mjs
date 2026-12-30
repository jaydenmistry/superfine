// Join src/*.css into superfine.css, the one file people import.
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { transform } from 'lightningcss';

const ROOT = new URL('../', import.meta.url);
const PARTS = ['fonts', 'options', 'tokens', 'base', 'icons', 'nav', 'cards', 'tiles', 'details', 'player', 'pages', 'livetv', 'reader', 'watching', 'switches', 'tv'];

// Samsung TVs from 2020 run Chromium 69. It ignores what it does not know, and one unknown selector
// or value throws away the whole rule, so the TV stylesheet has to stay inside what that browser supports.
const TOO_NEW_FOR_TV = {
    ':has(), :is(), :where()': /:(has|is|where)\(/,
    ':focus-visible': /:focus-(visible|within)/,
    ':not() with a list': /:not\([^()]*,/,
    'min(), max(), clamp()': /[\s:(,](min|max|clamp)\(/,
    'inset, or inline/block shorthands': /[\s;{]((inset|padding-inline|padding-block|margin-inline|margin-block)\s*:|inset-)/,
    'aspect-ratio': /aspect-ratio\s*:/,
    'backdrop-filter': /backdrop-filter\s*:(?!\s*none)/,
    'gap in flexbox (use margins)': /[\s;{](gap|row-gap|column-gap)\s*:/
};

const version = JSON.parse(await readFile(new URL('package.json', ROOT))).version;
const sources = await Promise.all(PARTS.map(async name => ({ name, css: await readFile(new URL(`src/${name}.css`, ROOT), 'utf8') })));

const tv = sources.find(({ name }) => name === 'tv').css.replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\n]/g, ' '));
const problems = tv.split('\n').flatMap((line, i) => Object.entries(TOO_NEW_FOR_TV).filter(([, pattern]) => pattern.test(line)).map(([what]) => `src/tv.css:${i + 1} uses ${what}: ${line.trim()}`));
if (problems.length) {
    console.error(`The TV stylesheet uses CSS that a 2020 Samsung TV does not support:\n  ${problems.join('\n  ')}`);
    process.exit(1);
}

const { code, warnings } = transform({
    filename: 'superfine.css',
    code: Buffer.from(sources.map(({ css }) => css).join('\n').replaceAll('__VERSION__', version)),
    minify: true,
    targets: { chrome: 69 << 16, safari: (15 << 16) | (4 << 8), ios_saf: (15 << 16) | (4 << 8), firefox: 115 << 16 }
});
for (const { message, loc } of warnings) console.warn(`warning: ${message} (joined line ${loc.line})`);

const banner = `/*! Superfine ${version} for Jellyfin 12. Based on ElegantFin by lscambo13. GPL-2.0. https://github.com/jaydenmistry/superfine */\n`;
const output = banner + code;
await writeFile(new URL('superfine.css', ROOT), output);
console.log(`superfine.css ${version}: ${(output.length / 1024).toFixed(0)} KB, ${(gzipSync(output).length / 1024).toFixed(1)} KB over the network`);

// Screenshot every page of the test server at desktop, phone and TV size, in parallel.
//
//   CHROME=/path/to/chrome node dev/shots.mjs                        everything
//   node dev/shots.mjs desktop phone --only home,movie               some of it
//   node dev/shots.mjs desktop --theme light                         in another of the color themes
//   node dev/shots.mjs desktop --css ':root{--sf-radius:0}' --tag square   with options set; the tag goes in the file name
//   CHROME_TV=/path/to/chromium-69 node dev/shots.mjs tv             TV pages in the TV's own browser version
//
// Images go to .dev/shots/. Failed requests, script errors and sideways overflow are printed.
import { mkdir, writeFile } from 'node:fs/promises';
import { DEVICES, PAGES, launchFor, openPage, pagesFor } from './pages.mjs';

const OUT = new URL('../.dev/shots/', import.meta.url);
const args = process.argv.slice(2);
const option = name => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : '');
const only = option('only') ? option('only').split(',') : null;
const theme = option('theme');
const tag = option('tag') || theme;
const chosen = Object.keys(DEVICES).filter(name => args.includes(name));
const devices = chosen.length ? chosen : Object.keys(DEVICES).filter(name => name !== 'legacy' && !DEVICES[name].engine);

await mkdir(OUT, { recursive: true });

async function capture(browser, device, name) {
    const { page, found } = await openPage(browser, device, name, { theme, css: option('css') });
    await writeFile(new URL(`${device}-${name}${tag && `@${tag}`}.png`, OUT), await page.shot());
    // Firefox and WebKit let a script scroll what a person cannot, so there it only counts if the page allows it
    const overflow = await page.run('(() => { if (getComputedStyle(document.body).overflowX === "hidden" && !window.chrome) return 0; const x = scrollX; scrollTo(9999, scrollY); const moved = scrollX - x; scrollTo(x, scrollY); return moved; })()');
    const notes = [...new Set(page.problems)];
    if (!found) notes.unshift(`never saw ${PAGES[name].ready}`);
    if (overflow > 0) notes.push(`page scrolls sideways by ${overflow}px`);
    await page.close();
    return notes.map(note => `${device}-${name}: ${note}`);
}

// Tabs in one browser share a login, so each person, and nobody, gets a browser of their own.
const jobs = devices.flatMap(device => {
    const who = name => (PAGES[name].loggedOut ? 'nobody' : PAGES[name].as ? 'more' : 'dev');
    return Object.values(Object.groupBy(pagesFor(device).filter(name => !only || only.includes(name)), who)).map(queue => ({ device, queue }));
});
const reports = await Promise.all(jobs.map(async ({ device, queue }) => {
    const browser = await launchFor(device);
    const notes = [];
    const worker = async () => {
        while (queue.length) {
            const name = queue.shift();
            notes.push(...await capture(browser, device, name).catch(error => [`${device}-${name}: ${error.message}`]));
        }
    };
    await Promise.all(Array.from({ length: Number(process.env.TABS ?? 5) }, worker));
    await browser.close();
    return notes;
}));
console.log(reports.flat().join('\n') || 'No problems found');

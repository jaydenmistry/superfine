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
import { launch, wait } from './browser.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:8097';
const OUT = new URL('../.dev/shots/', import.meta.url);
const args = process.argv.slice(2);
const option = name => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : '');
const only = option('only') ? option('only').split(',') : null;
const theme = option('theme');
const tag = option('tag') || theme;
const DEVICES = {
    desktop: { width: 1440, height: 900, layout: 'modern' },
    phone: { width: 390, height: 844, scale: 2, mobile: true, layout: 'modern',
        userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
    legacy: { width: 1440, height: 900, layout: 'desktop-legacy' },
    tablet: { width: 1024, height: 768, layout: 'modern' },
    // A recent TV: same layout in a current browser
    'tv-new': { width: 1920, height: 1080, layout: 'tv',
        userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.270 Safari/537.36 WebAppManager' },
    tv: { width: 1920, height: 1080, layout: 'tv', binary: process.env.CHROME_TV,
        userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 5.5) AppleWebKit/537.36 (KHTML, like Gecko) Version/5.5 TV Safari/537.36 Chrome/69.0.3497.106' }
};
const chosen = Object.keys(DEVICES).filter(name => args.includes(name));
const devices = chosen.length ? chosen : Object.keys(DEVICES).filter(name => name !== 'legacy');

// A second login with the same device id would cancel the first, so each run gets its own.
const headers = { Authorization: `MediaBrowser Client="superfine-dev", Device="shots", DeviceId="superfine-shots-${process.pid}", Version="1"`, 'Content-Type': 'application/json' };
const session = await fetch(`${BASE}/Users/AuthenticateByName`, { method: 'POST', headers, body: '{"Username":"dev","Pw":"dev"}' }).then(r => r.json());
const get = path => fetch(BASE + path, { headers: { Authorization: `${headers.Authorization}, Token="${session.AccessToken}"` } }).then(r => r.json());
const user = session.User.Id;
const { Items: views } = await get(`/UserViews?userId=${user}`);
const { Items: items } = await get(`/Items?userId=${user}&recursive=true&includeItemTypes=Movie,Series,Season,Episode,MusicAlbum,MusicArtist`);
const { Items: people } = await get(`/Persons?searchTerm=${encodeURIComponent('Mara Ellison')}`);
const view = name => views.find(v => v.Name === name).Id;
const item = (type, name) => items.find(i => i.Type === type && (!name || i.Name === name)).Id;
const details = id => `details?id=${id}&serverId=${session.ServerId}`;

/** Press the top bar button that carries this icon. */
const press = async (page, icon) => {
    await page.run(`document.querySelector('.MuiAppBar-root [data-testid="${icon}"]').closest('button').click()`);
    await wait(500);
};

const PAGES = {
    'home-artwork': { path: 'home', ready: '#homeTab .card', on: ['desktop', 'tv'], settings: { enableBackdrops: 'true' } },
    login: { path: 'login', loggedOut: true, ready: '#loginPage:not(.hide)' },
    home: { path: 'home', ready: '#homeTab .card' },
    'home-hover': { path: 'home', ready: '#homeTab .card', on: ['desktop'], act: page => page.hover('#homeTab .section1 .card, #homeTab .card[data-positionticks]', 1) },
    remote: { path: 'home', ready: '#homeTab .card', on: ['tv', 'tv-new'], act: async page => {
        for (const [key, code] of [['ArrowDown', 40], ['ArrowRight', 39], ['ArrowRight', 39]]) { await page.key(key, code); await wait(250); }
    } },
    movies: { path: `movies?topParentId=${view('Movies')}&collectionType=movies`, ready: '.card' },
    shows: { path: `tv?topParentId=${view('Shows')}&collectionType=tvshows`, ready: '.card' },
    music: { path: `music?topParentId=${view('Music')}&collectionType=music`, ready: '.card' },
    movie: { path: details(item('Movie', 'Tidewater')), ready: '#itemDetailPage:not(.hide) .btnPlay' },
    'movie-nologo': { path: details(item('Movie', 'Paper Lanterns')), ready: '#itemDetailPage:not(.hide) .btnPlay' },
    'movie-more': { path: details(item('Movie', 'Tidewater')), ready: '#itemDetailPage:not(.hide) .btnPlay', act: page => page.run('window.scrollTo(0, 700)') },
    show: { path: details(item('Series')), ready: '#itemDetailPage:not(.hide) .btnPlay' },
    season: { path: details(item('Season', 'Season 2')), ready: '#childrenContent .listItem, #childrenContent .card' },
    'season-1': { path: details(item('Season', 'Season 1')), ready: '#childrenContent .listItem', act: page => page.run('scrollTo(0, 380)') },
    artwork: { path: details(item('Movie', 'Vega Nine')), ready: '#itemDetailPage:not(.hide) .btnPlay', on: ['tv', 'tv-new'], settings: { enableBackdrops: 'true' } },
    'artwork-show': { path: details(item('Series')), ready: '#itemDetailPage:not(.hide) .btnPlay', on: ['tv', 'tv-new'], settings: { enableBackdrops: 'true' } },
    lyrics: { path: details(item('MusicAlbum')), ready: '#childrenContent .listItem', act: async page => {
        await page.run('document.querySelector("#itemDetailPage:not(.hide) .btnPlay").click()');
        await page.until('document.querySelector(".nowPlayingBar:not(.hide), .headerAudioPlayerButton:not(.hide)")', 8000);
        await page.run('location.hash = "#/lyrics"');
        await page.until('document.querySelectorAll(".pastLyric").length > 1', 14000);
        await wait(700);
        return false;
    } },
    episode: { path: details(item('Episode', 'Answering Back')), ready: '#itemDetailPage:not(.hide) .btnPlay' },
    person: { path: details(people[0].Id), ready: '#itemDetailPage:not(.hide) .card' },
    artist: { path: details(item('MusicArtist', 'Night Ferry')), ready: '#itemDetailPage:not(.hide) .card' },
    album: { path: details(item('MusicAlbum')), ready: '#childrenContent .listItem' },
    search: { path: 'search?query=the', ready: '.searchResults .card' },
    settings: { path: 'mypreferencesmenu', ready: '#myPreferencesMenuPage .listItem' },
    display: { path: `mypreferencesdisplay?userId=${user}`, ready: 'main form, #displayPreferencesPage form' },
    playback: { path: 'mypreferencesplayback', ready: '#languagePreferencesPage' },
    menu: { path: 'home', ready: '#homeTab .card', on: ['desktop', 'phone'], act: async page => { await page.click('.MuiAppBar-root .MuiAvatar-root'); await wait(500); } },
    actions: { path: details(item('Movie', 'Tidewater')), ready: '#itemDetailPage:not(.hide) .btnPlay', act: async page => { await page.run('document.querySelector(".btnMoreCommands").click()'); await wait(500); } },
    drawer: { path: 'home', ready: '#homeTab .card', on: ['phone'], act: page => press(page, 'MenuIcon') },
    filter: { path: `movies?topParentId=${view('Movies')}&collectionType=movies`, ready: '.card', on: ['desktop', 'phone'], act: page => press(page, 'FilterAltIcon') },
    sort: { path: `movies?topParentId=${view('Movies')}&collectionType=movies`, ready: '.card', on: ['desktop', 'phone'], act: page => press(page, 'SortByAlphaIcon') },
    view: { path: `movies?topParentId=${view('Movies')}&collectionType=movies`, ready: '.card', on: ['desktop'], act: page => press(page, 'ViewModuleIcon') },
    'media-info': { path: details(item('Movie', 'Tidewater')), ready: '#itemDetailPage:not(.hide) .btnPlay', on: ['desktop', 'phone'], act: async page => {
        await page.run('document.querySelector(".btnMoreCommands").click()');
        await wait(400);
        await page.run('[...document.querySelectorAll(".actionSheetMenuItem")].find(i => /Media Info/.test(i.innerText)).click()');
        await wait(600);
    } },
    'many-libraries': { path: 'home', ready: '#homeTab .card', on: ['desktop', 'tablet'], act: page => page.run(`(() => {
        const nav = document.querySelector('.MuiAppBar-root .MuiStack-root');
        for (const name of ['Kids Movies', 'Documentaries', 'Anime', 'Concerts', 'Audiobooks', 'Home Videos']) { const link = nav.lastElementChild.cloneNode(true); link.lastChild.data = name; nav.append(link); }
    })()`) },
    'music-bar': { path: details(item('MusicAlbum')), ready: '#childrenContent .listItem', act: async page => {
        await page.run('document.querySelector("#itemDetailPage:not(.hide) .btnPlay").click()');
        await page.until('document.querySelector(".nowPlayingBar:not(.hide)")', 8000);
        await wait(900);
        return false;
    } },
    queue: { path: details(item('MusicAlbum')), ready: '#childrenContent .listItem', act: async page => {
        await page.run('document.querySelector("#itemDetailPage:not(.hide) .btnPlay").click()');
        await page.until('document.querySelector(".nowPlayingBar:not(.hide)")', 8000);
        await page.run('location.hash = "#/queue"');
        await wait(1500);
        return false;
    } },
    player: { path: details(item('Episode', 'Answering Back')), ready: '#itemDetailPage:not(.hide) .btnPlay', act: async page => {
        await page.run('document.querySelector(".btnPlay").click()');
        await page.until('document.querySelector("video")?.readyState > 2', 12000);
        await wait(700);
        for (const x of [200, 240, 300]) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y: x });
        await page.run('document.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: 50, clientY: 50, bubbles: true }))');
        await wait(450);
        return false;
    } }
};

const credentials = JSON.stringify({ Servers: [{ ManualAddress: BASE, manualAddressOnly: true, LastConnectionMode: 2, Id: session.ServerId, Name: 'Home', UserId: user, AccessToken: session.AccessToken, DateLastAccessed: Date.now() }] });
await mkdir(OUT, { recursive: true });

async function capture(browser, device, name) {
    const { path, ready, act, loggedOut, settings = {} } = PAGES[name];
    const { layout, ...screen } = DEVICES[device];
    const page = await browser.open({ ...screen, origin: BASE, storage: { layout, enableAutoLogin: 'true', jellyfin_credentials: loggedOut ? '{}' : credentials, ...(theme && { [`${user}-appTheme`]: theme, appTheme: theme }), [`${user}-customCss`]: option('css'), ...Object.fromEntries(Object.entries(settings).map(([key, value]) => [`${user}-${key}`, value])) } });
    await page.goto(`${BASE}/web/#/${path}`);
    const found = await page.until(`document.querySelector(${JSON.stringify(ready)}) && document.fonts.status === "loaded"`);
    // The theme arrives a moment after the page does
    if (!await page.until('getComputedStyle(document.documentElement).getPropertyValue("--c-bg")', 8000)) page.problems.push('the theme never loaded');
    await page.idle();
    await page.until('!document.querySelector(".backdropImageFadeIn")', 3000);
    // An action returns false when the shot has to be taken right away, such as controls that fade out
    if (!act || await act(page) !== false) await page.idle(300, 3000);
    await writeFile(new URL(`${device}-${name}${tag && `@${tag}`}.png`, OUT), await page.shot());
    const overflow = await page.run('(() => { const x = scrollX; scrollTo(9999, scrollY); const moved = scrollX - x; scrollTo(x, scrollY); return moved; })()');
    const notes = [...new Set(page.problems)];
    if (!found) notes.unshift(`never saw ${ready}`);
    if (overflow > 0) notes.push(`page scrolls sideways by ${overflow}px`);
    await page.close();
    return notes.map(note => `${device}-${name}: ${note}`);
}

// Tabs in one browser share a login, so logged-out pages get a browser of their own.
const jobs = devices.flatMap(device => {
    const names = Object.keys(PAGES).filter(name => (!only || only.includes(name)) && (!PAGES[name].on || PAGES[name].on.includes(device)));
    return [names.filter(name => PAGES[name].loggedOut), names.filter(name => !PAGES[name].loggedOut)].filter(queue => queue.length).map(queue => ({ device, queue }));
});
const reports = await Promise.all(jobs.map(async ({ device, queue }) => {
    const browser = await launch(DEVICES[device].binary ?? process.env.CHROME);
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

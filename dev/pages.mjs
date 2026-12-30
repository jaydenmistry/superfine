// The test server's pages, and how to open each one. Shared by shots.mjs and snapshot.mjs.
import { launch, wait } from './browser.mjs';

export const BASE = process.env.BASE ?? 'http://127.0.0.1:8097';

export const DEVICES = {
    desktop: { width: 1440, height: 900, layout: 'modern' },
    phone: { width: 390, height: 844, scale: 2, mobile: true, layout: 'modern',
        userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' },
    legacy: { width: 1440, height: 900, layout: 'desktop-legacy' },
    tablet: { width: 1024, height: 768, layout: 'modern' },
    // These three run through dev/other-browsers.sh, and get the same pages as the device they are like
    firefox: { like: 'desktop', width: 1440, height: 900, layout: 'modern', engine: 'firefox' },
    safari: { like: 'desktop', width: 1440, height: 900, layout: 'modern', engine: 'webkit' },
    iphone: { like: 'phone', width: 393, height: 852, scale: 2, mobile: true, layout: 'modern', engine: 'webkit',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' },
    // A recent TV: same layout in a current browser
    'tv-new': { width: 1920, height: 1080, layout: 'tv',
        userAgent: 'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.270 Safari/537.36 WebAppManager' },
    tv: { width: 1920, height: 1080, layout: 'tv', binary: process.env.CHROME_TV,
        userAgent: 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 5.5) AppleWebKit/537.36 (KHTML, like Gecko) Version/5.5 TV Safari/537.36 Chrome/69.0.3497.106' }
};

// Two people: "dev" with movies, shows and music, and "more" with everything else Jellyfin can hold.
// A second login with the same device id would cancel the first, so each run gets its own. (Not the process
// id: every container starts counting from 1.)
async function signIn(name) {
    const auth = `MediaBrowser Client="superfine-dev", Device="shots", DeviceId="superfine-${name}-${Math.random().toString(36).slice(2)}", Version="1"`;
    const response = await fetch(`${BASE}/Users/AuthenticateByName`, { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ Username: name, Pw: 'dev' }) });
    if (!response.ok) throw new Error(`Could not sign in as ${name}. Run dev/start.sh first.`);
    const session = await response.json();
    const id = session.User.Id;
    const get = path => fetch(BASE + path, { headers: { Authorization: `${auth}, Token="${session.AccessToken}"` } }).then(r => r.json());
    const all = async query => (await get(`/Items?userId=${id}&recursive=true&${query}`)).Items;
    return { id, session, get, all, views: (await get(`/UserViews?userId=${id}`)).Items };
}
const dev = await signIn('dev');
const more = await signIn('more');
export const session = dev.session;
export const user = dev.id;
const { get, views } = dev;
const items = await dev.all('includeItemTypes=Movie,Series,Season,Episode,MusicAlbum,MusicArtist');
const { Items: people } = await get(`/Persons?searchTerm=${encodeURIComponent('Mara Ellison')}`);
const view = name => views.find(v => v.Name === name).Id;
const item = (type, name) => items.find(i => i.Type === type && (!name || i.Name === name)).Id;
const details = id => `details?id=${id}&serverId=${session.ServerId}`;

/** Press the top bar button that carries this icon. */
const press = async (page, icon) => {
    await page.run(`document.querySelector('.MuiAppBar-root [data-testid="${icon}"]').closest('button').click()`);
    await wait(500);
};

const shelf = await more.all('includeItemTypes=Book,AudioBook,Photo,PhotoAlbum,Video,BoxSet,Playlist');
const { Items: channels } = await more.get(`/LiveTv/Channels?userId=${more.id}`);
const { Items: onNow } = await more.get(`/LiveTv/Programs?userId=${more.id}&isAiring=true`);
const found = (type, name) => shelf.find(i => i.Type === type && (!name || i.Name === name)).Id;
const place = name => more.views.find(v => v.Name === name).Id;
const tab = n => `livetv?collectionType=livetv&tab=${n}`;
const DETAILS = '#itemDetailPage:not(.hide) .itemName:not(:empty)';
/** Press play and wait for a player to show something. */
const play = async (page, showing, pause = 900) => {
    await page.run('document.querySelector("#itemDetailPage:not(.hide) .btnPlay").click()');
    if (!await page.until(showing, 15000)) page.problems.push(`never saw ${showing}`);
    await wait(pause);
};
const wake = page => page.run('document.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: 50, clientY: 50, bubbles: true }))');

/** What the second person sees */
const MORE = {
    'more-home': { path: 'home', ready: '#homeTab .card' },
    'more-home-live': { path: 'home', ready: '#homeTab .card', act: page => page.run('[...document.querySelectorAll("#homeTab .sectionTitle")].filter(t => /On Now|Live TV/.test(t.textContent)).slice(0, 1).forEach(t => t.scrollIntoView({ block: "center" }))') },
    livetv: { path: tab(0), ready: '.card' },
    guide: { path: tab(1), ready: '.programCell' },
    channels: { path: tab(2), ready: '.card' },
    recordings: { path: tab(3), ready: '.page, main' },
    schedule: { path: tab(4), ready: '.card, .listItem' },
    'series-timers': { path: tab(5), ready: '.card' },
    program: { path: details(onNow.find(p => p.ImageTags?.Primary && p.ChannelNumber !== '60').Id), ready: DETAILS },
    channel: { path: details(channels.find(c => c.Name === 'Vega Science').Id), ready: DETAILS },
    'record-options': { path: tab(1), ready: '.programCell', act: async page => {
        await page.run('[...document.querySelectorAll(".programCell")].find(c => new Date(c.dataset.startdate) > new Date()).click()');
        await page.until('document.querySelector(".dialog, #itemDetailPage:not(.hide) .itemName")', 5000);
        await wait(700);
    } },
    'live-player': { chromeOnly: true, path: details(channels.find(c => c.Name === 'North One').Id), ready: '#itemDetailPage:not(.hide) .btnPlay', act: async page => {
        await play(page, 'document.querySelector("video")?.readyState > 2');
        await page.move(200, 200);
        await wake(page);
        await wait(450);
        return false;
    } },
    books: { path: `books?topParentId=${place('Books')}&collectionType=books`, ready: '.card', on: ['desktop', 'phone', 'tablet'] },
    book: { path: details(found('Book', 'The Lantern Keeper')), ready: DETAILS },
    audiobook: { path: details(found('AudioBook')), ready: DETAILS },
    reader: { path: details(found('Book', 'The Lantern Keeper')), ready: '#itemDetailPage:not(.hide) .btnPlay', act: async page => {
        await play(page, 'document.querySelector("#bookPlayer iframe")', 1500);
        await wake(page);
        await wait(300);
        return false;
    } },
    'reader-contents': { path: details(found('Book', 'The Lantern Keeper')), ready: '#itemDetailPage:not(.hide) .btnPlay', act: async page => {
        await play(page, 'document.querySelector("#bookPlayer iframe")', 1500);
        await page.run('document.querySelector(".bookOsd .toc").closest("button").click()');
        await page.until('document.querySelector("#dialogToc")', 4000);
        await wait(500);
        return false;
    } },
    comic: { path: details(found('Book', 'Moon Jelly')), ready: '#itemDetailPage:not(.hide) .btnPlay', act: async page => {
        await play(page, 'document.querySelector("#comicsPlayer img")', 1500);
        await wake(page);
        await wait(300);
        return false;
    } },
    pdf: { path: details(found('Book', 'Tide Tables')), ready: '#itemDetailPage:not(.hide) .btnPlay', act: async page => {
        await play(page, 'document.querySelector("#pdfPlayer canvas")', 1500);
        await wake(page);
        await wait(300);
        return false;
    } },
    'folder-list': { path: `list?parentId=${place('Books')}&serverId=${session.ServerId}`, ready: '.card', on: ['tv', 'tv-new'] },
    other: { path: `homevideos?topParentId=${place('Other')}`, ready: '.card', on: ['desktop', 'phone', 'tablet'] },
    'home-video': { path: details(found('Video', 'Cannonball')), ready: '#itemDetailPage:not(.hide) .btnPlay' },
    'photo-album': { path: `list?parentId=${found('PhotoAlbum')}&serverId=${session.ServerId}`, ready: '.card[data-type=Photo]' },
    photo: { path: `list?parentId=${found('PhotoAlbum')}&serverId=${session.ServerId}`, ready: '.card[data-type=Photo]', act: async page => {
        await page.run('[...document.querySelectorAll(".card[data-type=Photo] .cardImageContainer")][1].click()');
        await page.until('document.querySelector(".slideshowDialog img, .slideshowDialog .slideshowImage")', 6000);
        await wait(900);
    } },
    'video-player': { path: details(found('Video', 'Cannonball')), ready: '#itemDetailPage:not(.hide) .btnPlay', act: async page => {
        await play(page, 'document.querySelector("video")?.readyState > 2', 1200);
        await page.move(240, 240);
        await wake(page);
        await wait(450);
        return false;
    } },
    custom: { path: `mixed?topParentId=${place('Custom')}&collectionType=mixed`, ready: '.card', on: ['desktop', 'phone', 'tablet'] },
    collections: { path: `boxsets?topParentId=${place('Collections')}&collectionType=boxsets`, ready: '.card', on: ['desktop', 'phone', 'tablet'] },
    collection: { path: details(found('BoxSet')), ready: '#itemDetailPage:not(.hide) .card' },
    playlists: { path: `playlists?topParentId=${place('Playlists')}&collectionType=playlists`, ready: '.card', on: ['desktop', 'phone', 'tablet'] },
    playlist: { path: details(found('Playlist')), ready: '#childrenContent .listItem' }
};

export const PAGES = {
    ...Object.fromEntries(Object.entries(MORE).map(([name, page]) => [name, { ...page, as: more }])),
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
    'season-list': { path: details(item('Season', 'Season 2')), ready: '#childrenContent .listItem', act: page => page.run('scrollTo(0, innerWidth < 600 ? 520 : 380)') },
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
    'episode-new': { path: details(item('Episode', 'Blue Hour')), ready: '#itemDetailPage:not(.hide) .btnPlay' },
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
        for (const x of [200, 240, 300]) await page.move(x, x);
        await page.run('document.dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: 50, clientY: 50, bubbles: true }))');
        await wait(450);
        return false;
    } }
};

const credentialsFor = ({ id, session: { ServerId, AccessToken } }) => JSON.stringify({ Servers: [{ ManualAddress: BASE, manualAddressOnly: true, LastConnectionMode: 2, Id: ServerId, Name: 'Home', UserId: id, AccessToken, DateLastAccessed: Date.now() }] });

// Nothing on screen is still loading or moving. TVs from 2020 cannot list animations.
const STILL = `(() => {
    const seen = e => { const r = e.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
    return ![...document.querySelectorAll('[data-src]')].some(seen) && ![...document.images].some(i => seen(i) && !i.complete)
        && !(document.getAnimations ? document.getAnimations() : []).some(a => a.playState === 'running' && a.effect.getComputedTiming().endTime !== Infinity);
})()`;

/** The names of the pages that make sense on a device. Playwright's Firefox and WebKit cannot play a live channel. */
export const pagesFor = device => Object.keys(PAGES).filter(name => {
    const { on, chromeOnly } = PAGES[name];
    const { like = device, engine } = DEVICES[device];
    return (!on || on.includes(like)) && !(chromeOnly && engine);
});

/** Start the browser a device needs. */
export async function launchFor(device) {
    const { engine, binary } = DEVICES[device];
    return engine ? (await import('./playwright.mjs')).launch(engine) : launch(binary ?? process.env.CHROME);
}

/** Open one of PAGES on one of DEVICES, wait until it has settled, and do its action if it has one. */
export async function openPage(browser, device, name, { theme = '', css = '' } = {}) {
    const { path, ready, act, loggedOut, as: person = dev, settings = {} } = PAGES[name];
    const { layout, binary, engine, like, ...screen } = DEVICES[device];
    const mine = { customCss: css, enableBackdrops: 'false', ...(theme && { appTheme: theme }), ...settings };
    const page = await browser.open({
        ...screen,
        origin: BASE,
        storage: {
            layout,
            enableAutoLogin: 'true',
            // Next door to the server the measured speed is so high that Jellyfin's transcoder overflows
            'enableautobitratebitrate-Video-true': 'false',
            'maxbitrate-Video-true': '20000000',
            jellyfin_credentials: loggedOut ? '{}' : credentialsFor(person),
            ...(theme && { appTheme: theme }),
            ...Object.fromEntries(Object.entries(mine).map(([key, value]) => [`${person.id}-${key}`, value]))
        }
    });
    await page.goto(`${BASE}/web/#/${path}`);
    const found = await page.until(`document.querySelector(${JSON.stringify(ready)}) && document.fonts.status === "loaded"`);
    // The theme arrives a moment after the page does
    if (!await page.until('getComputedStyle(document.documentElement).getPropertyValue("--c-bg")', 8000)) page.problems.push('the theme never loaded');
    await page.idle();
    await page.until('!document.querySelector(".backdropImageFadeIn")', 3000);
    // An action returns false when the shot has to be taken right away, such as controls that fade out
    await page.until(STILL, 5000);
    if (act && await act(page) !== false) { await page.idle(300, 3000); await page.until(STILL, 4000); }
    return { page, found };
}

// Set up the throwaway server: user, libraries, watch history and the theme import. Safe to re-run.
import { readdir, readFile } from 'node:fs/promises';

const BASE = process.argv[2] ?? 'http://127.0.0.1:8097';
const PEOPLE = new URL('../.dev/media/people/', import.meta.url);
const IMPORT = '@import url("/web/superfine/superfine.css");';
const wait = ms => new Promise(done => setTimeout(done, ms));
let token = '';

async function api(method, path, body, type = 'application/json') {
    const auth = `MediaBrowser Client="superfine-dev", Device="setup", DeviceId="superfine-setup", Version="1"${token && `, Token="${token}"`}`;
    const response = await fetch(BASE + path, {
        method,
        headers: { Authorization: auth, ...(body !== undefined && { 'Content-Type': type }) },
        body: body === undefined ? undefined : type === 'application/json' ? JSON.stringify(body) : body
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text.slice(0, 200)}`);
    try { return JSON.parse(text); } catch { return text; }
}

async function ready() {
    for (let i = 0; i < 90; i++) {
        try {
            const info = await api('GET', '/System/Info/Public');
            if (info.Version) return info;
        } catch { /* still starting */ }
        await wait(500);
    }
    throw new Error('Jellyfin did not start');
}

const info = await ready();
if (!info.StartupWizardCompleted) {
    await api('POST', '/Startup/Configuration', { ServerName: 'Home', UICulture: 'en-US', MetadataCountryCode: 'US', PreferredMetadataLanguage: 'en' });
    await api('GET', '/Startup/User');
    await api('POST', '/Startup/User', { Name: 'dev', Password: 'dev' });
    await api('POST', '/Startup/Complete');
}
const session = await api('POST', '/Users/AuthenticateByName', { Username: 'dev', Pw: 'dev' });
token = session.AccessToken;
const user = session.User.Id;

// Libraries, with every internet lookup turned off
const existing = (await api('GET', '/Library/VirtualFolders')).map(folder => folder.Name);
for (const [name, kind, path] of [['Movies', 'movies', 'movies'], ['Shows', 'tvshows', 'shows'], ['Music', 'music', 'music']]) {
    if (existing.includes(name)) continue;
    const none = Type => ({ Type, MetadataFetchers: [], ImageFetchers: [], MetadataFetcherOrder: [], ImageFetcherOrder: [] });
    await api('POST', `/Library/VirtualFolders?name=${name}&collectionType=${kind}&refreshLibrary=false`, {
        LibraryOptions: {
            Enabled: true, EnableRealtimeMonitor: false, EnableTrickplayImageExtraction: false, EnableChapterImageExtraction: false,
            PathInfos: [{ Path: `/media/${path}` }],
            TypeOptions: ['Movie', 'Series', 'Season', 'Episode', 'MusicAlbum', 'MusicArtist', 'Audio'].map(none)
        }
    });
}
await api('POST', '/Library/Refresh');
for (let i = 0; i < 120; i++) {
    await wait(500);
    const scan = (await api('GET', '/ScheduledTasks')).find(task => task.Key === 'RefreshLibrary');
    if (scan.State === 'Idle' && i > 2) break;
}

const list = async query => (await api('GET', `/Items?userId=${user}&recursive=true&${query}`)).Items;
const movies = await list('includeItemTypes=Movie');
const episodes = await list('includeItemTypes=Episode&sortBy=ParentIndexNumber,IndexNumber');
const byName = name => [...movies, ...episodes].find(item => item.Name === name);

// Watch history, so Continue Watching, Next Up and Favorites have something in them
const now = Date.now();
for (const [i, [name, share]] of [['Answering Back', 0.62], ['Paper Lanterns', 0.38], ['Red Meridian', 0.81], ['The Long Quiet', 0.2]].entries()) {
    const item = byName(name);
    await api('POST', `/UserItems/${item.Id}/UserData?userId=${user}`, {
        PlaybackPositionTicks: Math.round(item.RunTimeTicks * share), Played: false, LastPlayedDate: new Date(now - i * 36e5).toISOString()
    });
}
for (const name of ['First Signal', 'Static', 'The Ice Road', 'Thaw', 'Glass Harbor', 'Deep Field']) await api('POST', `/UserPlayedItems/${byName(name).Id}?userId=${user}`);
for (const name of ['Moon Jelly', 'Vega Nine', 'Tidewater', 'Saltglass']) await api('POST', `/UserFavoriteItems/${byName(name).Id}?userId=${user}`);

const people = (await api('GET', '/Persons?limit=100')).Items;
for (const file of await readdir(PEOPLE)) {
    const person = people.find(p => p.Name === file.replace('.jpg', ''));
    if (person && !person.ImageTags?.Primary) await api('POST', `/Items/${person.Id}/Images/Primary`, (await readFile(new URL(encodeURIComponent(file), PEOPLE))).toString('base64'), 'image/jpeg');
}

await api('POST', '/System/Configuration/branding', { LoginDisclaimer: '', CustomCss: IMPORT, SplashscreenEnabled: false });
console.log(`Jellyfin ${info.Version} ready at ${BASE} (dev / dev): ${movies.length} movies, ${episodes.length} episodes, ${people.length} people`);

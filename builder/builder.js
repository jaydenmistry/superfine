// The theme builder. Options live in `values`; everything on the page is drawn from them.
// Only options that differ from the theme's own defaults (src/options.css) end up in the CSS.

const IMPORT = '@import url("https://cdn.jsdelivr.net/gh/jaydenmistry/superfine@main/superfine.css");';
const PAGES = { home: 'Home', show: 'Show', episodes: 'Episodes', library: 'Library', lyrics: 'Lyrics', login: 'Sign in' };
const DEVICES = { desktop: ['Computer', 1440, 900], phone: ['Phone', 390, 844], tv: ['TV', 1920, 1080] };
const THEMES = {
    dark: ['Black', 'Dark', '#000'],
    wmc: ['Charcoal', 'WMC', '#232528'],
    blueradiance: ['Deep blue', 'Blue Radiance', '#14204a'],
    purplehaze: ['Plum', 'Purple Haze', '#2a1746'],
    light: ['Light', 'Light', '#fff'],
    appletv: ['Silver', 'Apple TV', '#c9c9d1']
};
const ACCENTS = ['#ffffff', '#0a84ff', '#30d158', '#ffd60a', '#ff9f0a', '#ff453a', '#ff375f', '#bf5af2'];

const percent = value => `${Math.round(value * 100)}%`;
const visible = (shown = 'block') => ({ type: 'switch', on: shown, off: 'none' });

// `at` lists the preview pages where an option can be seen. Changing it moves the preview to the first of them,
// and `look` is what to scroll to there.
const GROUPS = [
    ['Look', [
        { key: '--sf-accent', label: 'Highlight color', type: 'color', value: '#ffffff', at: ['home', 'show', 'episodes', 'library'] },
        { key: '--sf-radius', label: 'Rounded corners', type: 'range', value: 12, min: 0, max: 28, step: 1, unit: 'px', at: ['home', 'library'] },
        { key: '--sf-poster-size', label: 'Poster size', type: 'range', value: 1, min: 0.7, max: 1.6, step: 0.05, show: percent, at: ['library', 'home'], not: 'tv' },
        { key: '--sf-resume-scale', label: 'Continue Watching size', type: 'range', value: 1, min: 1, max: 1.6, step: 0.05, show: percent, at: ['home'], not: 'tv' },
        { key: '--sf-page-align', label: 'Movie page text', type: 'choice', value: 'left', choices: { left: 'Left', center: 'Centered' }, at: ['show', 'episodes'], not: 'tv' },
        { key: 'glass', label: 'Nav and menus', type: 'choice', value: 'glass', choices: { glass: 'Glass', solid: 'Solid' }, at: ['show', 'home', 'episodes', 'library'], not: 'tv' },
        { key: '--sf-hover-scale', label: 'Posters lift on hover', type: 'switch', on: '1.05', off: '1', value: '1.05', at: ['home', 'library'], not: 'tv' }
    ]],
    ['Home page', [
        { key: '--sf-library-tiles', label: 'Superfine library tiles', hint: 'Turn off to use Jellyfin’s pictures or your own.', ...visible(), value: 'block', at: ['home'] },
        { key: '--sf-poster-labels', label: 'Titles under posters', ...visible(), value: 'none', at: ['home'] }
    ]],
    ['Watching', [
        { key: '--sf-spoiler-guard', label: 'Spoiler guard', hint: 'Blurs episodes you have not started until you point at them. Not on TVs from before 2024.', type: 'switch', on: 'blur(14px)', off: 'none', value: 'none', at: ['episodes'], look: '.listItem:nth-child(2)' },
        { key: '--sf-watched-opacity', label: 'Watched posters', hint: 'Not on TVs from before 2024.', type: 'range', value: 1, min: 0.2, max: 1, step: 0.05, show: value => (value >= 1 ? 'Normal' : `${percent(value)} visible`), at: ['library'] }
    ]],
    ['Music', [
        { key: '--sf-music-art', label: 'Album art behind lyrics', ...visible(), value: 'block', at: ['lyrics'], not: 'tv' }
    ]],
    ['Show', [
        { key: '--sf-syncplay-button', label: 'SyncPlay button', ...visible('inline-flex'), value: 'inline-flex', at: ['home', 'show', 'episodes', 'library'] },
        { key: '--sf-cast-button', label: 'Cast button', ...visible('inline-flex'), value: 'inline-flex', at: ['home', 'show', 'episodes', 'library'], not: 'tv' },
        { key: '--sf-favorites-link', label: 'Favorites in the top bar', ...visible('inline-flex'), value: 'inline-flex', at: ['home', 'show', 'episodes', 'library'], only: 'desktop' },
        { key: '--sf-card-buttons', label: 'Extra buttons on posters', hint: 'Watched and favorite on computers, play on phones.', ...visible('inline-flex'), value: 'none', at: ['home'], only: 'phone' },
        { key: '--sf-star-rating', label: 'Star rating', ...visible('inline-flex'), value: 'inline-flex', at: ['show', 'episodes'] },
        { key: '--sf-critic-rating', label: 'Critics’ rating', ...visible('flex'), value: 'flex' },
        { key: '--sf-ends-at', label: '“Ends at” time', ...visible(), value: 'block', at: ['episodes'], not: 'phone' },
        { key: '--sf-external-links', label: 'IMDb and other links', ...visible(), value: 'block' }
    ]]
];
const OPTIONS = GROUPS.flatMap(([, options]) => options);
const DEFAULTS = Object.fromEntries(OPTIONS.map(option => [option.key, String(option.value)]));

const $ = id => document.getElementById(id);
const make = (tag, properties = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), properties);
    node.append(...children);
    return node;
};

const saved = () => { try { return JSON.parse(localStorage.getItem('superfine-builder')) ?? {}; } catch { return {}; } };
const values = { ...DEFAULTS, ...Object.fromEntries(Object.entries(saved()).filter(([key]) => key in DEFAULTS)) };
const view = { look: '', page: 'home', device: matchMedia('(max-width: 700px)').matches ? 'phone' : 'desktop', theme: 'dark' };

/** Black or white, whichever is easier to read on this color. */
function textOn(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.32 ? '#000' : '#fff';
}

function declarations() {
    const changed = OPTIONS.filter(({ key }) => values[key] !== DEFAULTS[key]);
    return changed.flatMap(({ key, unit = '' }) => {
        if (key === 'glass') return ['--sf-glass-blur: none;', '--sf-glass-fill: var(--c-raised);', '--sf-menu-fill: var(--c-raised);'];
        if (key === '--sf-accent') return [`${key}: ${values[key]};`, `--sf-on-accent: ${textOn(values[key])};`];
        return [`${key}: ${values[key]}${unit};`];
    });
}

/* ---- Preview ---- */

const preview = $('preview');

function fit() {
    const [, width, height] = DEVICES[view.device];
    const room = $('frame').getBoundingClientRect();
    const scale = Math.min(room.width / width, room.height / height);
    Object.assign(preview.style, { width: `${width}px`, height: `${height}px`, transform: `translate(-50%, -50%) scale(${scale})`, borderRadius: `${(view.device === 'phone' ? 26 : 10) / scale}px` });
}

function dress() {
    const page = preview.contentDocument;
    if (!page?.getElementById('options')) return;
    page.documentElement.dataset.theme = view.theme;
    page.getElementById('options').textContent = `:root{${declarations().join('')}}`;
    const target = view.look && page.querySelector(view.look)?.getBoundingClientRect();
    if (target) page.defaultView.scrollBy({ top: target.top - page.defaultView.innerHeight / 2, behavior: 'instant' });
}

function load() {
    const address = `builder/preview/${view.device}-${view.page}.html`;
    if (preview.getAttribute('src') === address) return dress();
    preview.classList.add('loading');
    preview.src = address;
}

preview.addEventListener('load', () => {
    dress();
    preview.classList.remove('loading');
});
new ResizeObserver(fit).observe($('frame'));

/* ---- Page, screen and color pickers ---- */

function picker(parent, choices, field) {
    for (const [value, label] of Object.entries(choices)) {
        const button = make('button', { type: 'button', textContent: Array.isArray(label) ? label[0] : label });
        button.dataset.value = value;
        if (field === 'theme') button.prepend(make('i', { style: `background:${label[2]}` }));
        button.addEventListener('click', () => { view[field] = value; view.look = ''; draw(); });
        parent.append(button);
    }
}
picker($('pages'), PAGES, 'page');
picker($('devices'), DEVICES, 'device');
picker($('themes'), THEMES, 'theme');

/* ---- Options ---- */

function change(option, value) {
    values[option.key] = String(value);
    if (option.not === view.device || (option.only && option.only !== view.device)) view.device = option.only ?? 'desktop';
    if (option.at && !option.at.includes(view.page)) view.page = option.at[0];
    view.look = option.look ?? '';
    localStorage.setItem('superfine-builder', JSON.stringify(values));
    draw();
}

const updates = [];
function control(option) {
    const id = option.key.replace(/^-+/, '');
    const text = make('span', { className: 'text' }, make('span', { id: `${id}-label`, textContent: option.label }));
    if (option.hint) text.append(make('small', { id: `${id}-hint`, textContent: option.hint }));

    if (option.type === 'switch') {
        const input = make('input', { type: 'checkbox', id });
        input.setAttribute('role', 'switch');
        if (option.hint) input.setAttribute('aria-describedby', `${id}-hint`);
        input.addEventListener('change', () => change(option, input.checked ? option.on : option.off));
        updates.push(() => { input.checked = values[option.key] === option.on; });
        return make('label', { className: 'row' }, text, input);
    }
    if (option.type === 'range') {
        const input = make('input', { type: 'range', id, min: option.min, max: option.max, step: option.step });
        input.setAttribute('aria-labelledby', `${id}-label`);
        const output = make('output', { htmlFor: id });
        input.addEventListener('input', () => change(option, input.value));
        updates.push(() => {
            input.value = values[option.key];
            output.textContent = option.show ? option.show(Number(values[option.key])) : `${values[option.key]}${option.unit ?? ''}`;
            input.setAttribute('aria-valuetext', output.textContent);
            input.style.setProperty('--at', `${(input.value - option.min) / (option.max - option.min) * 100}%`);
        });
        return make('div', { className: 'row tall' }, text, output, input);
    }

    const group = make('div', { className: option.type === 'color' ? 'colors' : 'tabs' });
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', `${id}-label`);
    const choices = option.type === 'color' ? ACCENTS.map(color => [color, color]) : Object.entries(option.choices);
    for (const [value, label] of choices) {
        const button = make('button', { type: 'button' });
        if (option.type === 'color') {
            button.style.background = value;
            button.setAttribute('aria-label', label === '#ffffff' ? 'White (default)' : label);
        } else button.textContent = label;
        button.addEventListener('click', () => change(option, value));
        updates.push(() => button.setAttribute('aria-pressed', values[option.key] === value));
        group.append(button);
    }
    if (option.type === 'color') {
        const custom = make('input', { type: 'color' });
        custom.setAttribute('aria-label', 'Any color');
        custom.addEventListener('input', () => change(option, custom.value));
        updates.push(() => {
            custom.value = values[option.key];
            custom.classList.toggle('chosen', !ACCENTS.includes(values[option.key]));
        });
        group.append(custom);
    }
    return make('div', { className: 'row tall' }, text, group);
}
for (const [title, options] of GROUPS) $('controls').append(make('fieldset', {}, make('legend', { textContent: title }), ...options.map(control)));

const pasted = make('textarea', { id: 'import', rows: 4, spellcheck: false });
$('controls').append(make('details', {}, make('summary', { textContent: 'Already have Superfine CSS?' }), make('label', { htmlFor: 'import', textContent: 'Paste it here to carry on from it.' }), pasted));

/* ---- The finished CSS ---- */

function draw() {
    for (const update of updates) update();
    for (const [parent, field] of [['pages', 'page'], ['devices', 'device'], ['themes', 'theme']]) {
        for (const button of $(parent).children) button.setAttribute('aria-pressed', button.dataset.value === view[field]);
    }
    $('theme-note').textContent = `Everyone picks their own color in Jellyfin: Settings > Display > Theme > ${THEMES[view.theme][1]}.`;
    const lines = declarations();
    $('css').textContent = lines.length ? `${IMPORT}\n\n:root {\n${lines.map(line => `    ${line}`).join('\n')}\n}` : IMPORT;
    fit();
    load();
}

let quiet;
function say(message) {
    $('said').textContent = message;
    clearTimeout(quiet);
    quiet = setTimeout(() => { $('said').textContent = ''; }, 5000);
}

$('copy').addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText($('css').textContent);
        say('Copied. Now paste it into Dashboard > Branding.');
    } catch {
        getSelection().selectAllChildren($('css'));
        say('Your browser blocked copying. The CSS is selected, so press Ctrl+C or Cmd+C.');
    }
});
$('reset').addEventListener('click', () => {
    Object.assign(values, DEFAULTS);
    localStorage.removeItem('superfine-builder');
    draw();
    say('Back to the defaults.');
});
pasted.addEventListener('input', event => {
    const found = Object.fromEntries([...event.target.value.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--sf-[\w-]+)\s*:\s*([^;}]+)/g)].map(([, key, value]) => [key, value.trim()]));
    if (!Object.keys(found).length) return;
    Object.assign(values, DEFAULTS);
    let used = 0;
    for (const option of OPTIONS) {
        let value = found[option.key];
        if (option.key === 'glass' && found['--sf-glass-blur'] === 'none') value = 'solid';
        if (value === undefined) continue;
        if (option.type === 'range') value = Number.parseFloat(value);
        if (option.type === 'color') value = /^#[0-9a-f]{3}$/i.test(value) ? value.replace(/[0-9a-f]/gi, '$&$&').toLowerCase() : value.toLowerCase();
        const fits = option.type === 'range' ? value >= option.min && value <= option.max
            : option.type === 'color' ? /^#[0-9a-f]{6}$/.test(value)
                : option.type === 'switch' ? [option.on, option.off].includes(value) : value in option.choices;
        if (fits) { values[option.key] = String(value); used++; }
    }
    localStorage.setItem('superfine-builder', JSON.stringify(values));
    draw();
    say(`Loaded ${used} option${used === 1 ? '' : 's'}.`);
});

draw();

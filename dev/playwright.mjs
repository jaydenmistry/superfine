// Firefox and WebKit, the engine inside Safari, with the same page methods as browser.mjs.
// They need Playwright, so dev/other-browsers.sh runs this inside Playwright's own Docker image. Both get a real window on
// a virtual screen: without one, WebKit stops drawing when idle and the page never hears about resizing or scrolling.
import playwright from 'playwright-core';
import { wait } from './browser.mjs';

export async function launch(engine) {
    const browser = await playwright[engine].launch({ headless: false, firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 } });

    async function open({ width, height, scale = 1, mobile = false, userAgent, storage = {}, origin }) {
        const context = await browser.newContext({
            locale: 'en-US', viewport: { width, height }, deviceScaleFactor: scale, hasTouch: mobile, ...(userAgent && { userAgent }), ...(mobile && engine !== 'firefox' && { isMobile: true })
        });
        await context.addInitScript(([where, entries]) => {
            if (location.origin === where) for (const [key, value] of entries) localStorage.setItem(key, value);
        }, [origin, Object.entries(storage)]);
        const tab = await context.newPage();
        const problems = [];
        const loading = new Set();
        let lastActivity = Date.now();
        const settle = request => { loading.delete(request); lastActivity = Date.now(); };
        tab.on('request', request => { loading.add(request); lastActivity = Date.now(); });
        tab.on('requestfinished', settle);
        tab.on('requestfailed', settle);
        tab.on('response', response => { if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`); });
        tab.on('pageerror', error => problems.push(`script error: ${String(error).split('\n')[0]}`));

        const page = {
            tab,
            problems,
            goto: address => tab.goto(address),
            run: expression => tab.evaluate(expression),
            async until(expression, timeout = 15000) {
                const end = Date.now() + timeout;
                while (Date.now() < end) {
                    if (await tab.evaluate(`Boolean(${expression})`).catch(() => false)) return true;
                    await wait(100);
                }
                return false;
            },
            async idle(quiet = 400, timeout = 8000) {
                const end = Date.now() + timeout;
                while (Date.now() < end && (loading.size || Date.now() - lastActivity < quiet)) await wait(50);
            },
            shot: () => tab.screenshot({ timeout: 20000 }),
            move: (x, y) => tab.mouse.move(x, y),
            async hover(selector, index = 0) {
                const box = await tab.locator(selector).nth(index).boundingBox({ timeout: 1000 }).catch(() => null);
                if (box) await tab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
                return Boolean(box);
            },
            async click(selector, index = 0) {
                const box = await tab.locator(selector).nth(index).boundingBox({ timeout: 1000 }).catch(() => null);
                if (box) await tab.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
                return Boolean(box);
            },
            key: key => tab.keyboard.press(key),
            close: () => context.close()
        };
        return page;
    }
    return { open, close: () => browser.close() };
}

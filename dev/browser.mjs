// A very small Chrome DevTools Protocol client. No dependencies, and it can drive browsers as old
// as Chromium 69, which is what a 2020 Samsung TV runs.
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const wait = ms => new Promise(done => setTimeout(done, ms));

export async function launch(binary = process.env.CHROME) {
    if (!binary) throw new Error('Set CHROME to the path of a Chrome or Chromium binary');
    const profile = await mkdtemp(join(tmpdir(), 'superfine-'));
    const child = spawn(binary, [
        '--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run',
        '--autoplay-policy=no-user-gesture-required', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'
    ], { stdio: ['ignore', 'ignore', 'pipe'] });

    const port = await new Promise((resolve, reject) => {
        let log = '';
        child.stderr.on('data', chunk => {
            log += chunk;
            const match = /ws:\/\/[^:]+:(\d+)\//.exec(log);
            if (match) resolve(match[1]);
        });
        child.on('exit', code => reject(new Error(`Browser exited (${code}): ${log.slice(-400)}`)));
        setTimeout(() => reject(new Error(`Browser did not start: ${log.slice(-400)}`)), 20000);
    });

    async function open({ width, height, scale = 1, mobile = false, userAgent, storage = {}, origin }) {
        const url = `http://127.0.0.1:${port}/json/new?about:blank`;
        const response = await fetch(url, { method: 'PUT' }).then(r => (r.ok ? r : fetch(url)));
        const target = await response.json();
        const socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

        let id = 0;
        const pending = new Map();
        const problems = [];
        const loading = new Set();
        let lastActivity = Date.now();
        socket.onmessage = ({ data }) => {
            const message = JSON.parse(data);
            if (message.id) {
                const { resolve, reject } = pending.get(message.id);
                pending.delete(message.id);
                if (message.error) reject(new Error(message.error.message));
                else resolve(message.result);
            } else if (message.method.startsWith('Network.')) {
                const { requestId, response } = message.params;
                if (message.method === 'Network.requestWillBeSent') loading.add(requestId);
                if (message.method === 'Network.loadingFinished' || message.method === 'Network.loadingFailed') loading.delete(requestId);
                if (response?.status >= 400) problems.push(`${response.status} ${response.url}`);
                lastActivity = Date.now();
            } else if (message.method === 'Runtime.exceptionThrown') {
                const { exception, text } = message.params.exceptionDetails;
                problems.push(`script error: ${(exception?.description ?? text).split('\n')[0]}`);
            }
        };
        const send = (method, params = {}) => new Promise((resolve, reject) => {
            pending.set(++id, { resolve, reject });
            socket.send(JSON.stringify({ id, method, params }));
        });

        await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Network.enable')]);
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
        if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
        if (userAgent) await send('Network.setUserAgentOverride', { userAgent });
        if (origin) {
            const entries = JSON.stringify(Object.entries(storage));
            await send('Page.addScriptToEvaluateOnNewDocument', {
                source: `if (location.origin === ${JSON.stringify(origin)}) for (const [k, v] of ${entries}) localStorage.setItem(k, v);`
            });
        }

        const page = {
            send,
            problems,
            goto: address => send('Page.navigate', { url: address }),
            async run(expression) {
                const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
                if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
                return result.value;
            },
            async until(expression, timeout = 15000) {
                const end = Date.now() + timeout;
                while (Date.now() < end) {
                    if (await page.run(`Boolean(${expression})`).catch(() => false)) return true;
                    await wait(100);
                }
                return false;
            },
            /** Wait until nothing has loaded for `quiet` ms. */
            async idle(quiet = 400, timeout = 8000) {
                const end = Date.now() + timeout;
                while (Date.now() < end && (loading.size || Date.now() - lastActivity < quiet)) await wait(50);
            },
            async shot({ format = 'png', quality } = {}) {
                const { data } = await send('Page.captureScreenshot', { format, quality });
                return Buffer.from(data, 'base64');
            },
            move: (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }),
            async hover(selector, index = 0) {
                const box = await page.run(`(() => { const r = document.querySelectorAll(${JSON.stringify(selector)})[${index}]?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; })()`);
                if (box) await page.move(...box);
                return Boolean(box);
            },
            async click(selector, index = 0) {
                if (!await page.hover(selector, index)) return false;
                const [x, y] = await page.run(`(() => { const r = document.querySelectorAll(${JSON.stringify(selector)})[${index}].getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
                for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
                return true;
            },
            async key(key, code) {
                for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code });
            },
            close: () => { socket.close(); return fetch(`http://127.0.0.1:${port}/json/close/${target.id}`).catch(() => {}); }
        };
        return page;
    }

    return {
        open,
        async close() {
            child.removeAllListeners('exit');
            const gone = new Promise(done => child.once('exit', done));
            child.kill();
            await Promise.race([gone, wait(3000)]);
            await rm(profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
        }
    };
}

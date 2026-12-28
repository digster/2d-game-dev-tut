// Serves the site from disk and drives it in Chromium. External requests are stubbed,
// so results never depend on a CDN.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { ROOT } from '../helpers.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

export async function start() {
    const server = http.createServer((req, res) => {
        const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}/`;
    const browser = await chromium.launch({
        // Software WebGL, so the shader pages also run on machines without a GPU.
        args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
    });

    /** Open a page. `errors` collects anything that would show up red in the console. */
    async function open(rel, options = {}, setup) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options });
        await context.route((url) => !url.href.startsWith(base), (route) => route.fulfill({ status: 200, contentType: 'text/plain', body: '' }));
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.on('console', (message) => {
            const text = message.text();
            if (message.type() === 'error' || /GL_INVALID|too many active WebGL/i.test(text)) errors.push(text);
        });
        page.on('response', (response) => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
        page.on('dialog', (dialog) => dialog.dismiss());
        if (setup) await setup(page);
        await page.goto(base + rel, { waitUntil: 'load' });
        return { page, errors, close: () => context.close() };
    }
    return { open, browser, base, stop: async () => { await browser.close(); server.close(); } };
}

/** Run `work` over `items`, a few at a time. */
export async function pool(items, size, work) {
    const queue = [...items];
    await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await work(queue.shift()); }));
}

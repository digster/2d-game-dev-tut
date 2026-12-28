// The shared canvas runtime (shared/utils.js + shared/canvas-setup.js) and responsive layout.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { pages } from '../helpers.mjs';
import { pool, start } from './harness.mjs';

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
let site;
before(async () => { site = await start(); });
after(() => site.stop());

/** Record where a demo draws circles of one radius, as a fraction of the canvas size. */
const watchCircles = (page, id, radius) => page.evaluate(([id, radius]) => {
    const arc = CanvasRenderingContext2D.prototype.arc;
    CanvasRenderingContext2D.prototype.arc = function (x, y, r, ...rest) {
        if (this.canvas.id === id && r === radius) window.circle = [x / this.canvas.width, y / this.canvas.height];
        return arc.call(this, x, y, r, ...rest);
    };
}, [id, radius]);

test('a tap lands where the finger is, even on a shrunken high-resolution canvas', async () => {
    const { page, close } = await site.open('intermediate.html', { ...PHONE, deviceScaleFactor: 3 });
    await watchCircles(page, 'lerpDemo', 20);
    const canvas = page.locator('#lerpDemo');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    await page.touchscreen.tap(box.x + box.width * 0.75, box.y + box.height * 0.5);
    await page.waitForTimeout(200);
    const [x, y] = await page.evaluate(() => window.circle);
    assert.ok(Math.abs(x - 0.75) < 0.02 && Math.abs(y - 0.5) < 0.02, `target drawn at ${x}, ${y}`);
    await close();
});

test('demos that follow the mouse also react to a tap', async () => {
    const { page, close } = await site.open('expert.html', PHONE);
    const canvas = page.locator('#quadtreeDemo');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const moves = page.evaluate(() => new Promise((resolve) => document.getElementById('quadtreeDemo').addEventListener('pointermove', () => resolve(true), { once: true })));
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await moves, true);
    await close();
});

test('letting go outside the canvas ends the drag', async () => {
    const { page, close } = await site.open('intermediate.html');
    const canvas = page.locator('#collisionDemo');
    await canvas.scrollIntoViewIfNeeded();
    const box = await canvas.boundingBox();
    const released = page.evaluate(() => new Promise((resolve) => {
        document.getElementById('collisionDemo').addEventListener('pointerup', () => resolve(true), { once: true });
        setTimeout(() => resolve(false), 3000);
    }));
    await page.mouse.move(box.x + 50, box.y + 50);
    await page.mouse.down();
    await page.mouse.move(box.x - 60, box.y + 50, { steps: 3 });
    await page.mouse.up();
    assert.equal(await released, true);
    await close();
});

test('only demos near the screen are animated', async () => {
    const busy = [];
    await pool(pages.filter((p) => !p.endsWith('index.html')), 4, async (rel) => {
        const { page, close } = await site.open(rel, {}, (p) => p.addInitScript(() => {
            const request = window.requestAnimationFrame;
            window.frames_ = 0;
            window.requestAnimationFrame = (callback) => request((now) => { window.frames_++; callback(now); });
        }));
        await page.waitForTimeout(250);
        // At the top of a page at most one or two demos are close enough to run.
        const perFrame = await page.evaluate(() => new Promise((resolve) => {
            let frames = 0;
            window.frames_ = 0;
            (function count() { if (++frames > 12) resolve(window.frames_ / frames); else window.requestAnimationFrame(count); })();
        }));
        if (perFrame > 3.5) busy.push(`${rel}: ${perFrame.toFixed(1)} callbacks per frame`);
        await close();
    });
    assert.deepEqual(busy, []);
});

test('Fundamentals demos run at the same speed on 60 Hz and 144 Hz screens', async () => {
    // A fake clock plays 1.5 seconds at each refresh rate, then the pictures are compared.
    const play = async (rel, hz) => {
        const { page, close } = await site.open(rel, {}, (p) => p.addInitScript(() => {
            let now = 0, seed = 1;
            let queue = new Map(), id = 0;
            Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
            performance.now = () => now;
            Date.now = () => 1.7e12 + now;
            window.requestAnimationFrame = (callback) => { queue.set(++id, callback); return id; };
            window.cancelAnimationFrame = (handle) => queue.delete(handle);
            window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
            window.play = (ms, hz) => {
                for (let i = 0, n = Math.round(ms / 1000 * hz); i < n; i++) {
                    now += 1000 / hz;
                    const batch = [...queue.values()];
                    queue = new Map();
                    for (const callback of batch) callback(now);
                }
            };
            window.pictures = () => [...document.querySelectorAll('canvas')].map((canvas) => {
                const small = Object.assign(document.createElement('canvas'), { width: 80, height: 50 }), ctx = small.getContext('2d');
                ctx.drawImage(canvas, 0, 0, 80, 50);
                const { data } = ctx.getImageData(0, 0, 80, 50);
                return { id: canvas.id, pixels: Array.from({ length: 4000 }, (_, i) => data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) };
            });
        }));
        const result = await page.evaluate((hz) => { const first = window.pictures(); window.play(1500, hz); return { first, last: window.pictures() }; }, hz);
        await close();
        return result;
    };
    const difference = (a, b) => a.pixels.filter((v, i) => Math.abs(v - b.pixels[i]) > 60).length / 40;     // percent
    const wrong = [];
    let moving = 0;
    await pool(['beginner', 'intermediate', 'advanced', 'expert', 'simulation', 'simulation-v2'].map((n) => `${n}.html`), 3, async (rel) => {
        const [slow, fast] = [await play(rel, 60), await play(rel, 144)];
        slow.last.forEach((picture, i) => {
            const moved = difference(slow.first[i], picture), mismatch = difference(picture, fast.last[i]);
            if (moved < 0.5) return;
            moving++;
            // One frame of difference is unavoidable; running 2.4x too fast is not.
            if (mismatch > Math.max(1, moved * 0.6)) wrong.push(`${rel}#${picture.id}: moved ${moved.toFixed(1)}%, differs ${mismatch.toFixed(1)}%`);
        });
    });
    assert.deepEqual(wrong, []);
    assert.ok(moving >= 8, `only ${moving} demos moved`);
});

test('canvases are sharp at 2x without changing their layout or coordinates', async () => {
    const sizes = async (deviceScaleFactor) => {
        const { page, close } = await site.open('beginner.html', { deviceScaleFactor });
        const result = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((canvas) => ({
            id: canvas.id, logical: [canvas.width, canvas.height], shown: [canvas.offsetWidth, canvas.offsetHeight],
            real: Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width').get.call(canvas),
        })));
        await close();
        return result;
    };
    const [normal, sharp] = [await sizes(1), await sizes(2)];
    normal.forEach((canvas, i) => {
        assert.deepEqual(sharp[i].logical, canvas.logical, canvas.id);
        assert.deepEqual(sharp[i].shown, canvas.shown, canvas.id);
        assert.equal(sharp[i].real, canvas.real * 2, canvas.id);
    });
});

test('no page scrolls sideways on a phone, tablet or laptop', async () => {
    const overflowing = [];
    await pool(pages, 4, async (rel) => {
        const { page, close } = await site.open(rel);
        for (const width of [390, 820, 1280]) {
            await page.setViewportSize({ width, height: 900 });
            const extra = await page.evaluate(() => {
                const limit = document.documentElement.clientWidth;
                if (document.documentElement.scrollWidth <= limit) return null;
                const widest = [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > limit + 1 && !el.closest('pre, svg'));
                return `${document.documentElement.scrollWidth}px: ` + widest.slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${el.className}#${el.id}`).join(' ');
            });
            if (extra) overflowing.push(`${rel} at ${width}px -> ${extra}`);
        }
        await close();
    });
    assert.deepEqual(overflowing, []);
});

test('keyboard demos get on-screen keys on touch devices, and only there', async () => {
    const { page, close } = await site.open('platformer/beginner.html', PHONE);
    const canvas = page.locator('#pfJumpCanvas');
    await canvas.scrollIntoViewIfNeeded();
    assert.equal(await page.locator('.touch-keys').isVisible(), false, 'hidden until a demo is tapped');
    await canvas.tap();
    const keys = page.evaluate(() => new Promise((resolve) => {
        const seen = [];
        for (const type of ['keydown', 'keyup']) window.addEventListener(type, (e) => { seen.push(`${type} ${e.code}`); if (seen.length === 2) resolve(seen); });
    }));
    await page.locator('.touch-key', { hasText: 'Jump' }).tap();
    assert.deepEqual(await keys, ['keydown Space', 'keyup Space']);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.locator('.touch-keys').waitFor({ state: 'hidden' });
    await close();

    const desktop = await site.open('platformer/beginner.html');
    assert.equal(await desktop.page.locator('.touch-keys').count(), 0);
    await desktop.close();
});

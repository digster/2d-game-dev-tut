// Every page: loads clean, and stays clean while every control and canvas is used.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { pages } from '../helpers.mjs';
import { pool, start } from './harness.mjs';

let site;
before(async () => { site = await start(); });
after(() => site.stop());

test('no console errors while using every control on every page', async () => {
    const failures = [];
    await pool(pages, 4, async (rel) => {
        const { page, errors, close } = await site.open(rel);
        await page.evaluate(async () => {
            const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
            const fire = (el, type, init = {}) => el.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, ...init }));
            for (const canvas of document.querySelectorAll('canvas')) {
                canvas.scrollIntoView({ block: 'center', behavior: 'instant' });
                await pause(25);
                const r = canvas.getBoundingClientRect();
                for (const [x, y] of [[0.5, 0.5], [0.7, 0.6]]) {
                    const at = { clientX: r.left + r.width * x, clientY: r.top + r.height * y };
                    for (const type of ['pointermove', 'mousemove', 'pointerdown', 'mousedown', 'pointermove', 'mousemove', 'pointerup', 'mouseup', 'click']) fire(canvas, type, at);
                }
            }
            for (const button of document.querySelectorAll('button:not(.export-demo-btn):not(.code-tab):not(.scroll-to-top)')) { button.click(); await pause(2); }
            for (const input of document.querySelectorAll('input[type=range]')) {
                for (const value of [input.min, input.max]) { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }
            }
            for (const input of document.querySelectorAll('input[type=checkbox], input[type=radio]')) input.click();
            for (const select of document.querySelectorAll('select')) {
                for (const option of select.options) { select.value = option.value; select.dispatchEvent(new Event('change', { bubbles: true })); }
            }
        });
        for (const key of ['ArrowRight', 'ArrowUp', 'Space', 'KeyD', 'KeyZ']) await page.keyboard.press(key);
        await page.waitForTimeout(150);
        const garbage = await page.evaluate(() => [...document.querySelectorAll('.info-display, output, td, strong')]
            .filter((el) => !el.closest('pre') && /\b(NaN|undefined|Infinity)\b/.test(el.textContent))
            .map((el) => `${el.id || el.tagName}: ${el.textContent.trim().slice(0, 80)}`));
        // setPointerCapture rejects the synthetic pointer id used above; real pointers are unaffected.
        const real = [...new Set(errors)].filter((e) => !/setPointerCapture|releasePointerCapture/.test(e));
        if (real.length || garbage.length) failures.push({ rel, real, garbage });
        await close();
    });
    assert.deepEqual(failures, []);
});

test('live lesson demos show the corrected behaviour', async (t) => {
    await t.test('cross product: target on the screen-right says TURN RIGHT', async () => {
        const { page, close } = await site.open('beginner.html');
        await page.evaluate(() => {
            window.turns = [];
            const draw = CanvasRenderingContext2D.prototype.fillText;
            CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) { if (/TURN/.test(text)) window.turns.push(text); return draw.call(this, text, ...rest); };
            document.getElementById('btnCrossDemo').click();
        });
        const canvas = page.locator('#advancedVectorDemo');
        await canvas.scrollIntoViewIfNeeded();
        const box = await canvas.boundingBox();
        for (const [dy, expected] of [[0.8, /RIGHT/], [0.2, /LEFT/]]) {
            await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * dy);
            await page.waitForTimeout(120);
            assert.match(await page.evaluate(() => window.turns.at(-1)), expected);
        }
        await close();
    });
    await t.test('terrain demo: New Seed redraws the terrain', async () => {
        const { page, close } = await site.open('expert.html');
        const changed = await page.evaluate(async () => {
            const canvas = document.getElementById('noiseDemo'), before = canvas.toDataURL();
            document.getElementById('btnNewNoiseSeed').click();
            await new Promise((resolve) => setTimeout(resolve, 200));
            return canvas.toDataURL() !== before;
        });
        assert.ok(changed);
        await close();
    });
});

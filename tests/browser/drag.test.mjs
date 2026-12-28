// Drags keep working outside the canvas, so every demo must cope with out-of-range positions.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { pages } from '../helpers.mjs';
import { pool, start } from './harness.mjs';

let site;
before(async () => { site = await start(); });
after(() => site.stop());

test('dragging out of any canvas, in every tool mode, causes no errors', async () => {
    const failures = [];
    const lessons = pages.filter((p) => !p.endsWith('index.html') && !p.startsWith('shaders/'));
    await pool(lessons, 5, async (rel) => {
        const { page, errors, close } = await site.open(rel, { viewport: { width: 1280, height: 900 } });
        const ids = await page.evaluate(() => [...document.querySelectorAll('canvas')].map((c) => c.id));
        const drag = async (id, side) => {
            const box = await page.evaluate((id) => {
                const c = document.getElementById(id);
                c.scrollIntoView({ block: 'center', behavior: 'instant' });
                const r = c.getBoundingClientRect();
                return r.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
            }, id);
            if (!box) return;
            await page.mouse.move(box.x + box.w / 2, box.y + box.h / 2);
            await page.mouse.down();
            if (side === 'corner') await page.mouse.move(box.x - 25, box.y - 25);
            else await page.mouse.move(box.x + box.w + 25, box.y + box.h + 25);
            await page.mouse.up();
        };
        for (const id of ids) { await drag(id, 'corner'); await drag(id, 'far'); }
        // Again with each drawing tool selected (walls, obstacles, paint, erase, ...).
        const tools = await page.evaluate(() => [...document.querySelectorAll('.controls button')]
            .filter((b) => /draw|wall|obstacle|paint|erase|place|barrier|mode|ignite|cut/i.test(b.textContent)).map((b) => b.id).filter(Boolean));
        for (const tool of tools) {
            const id = await page.evaluate((tool) => {
                const button = document.getElementById(tool);
                button.click();
                return [...document.querySelectorAll('canvas')].filter((c) => c.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).at(-1)?.id;
            }, tool);
            if (id) { await drag(id, 'corner'); await drag(id, 'far'); }
        }
        if (errors.length) failures.push(`${rel}: ${[...new Set(errors)].join(' | ')}`);
        await close();
    });
    assert.deepEqual(failures, []);
});

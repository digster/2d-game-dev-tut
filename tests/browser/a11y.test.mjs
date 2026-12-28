// Accessibility: automated axe-core rules on every page, limited to serious and critical findings.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pages } from '../helpers.mjs';
import { pool, start } from './harness.mjs';

const axe = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
let site;
before(async () => { site = await start(); });
after(() => site.stop());

test('no serious or critical accessibility violations', async () => {
    const found = {};
    await pool(pages, 4, async (rel) => {
        const { page, close } = await site.open(rel);
        // Unfold everything, and stop colour transitions from being measured half-way.
        await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
        await page.evaluate(axe);
        const violations = await page.evaluate(() => axe.run(document, { resultTypes: ['violations'] }).then((r) => r.violations
            .filter((v) => ['serious', 'critical'].includes(v.impact) || v.id === 'landmark-one-main')
            .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => `${n.html.slice(0, 110)} ${n.any[0]?.message?.match(/contrast of [\d.]+/)?.[0] ?? ''}`) }))));
        for (const v of violations) (found[v.id] ??= []).push(...v.nodes.map((n) => `${rel}: ${n}`));
        await close();
    });
    const summary = Object.entries(found).map(([id, nodes]) => `${id} x${nodes.length}\n    ${nodes.slice(0, Number(process.env.A11Y_SHOW ?? 6)).join('\n    ')}`);
    assert.equal(summary.join('\n'), '');
});

test('every demo canvas has its own label', async () => {
    const { page, close } = await site.open('index.html');
    const missing = [];
    for (const rel of pages) {
        await page.goto(site.base + rel, { waitUntil: 'domcontentloaded' });
        missing.push(...await page.evaluate((rel) => {
            const labels = [...document.querySelectorAll('canvas')].map((c) => [c.id, c.getAttribute('aria-label')]);
            return labels.filter(([, label], i) => !label || labels.findIndex(([, other]) => other === label) !== i).map(([id, label]) => `${rel}#${id}: ${label}`);
        }, rel));
    }
    assert.deepEqual(missing, []);
    await close();
});

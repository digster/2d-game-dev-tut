// Runs every "📋 Export" as the standalone file a learner would get.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { pages, read } from '../helpers.mjs';
import { pool, start } from './harness.mjs';

const exporting = pages.filter((page) => read(page).includes('data-demo-id='));
let site, sucrase;
before(async () => {
    site = await start();
    // The real exports import Sucrase from a CDN; serve the same package locally instead.
    const bundle = await build({ stdin: { contents: "export { transform } from 'sucrase';", resolveDir: import.meta.dirname }, bundle: true, format: 'esm', write: false });
    sucrase = bundle.outputFiles[0].text;
});
after(() => site.stop());

test('every JS and TS export runs without errors', async () => {
    const failures = [];
    let count = 0;
    await pool(exporting, 4, async (rel) => {
        const { page, close } = await site.open(rel);
        const demos = await page.evaluate(() => [...document.querySelectorAll('details[data-demo-id]')].flatMap((details) => {
            const deps = (details.dataset.deps || '').split(',').filter(Boolean);
            return ['js', 'ts'].map((lang) => ({ id: details.dataset.demoId, wanted: lang, ...generateStandaloneHTML(details.dataset.demoId, deps, lang) }));
        }));
        const context = page.context();
        await context.route('https://esm.sh/**', (route) => route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: sucrase }));
        let current = '';
        await context.route('https://export.test/', (route) => route.fulfill({ contentType: 'text/html', body: current }));
        const tab = await context.newPage();
        const errors = [];
        tab.on('pageerror', (error) => errors.push(error.message));
        tab.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
        for (const demo of demos) {
            if (!demo.html) { failures.push(`${rel} ${demo.id}: nothing to export`); continue; }
            if (demo.lang !== demo.wanted) continue;        // no TS version: same file as the JS one
            count++;
            errors.length = 0;
            // A real navigation, so each file starts with a clean global scope.
            current = demo.html;
            await tab.goto('https://export.test/');
            // Generous limit: compiling is quick, but a busy CI machine can stall a tab for seconds.
            if (demo.lang === 'ts') await tab.waitForFunction(() => window.exportReady, null, { timeout: 30000, polling: 50 }).catch(() => errors.push('TypeScript loader never finished'));
            await tab.evaluate(() => { for (const button of document.querySelectorAll('button')) button.click(); });
            await tab.waitForTimeout(30);
            if (errors.length) failures.push(`${rel} ${demo.id} (${demo.lang}): ${errors[0]}`);
        }
        await close();
    });
    assert.deepEqual(failures, []);
    assert.ok(count > 300, `only ${count} exports were tested`);
});

test('the export button reports the language it really copied', async () => {
    const { page, close } = await site.open('intermediate.html');
    await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copied = text; }; });
    const block = page.locator('.export-wrapper').first();
    await block.locator('summary').click();
    await block.locator('.code-tab[data-lang=ts]').first().click();
    await block.locator('.export-demo-btn').click();
    assert.match(await block.locator('.export-demo-btn').textContent(), /JS, no TS version/);
    assert.match(await page.evaluate(() => window.copied), /<canvas id="lerpDemo"/);
    assert.equal(await block.locator('details').evaluate((d) => d.open), true, 'exporting does not fold the block');
    await close();
});

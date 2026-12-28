// Export data: generated files are current, and every export button has data behind it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, pages, read, sandbox } from './helpers.mjs';

test('generated bundles match the live demos (fix with: npm run build)', () => {
    const run = spawnSync('node', ['tools/build-bundles.mjs', '--check'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
});

test('every exportable demo and dependency is registered', () => {
    const problems = [];
    for (const page of pages) {
        const html = read(page).replace(/<!--[\s\S]*?-->/g, '');
        const demos = [...html.matchAll(/<details[^>]*data-demo-id="([^"]+)"([^>]*)>/g)];
        if (!demos.length) continue;
        const scripts = [...html.matchAll(/<script src="([^"]*bundles-[^"]+\.js)"/g)].map((m) => read(path.posix.join(path.posix.dirname(page), m[1])));
        const run = sandbox('var DEMO_CODE_TS = {};', ...scripts);
        const [html_, code, deps] = ['DEMO_HTML', 'DEMO_CODE', 'DEPENDENCY_BUNDLES'].map((name) => run(name));
        for (const [, id, attributes] of demos) {
            if (!html_[id] || !code[id]) { problems.push(`${page}: ${id} has no bundle`); continue; }
            const wanted = html_[id].deps ?? (attributes.match(/data-deps="([^"]*)"/)?.[1] ?? '').split(',').filter(Boolean);
            for (const dep of wanted) if (!deps[dep]) problems.push(`${page}: ${id} needs unknown dependency "${dep}"`);
        }
    }
    assert.deepEqual(problems, []);
});

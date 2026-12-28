// Structural checks on the HTML: things a browser silently tolerates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { ROOT, files, pages, read, snippets } from './helpers.mjs';

// Strip parts whose text can look like markup.
const markup = (page) => read(page)
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/<script\b([^>]*)>[\s\S]*?<\/script>/g, '<script$1></script>')
    .replace(/<style>[\s\S]*?<\/style>/g, '');
const idsOf = (page) => [...markup(page).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

test('every internal link and anchor resolves', () => {
    const broken = [];
    for (const page of pages) {
        for (const [, href] of markup(page).matchAll(/<(?:a|link)\b[^>]*\shref="([^"]+)"/g)) {
            if (/^(https?:|mailto:|data:)/.test(href)) continue;
            const [file, anchor] = href.split('#');
            const target = file ? path.posix.join(path.posix.dirname(page), file) : page;
            if (!fs.existsSync(path.join(ROOT, target))) broken.push(`${page}: ${href} (no such file)`);
            else if (anchor && !idsOf(target).includes(anchor)) broken.push(`${page}: ${href} (no such section)`);
        }
        for (const [, src] of markup(page).matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)) {
            if (!/^https?:/.test(src) && !fs.existsSync(path.join(ROOT, path.posix.dirname(page), src.split('?')[0]))) broken.push(`${page}: script ${src}`);
        }
    }
    assert.deepEqual(broken, []);
});

test('every demo a script draws has its canvas on the page', () => {
    // Demos quietly skip themselves when their canvas is missing, so a forgotten one is invisible.
    const hidden = [];
    for (const page of pages) {
        const ids = new Set(idsOf(page));
        for (const [, src] of markup(page).matchAll(/<script\b[^>]*\ssrc="([\w-]+-demos\.js)/g)) {
            for (const [, name, id] of read(path.posix.join(path.posix.dirname(page), src)).matchAll(/const (\w*[cC]anvas) = document\.getElementById\('([^']+)'\)/g)) {
                if (!ids.has(id)) hidden.push(`${page}: ${name} looks for #${id}`);
            }
        }
    }
    assert.deepEqual(hidden, []);
});

test('ids are unique within each page', () => {
    const duplicates = pages.flatMap((page) => {
        const ids = idsOf(page);
        return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].map((id) => `${page}#${id}`);
    });
    assert.deepEqual(duplicates, []);
});

test('block elements are balanced', () => {
    const problems = [];
    for (const page of pages) {
        const html = markup(page);
        for (const tag of ['div', 'main', 'nav', 'ul', 'ol', 'li', 'p', 'details', 'table', 'pre', 'code', 'button']) {
            const open = (html.match(new RegExp(`<${tag}(\\s|>)`, 'g')) ?? []).length;
            const close = (html.match(new RegExp(`</${tag}>`, 'g')) ?? []).length;
            if (open !== close) problems.push(`${page}: <${tag}> opened ${open}, closed ${close}`);
        }
    }
    assert.deepEqual(problems, []);
});

test('all JavaScript files parse', () => {
    for (const file of files('.js')) {
        const source = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest);
        assert.deepEqual(source.parseDiagnostics.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ')), [], file);
    }
});

test('GLSL snippets are labelled as GLSL, and displayed code has no escaped backticks', () => {
    const wrong = [];
    for (const page of pages) {
        for (const s of snippets(page)) {
            if (s.code.includes('\\`') || s.code.includes('\\${')) wrong.push(`${s.where}: escaped template literal`);
            if (s.lang === 'glsl') continue;
            const source = ts.createSourceFile('x.ts', s.code, ts.ScriptTarget.Latest);
            const looksLikeGlsl = /^\s*(precision|uniform|varying|attribute|(void|float|vec[234]|mat[234]|int) \w+ ?[(=])/m.test(s.code);
            if (looksLikeGlsl && source.parseDiagnostics.length && !/`/.test(s.code)) wrong.push(`${s.where}: GLSL shown as ${s.lang}`);
        }
    }
    assert.deepEqual(wrong, []);
});

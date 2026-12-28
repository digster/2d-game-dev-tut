// Shared helpers for the test suite.
//
// The site keeps several copies of most demos: the live `*-demos.js`, the JS and TS
// snippets shown on the page, and the export bundles. A fix that reaches only one copy
// is the most common bug here, so these helpers collect EVERY copy of a named class or
// function and let a test assert the same behaviour on all of them.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** Every file with the given extension, relative to the repo root (skips tooling folders). */
export function files(ext, dir = '') {
    return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
        const rel = path.posix.join(dir, entry.name);
        if (entry.isDirectory()) {
            return ['node_modules', '.git', 'tests', 'tools'].includes(entry.name) ? [] : files(ext, rel);
        }
        return entry.name.endsWith(ext) ? [rel] : [];
    });
}

// example.html is the original inspiration file: unlinked and known to be buggy.
export const pages = files('.html').filter((p) => p !== 'example.html').sort();
export const FUNDAMENTALS = ['beginner', 'intermediate', 'advanced', 'expert', 'simulation', 'simulation-v2'];

const decode = (html) => html
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** Code snippets displayed on a page: [{ lang, code, where }]. */
export function snippets(page) {
    const html = read(page);
    return [...html.matchAll(/<code class="language-(\w+)"[^>]*>([\s\S]*?)<\/code>/g)].map((m) => ({
        lang: m[1],
        code: decode(m[2]),
        where: `${page}:${html.slice(0, m.index).split('\n').length}`,
    }));
}

export const stripTypes = (code) => ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.None, removeComments: false },
}).outputText.replace(/^export \{\};\s*$/m, '');

/** The snippet as runnable JavaScript, whichever language it is shown in. */
export const asJs = (s) => (s.lang === 'typescript' ? stripTypes(s.code) : s.code);

/** Run a classic script in a sandbox and return an evaluator for further expressions. */
export function sandbox(...sources) {
    const context = { console, Math, performance };
    context.window = context;
    vm.createContext(context);
    for (const source of sources) vm.runInContext(source, context);
    return (expression) => vm.runInContext(expression, context, { timeout: 5000 });
}

export const utils = read('shared/utils.js');

/** All Fundamentals sources, as [{ where, code }] with TypeScript already stripped. */
export function fundamentalsSources() {
    const out = [];
    for (const name of FUNDAMENTALS) {
        const page = `${name}.html`;
        for (const s of snippets(page)) {
            if (s.lang === 'javascript' || s.lang === 'typescript') out.push({ where: `${s.where} (${s.lang})`, code: asJs(s) });
        }
        for (const m of read(page).matchAll(/<script>([\s\S]*?)<\/script>/g)) out.push({ where: `${page} inline script`, code: m[1] });
        if (fs.existsSync(path.join(ROOT, `${name}-demos.js`))) out.push({ where: `${name}-demos.js`, code: read(`${name}-demos.js`) });
    }
    const evaluate = sandbox(read('shared/dependency-bundles.js'), read('shared/demo-bundles.js'));
    for (const [id, code] of Object.entries(evaluate('DEPENDENCY_BUNDLES'))) out.push({ where: `dependency-bundles.js ${id}`, code });
    for (const [id, code] of Object.entries(evaluate('DEMO_CODE'))) out.push({ where: `demo-bundles.js ${id}`, code });
    out.push({ where: 'shared/utils.js', code: utils });
    return out;
}

/** Source text of every class/function called `name` declared anywhere in `code`. */
export function declarations(code, name) {
    const file = ts.createSourceFile('x.js', code, ts.ScriptTarget.Latest, true);
    const found = [];
    (function visit(node) {
        if ((ts.isClassDeclaration(node) || ts.isFunctionDeclaration(node)) && node.name?.text === name) found.push(node.getText(file));
        ts.forEachChild(node, visit);
    })(file);
    return found;
}

let cache;
/** Every copy of a Fundamentals class/function: [{ where, code }]. */
export function copiesOf(name) {
    cache ??= fundamentalsSources();
    return cache.flatMap(({ where, code }) => declarations(code, name).map((text) => ({ where, code: text })));
}

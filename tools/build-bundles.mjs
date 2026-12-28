#!/usr/bin/env node
// Generates the "📋 Export" bundles for the Fundamentals pages.
//
//   node tools/build-bundles.mjs           write bundles-<page>.js
//   node tools/build-bundles.mjs --check   exit 1 if any file is out of date (used by the tests)
//
// Why: exports used to be hand-kept copies of the live demos, and fixes regularly reached one
// copy but not the other. Now the live demo is the only source. For each demo this script takes
//   - the demo's own code      from <page>-demos.js (or the page's inline script)
//   - its canvas and controls  from <page>.html
//   - the helpers it calls     from shared/utils.js, including what those helpers call
//
// The generated files are committed, so the site itself still needs no build step.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

// data-demo-id on the page -> [canvas id, title of the exported file]
const DEMOS = {
    beginner: {
        vectorBasics: ['vectorBasics', 'Vector Basics Demo'],
        vectorPlayground: ['vectorPlayground', 'Vector Playground Demo'],
        normalize: ['normalizeDemo', 'Vector Normalization Demo'],
        dotProduct: ['dotProductDemo', 'Dot Product Demo'],
        advancedVector: ['advancedVectorDemo', 'Advanced Vector Operations Demo'],
        trig: ['trigDemo', 'Trigonometry Demo'],
        advancedTrig: ['advancedTrigDemo', 'Advanced Trigonometry Demo'],
        easing: ['easingDemo', 'Easing Functions Demo'],
        game: ['gameDemo', 'Simple Game Demo'],
        homingMissile: ['homingMissileDemo', 'Homing Missile Demo'],
        health: ['healthDemo', 'Health System Demo'],
        scoring: ['scoringDemo', 'Score & Combo Demo'],
        inventory: ['inventoryDemo', 'Inventory Demo'],
        cooldown: ['timerDemo', 'Ability Cooldown Demo'],
        powerups: ['powerupDemo', 'Power-up Demo'],
        matrix: ['matrixDemo', 'Matrix Transformations Demo'],
    },
    intermediate: {
        lerp: ['lerpDemo', 'Linear Interpolation (Lerp) Demo'],
        physics: ['physicsDemo', 'Physics Simulation Demo'],
        spaceship: ['spaceshipDemo', 'Spaceship Controller Demo'],
        spring: ['springDemo', 'Spring Physics Demo'],
        verlet: ['verletDemo', 'Verlet Physics Demo'],
        procedural: ['proceduralDemo', 'Procedural Animation Demo'],
        wave: ['waveDemo', 'Wave Simulation Demo'],
        friction: ['frictionDemo', 'Friction Demo'],
        collision: ['collisionDemo', 'Collision Detection Demo'],
        reflection: ['reflectionDemo', 'Bouncing & Reflection Demo'],
        raycasting: ['raycastDemo', 'Raycasting Demo'],
        particles: ['particleDemo', 'Particle System Demo'],
        advancedParticles: ['advancedParticlesDemo', 'Advanced Particle Effects Demo'],
    },
    advanced: {
        steering: ['steeringDemo', 'Steering Behaviors Demo'],
        quaternion: ['quaternionDemo', 'Quaternion Rotation Demo'],
        bezier: ['bezierDemo', 'Bézier Curves Demo'],
        astar: ['astarDemo', 'A* Pathfinding Demo'],
        flowField: ['flowFieldDemo', 'Flow Field Demo'],
        state: ['stateDemo', 'State Machine Demo'],
        behaviorTree: ['behaviorTreeDemo', 'Behavior Tree Demo'],
        ik: ['ikDemo', 'Inverse Kinematics Demo'],
        shadow: ['shadowDemo', 'Raycasting Shadows Demo'],
        spatialHash: ['spatialHashDemo', 'Spatial Hash Demo'],
    },
    expert: {
        quadtree: ['quadtreeDemo', 'QuadTree Spatial Partitioning Demo'],
        pooling: ['poolingDemo', 'Object Pooling Demo'],
        noise: ['procgenDemo', 'Noise Functions Demo'],
        procgen: ['noiseDemo', 'Perlin Noise Terrain Demo'],
        tilemap: ['tilemapDemo', 'Tilemap Editor Demo'],
        ecs: ['ecsDemo', 'Entity Component System Demo'],
        sound: ['soundDemo', 'Sound Propagation Demo'],
        network: ['networkDemo', 'Network Interpolation Demo'],
    },
    simulation: {
        fluid: ['fluidDemo', 'Fluid Simulation Demo'],
        buoyancy: ['buoyancyDemo', 'Buoyancy Simulation Demo'],
        risingWater: ['risingWaterDemo', 'Rising Water Challenge Demo'],
        sph: ['sphDemo', 'SPH Water Particles Demo'],
        flowPuzzle: ['flowPuzzleDemo', 'Water Flow Puzzle Demo'],
        wind: ['windCanvas', 'Wind Field Simulation Demo'],
        terrain: ['terrainCanvas', 'Destructible Terrain Demo'],
        thermal: ['thermalCanvas', 'Fire Spread Simulation Demo'],
    },
    'simulation-v2': {
        doublePendulum: ['pendulumCanvas', 'Double Pendulum (Chaos Theory)'],
        rigidBody: ['rigidCanvas', 'Rigid Body Physics'],
        cloth: ['clothCanvas', 'Cloth Simulation'],
        sphWaterV2: ['sphCanvas', 'SPH Water Simulation v2'],
        perlinWind: ['windCanvas', 'Perlin Noise Wind Field'],
        heatDiffusion: ['heatCanvas', 'Heat Diffusion Simulation'],
    },
};

const parse = (code) => ts.createSourceFile('x.js', code, ts.ScriptTarget.Latest, true);
const walk = (node, visit) => { visit(node); ts.forEachChild(node, (child) => walk(child, visit)); };

/** Remove the common leading indentation (the first line is already trimmed by the parser). */
function dedent(text) {
    const lines = text.split('\n');
    const indents = lines.slice(1).filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length);
    const cut = indents.length ? Math.min(...indents) : 0;
    return lines.map((l, i) => (i === 0 ? l.trimStart() : l.slice(cut))).join('\n').trim();
}

/** Names a piece of code declares anywhere, and names it uses as plain identifiers. */
function names(root) {
    const declared = new Set(), used = new Set();
    walk(root, (node) => {
        if (!ts.isIdentifier(node)) return;
        const parent = node.parent;
        const isPropertyName = (ts.isPropertyAccessExpression(parent) && parent.name === node)
            || ((ts.isPropertyAssignment(parent) || ts.isMethodDeclaration(parent) || ts.isPropertyDeclaration(parent)
                || ts.isGetAccessor(parent) || ts.isSetAccessor(parent)) && parent.name === node);
        if (isPropertyName) return;
        (parent.name === node ? declared : used).add(node.text);
    });
    return { declared, used };
}

/** shared/utils.js split into { name -> { text, needs } }, keeping each doc comment. */
function loadHelpers() {
    const file = parse(read('shared/utils.js'));
    const helpers = new Map();
    for (const node of file.statements) {
        if (ts.isClassDeclaration(node) || ts.isFunctionDeclaration(node)) {
            const doc = ts.getJSDocCommentsAndTags(node).filter(ts.isJSDoc).at(-1);
            helpers.set(node.name.text, { text: file.text.slice(doc ? doc.pos : node.getStart(file), node.end), ...names(node) });
        } else if (ts.isVariableStatement(node)) {
            for (const d of node.declarationList.declarations) helpers.set(d.name.text, { text: node.getText(file), ...names(node) });
        }
    }
    for (const [name, helper] of helpers) helper.needs = [...helper.used].filter((n) => n !== name && helpers.has(n) && !helper.declared.has(n));
    return helpers;
}
const helpers = loadHelpers();

/** Helper names in an order where everything is defined before it is needed. */
function withRequirements(wanted) {
    const ordered = [], seen = new Set();
    const visit = (name) => { if (!seen.has(name)) { seen.add(name); helpers.get(name).needs.forEach(visit); ordered.push(name); } };
    [...helpers.keys()].filter((name) => wanted.has(name)).forEach(visit);
    return ordered;
}

/** The statements that make up one demo. */
function demoCode(page, canvasId) {
    const script = fs.existsSync(path.join(ROOT, `${page}-demos.js`))
        ? read(`${page}-demos.js`)
        : [...read(`${page}.html`).matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1];
    const file = parse(script);
    const looksUp = (node) => node.getText(file).includes(`getElementById('${canvasId}')`);
    const index = file.statements.findIndex(looksUp);
    if (index < 0) throw new Error(`${page}: no code looks up #${canvasId}`);
    const statement = file.statements[index];
    const inner = (block) => dedent(file.text.slice(block.statements[0].getFullStart(), block.statements.at(-1).end).replace(/^\n+/, ''));

    // Shape 1: const xCanvas = document.getElementById('x');  if (xCanvas) { ...demo... }
    if (ts.isVariableStatement(statement)) {
        const next = file.statements[index + 1];
        if (!ts.isIfStatement(next)) throw new Error(`${page}: expected "if (canvas) { ... }" after the lookup of #${canvasId}`);
        return `${statement.getText(file)}\n${inner(next.thenStatement)}`;
    }
    // Shape 2: (function () { ...demo... })();
    let body;
    walk(statement, (node) => { if (!body && (ts.isFunctionExpression(node) || ts.isArrowFunction(node))) body = node.body; });
    return inner(body);
}

/** The canvas tag, plus the control and info blocks that directly follow it on the page. */
function demoMarkup(page, canvasId) {
    const html = read(`${page}.html`);
    const canvas = html.match(new RegExp(`<canvas id="${canvasId}"[^>]*></canvas>`));
    if (!canvas) throw new Error(`${page}: no <canvas id="${canvasId}">`);
    let at = canvas.index + canvas[0].length;
    const blocks = [];
    for (;;) {
        const gap = html.slice(at).match(/^(?:\s|<\/div>|<!--[\s\S]*?-->)*/)[0].length;
        const open = html.slice(at + gap).match(/^<div\b[^>]*class="(?:controls|info-display)"[^>]*>/);
        if (!open) break;
        const start = at + gap;
        const tags = /<(\/?)div\b[^>]*>/g;
        tags.lastIndex = start;
        let depth = 0, tag;
        do { tag = tags.exec(html); depth += tag[1] ? -1 : 1; } while (depth);
        at = tags.lastIndex;
        blocks.push(dedent(html.slice(start, at)));
    }
    return { canvas: canvas[0], controls: blocks.join('\n') };
}

const quote = (text) => '`' + text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';

function buildPage(page) {
    const needed = new Set();
    const demos = Object.entries(DEMOS[page]).map(([id, [canvasId, title]]) => {
        let code = demoCode(page, canvasId);
        const { declared, used } = names(parse(code));
        const deps = withRequirements(new Set([...used].filter((name) => helpers.has(name) && !declared.has(name))));
        deps.forEach((name) => needed.add(name));
        // A demo may define its own top-level version of a helper another helper brings in.
        if (deps.some((name) => declared.has(name))) code = `{\n${code.replace(/^(?=.)/gm, '    ')}\n}`;
        return { id, title, deps, code, ...demoMarkup(page, canvasId) };
    });
    return `// GENERATED by tools/build-bundles.mjs. Do not edit: change the live demo, then run
//     npm run build
// Data for the "📋 Export" buttons on ${page}.html (see shared/export-demo.js).

const DEPENDENCY_BUNDLES = {
${withRequirements(needed).map((name) => `    ${name}: ${quote(helpers.get(name).text)}`).join(',\n\n')}
};

const DEMO_HTML = {
${demos.map((d) => `    ${d.id}: {
        title: ${JSON.stringify(d.title)},
        deps: ${JSON.stringify(d.deps)},
        canvasTag: ${quote(d.canvas)},
        controlsHTML: ${quote(d.controls)}
    }`).join(',\n')}
};

const DEMO_CODE = {
${demos.map((d) => `    ${d.id}: ${quote(d.code)}`).join(',\n\n')}
};
`;
}

let stale = 0;
for (const page of Object.keys(DEMOS)) {
    const file = `bundles-${page}.js`;
    const output = buildPage(page);
    const current = fs.existsSync(path.join(ROOT, file)) ? read(file) : '';
    if (current === output) continue;
    stale++;
    if (process.argv.includes('--check')) console.error(`${file} is out of date. Run: npm run build`);
    else { fs.writeFileSync(path.join(ROOT, file), output); console.log(`wrote ${file}`); }
}
if (process.argv.includes('--check') && stale) process.exit(1);

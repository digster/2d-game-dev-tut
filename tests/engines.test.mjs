// Property tests for the shared track engines, on many random inputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, sandbox, utils } from './helpers.mjs';

const engine = (...paths) => sandbox(utils, ...paths.map(read));

test('tower defense A* is optimal (compared with BFS on 300 random maps)', () => {
    const run = engine('tower-defense/engine/world.js', 'tower-defense/engine/nav.js');
    assert.equal(run(`(() => { let wrong = 0;
        for (let k = 0; k < 300; k++) {
            const grid = new TDGrid(12, 9, 20), start = { col: 0, row: 0 }, goal = { col: 11, row: 8 };
            for (let i = 0; i < 30; i++) {
                const c = (Math.random() * 12) | 0, r = (Math.random() * 9) | 0;
                if ((c || r) && !(c === 11 && r === 8)) grid.blocked[r * 12 + c] = 1;
            }
            const steps = new Map([['0,0', 0]]), queue = [[0, 0]];
            while (queue.length) {
                const [c, r] = queue.shift();
                for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    const x = c + dc, y = r + dr, key = x + ',' + y;
                    if (x < 0 || y < 0 || x > 11 || y > 8 || grid.blocked[y * 12 + x] || steps.has(key)) continue;
                    steps.set(key, steps.get(c + ',' + r) + 1); queue.push([x, y]);
                }
            }
            const path = tdAStar(grid, start, goal), best = steps.get('11,8');
            if ((path === null) !== (best === undefined) || (path && path.length - 1 !== best)) wrong++;
        }
        return wrong; })()`), 0);
});

test('lead-the-target solution meets a constant-velocity target', () => {
    const run = engine('tower-defense/engine/world.js', 'tower-defense/engine/entities.js');
    assert.equal(run(`(() => { let wrong = 0; const r = (n) => Math.random() * n - n / 2;
        for (let i = 0; i < 2000; i++) {
            const d = new Vector2D(r(400), r(400)), v = new Vector2D(r(100), r(100)), t = tdInterceptTime(d, v, 180);
            if (!(t >= 0) || Math.abs(Math.hypot(d.x + v.x * t, d.y + v.y * t) - 180 * t) > 0.01) wrong++;
        }
        return wrong; })()`), 0);
});

test('seeded generators repeat exactly', () => {
    const run = engine('netcode/net/seeded-rng.js', 'roguelike/engine/seeded-rng.js');
    for (const name of ['SeededRng', 'RogueRng']) {
        assert.ok(run(`(() => { const a = new ${name}(5), b = new ${name}(5);
            const draw = ['next', 'random', 'float'].find((k) => typeof a[k] === 'function');
            for (let i = 0; i < 1000; i++) if (a[draw]() !== b[draw]()) return false;
            return true; })()`), name);
    }
});

test('Vector2D: which methods change the vector and which return a new one', () => {
    const run = sandbox(utils);
    const mutates = (call) => run(`(() => { const v = new Vector2D(3, 4); const out = v.${call}; return [out === v, v.x !== 3 || v.y !== 4]; })()`);
    for (const call of ['add({ x: 1, y: 1 })', 'multiply(2)', 'divide(2)', 'normalize()', 'limit(1)', 'lerp({ x: 0, y: 0 }, 0.5)', 'rotate(1)']) {
        assert.deepEqual([...mutates(call)], [true, true], `${call} changes the vector in place`);
    }
    for (const call of ['subtract({ x: 1, y: 1 })', 'copy()', 'perpendicular()', 'project(new Vector2D(1, 0))', 'reflect({ x: 1, y: 0 })']) {
        assert.deepEqual([...mutates(call)], [false, false], `${call} returns a new vector`);
    }
});

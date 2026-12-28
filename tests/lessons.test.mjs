// Executes the code the lessons teach. Each test covers every copy it can find.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asJs, copiesOf, fundamentalsSources, sandbox, snippets, utils } from './helpers.mjs';

const near = (actual, expected, tolerance, message) =>
    assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: expected ~${expected}, got ${actual}`);

/** Assert something about every copy of a named declaration. */
function eachCopy(name, minimum, check) {
    const copies = copiesOf(name);
    assert.ok(copies.length >= minimum, `expected at least ${minimum} copies of ${name}, found ${copies.length}`);
    for (const copy of copies) check(copy);
}
const snippetWith = (page, pattern) => {
    const found = snippets(page).filter((s) => pattern.test(s.code));
    assert.ok(found.length, `no snippet matching ${pattern} in ${page}`);
    return found;
};

test('Matrix2D composes in canvas order (same as ctx.translate / rotate / scale)', () => {
    eachCopy('Matrix2D', 3, ({ where, code }) => {
        // Evaluated in a function scope so it can shadow the utils.js class.
        const run = (ops) => sandbox(utils)(`(() => { ${code};
            const m = new Matrix2D(); ${ops}
            const p = { x: 10, y: 0 };
            return [p.x * m.a + p.y * m.b + m.tx, p.x * m.c + p.y * m.d + m.ty]; })()`);
        const check = (ops, x, y) => {
            const [ax, ay] = run(ops);
            near(ax, x, 1e-9, `${where} ${ops} x`);
            near(ay, y, 1e-9, `${where} ${ops} y`);
        };
        check('m.rotate(Math.PI / 2);', 0, 10);
        check('m.translate(100, 0).rotate(Math.PI / 2);', 100, 10);   // spin in place
        check('m.rotate(Math.PI / 2).translate(100, 0);', 0, 110);    // orbit the origin
        check('m.translate(100, 0).scale(2, 2);', 120, 0);
        check('m.scale(2, 2).translate(100, 0);', 220, 0);
        check('m.rotate(Math.PI / 2).scale(2, 1);', 0, 20);
    });
});

test('cross product lesson: positive means RIGHT on a Y-down canvas', () => {
    for (const s of snippetWith('beginner.html', /crossProduct > 0/)) {
        const logs = [];
        const context = sandbox(utils);
        context('globalThis').console = { log: (line) => logs.push(line) };
        context(`(() => { const player = { position: new Vector2D(0, 0) }, target = new Vector2D(0, 50); ${asJs(s)} })()`);
        assert.match(logs[0], /right/i, `${s.where}: facing +X with the target below (screen-right)`);
    }
});

test('projectile helper launches upward and lands on the target', () => {
    eachCopy('shootProjectile', 2, ({ where, code }) => {
        const v = sandbox(utils, code)('shootProjectile(new Vector2D(0, 0), new Vector2D(300, 0), 60)');
        assert.ok(v.vy < 0, `${where}: up is negative Y`);
        near(v.vx * (2 * -v.vy / 9.8), 300, 1e-6, `${where} landing x`);
    });
});

test('Verlet constraint pulls both ends, and works when one end is pinned', () => {
    eachCopy('Constraint', 3, ({ where, code }) => {
        const run = (pinned) => sandbox(utils, code)(`(() => {
            const a = { position: new Vector2D(0, 0), pinned: ${pinned} }, b = { position: new Vector2D(20, 0), pinned: false };
            const c = new Constraint(a, b, 10);
            for (let i = 0; i < 80; i++) c.solve();
            return [a.position.x, b.position.x]; })()`);
        const [a, b] = run(false);
        near(b - a, 10, 0.01, `${where} free length`);
        near(a, 5, 0.01, `${where} both ends move`);
        near(run(true)[1], 10, 0.01, `${where} pinned end`);
    });
});

test('circle bounce conserves momentum and separates both circles', () => {
    const body = (x, v) => `{ position: new Vector2D(${x}, 0), velocity: new Vector2D(${v}, 0), radius: 10, mass: 1 }`;
    const check = (where, [av, bv, ax, bx]) => {
        near(av + bv, 0, 1e-9, `${where} total momentum`);
        assert.ok(av < 0 && bv > 0, `${where}: both circles rebound`);
        near(bx - ax, 20, 1e-9, `${where} separation`);
    };
    const report = '[a.velocity.x, b.velocity.x, a.position.x, b.position.x]';
    eachCopy('bounceCircles', 2, ({ where, code }) => check(where, sandbox(utils, code)(
        `(() => { const a = ${body(0, 5)}, b = ${body(18, -5)}; bounceCircles(a, b, 0.9); return ${report}; })()`)));
    eachCopy('BouncingBall', 1, ({ where, code }) => check(where, sandbox(utils, 'var bounciness = 0.9;', code)(
        `(() => { const a = Object.assign(Object.create(BouncingBall.prototype), ${body(0, 5)});
                  const b = Object.assign(Object.create(BouncingBall.prototype), ${body(18, -5)});
                  a.bounceOff(b); return ${report}; })()`)));
});

test('gravity accelerates every mass equally', () => {
    let checked = 0;
    for (const name of ['PhysicsEntity', 'Ball']) {
        for (const { where, code } of copiesOf(name)) {
            if (!/applyForce/.test(code)) continue;     // the Pong "Ball" has no forces
            checked++;
            const fall = (mass) => sandbox(utils, 'var canvas = { width: 1e6, height: 1e6 }, physicsCanvas = canvas;', code)(
                `(() => { const e = new ${name}(500, 500); e.velocity.set(0, 0); e.mass = ${mass};
                          for (let i = 0; i < 60; i++) { e.applyGravity(new Vector2D(0, 0.3)); e.update(); }
                          return e.position.y; })()`);
            near(fall(10), fall(1), 1e-6, `${where} mass 10 vs mass 1`);
        }
    }
    assert.ok(checked >= 4, `checked ${checked} copies`);
    for (const { where, code } of fundamentalsSources()) {
        assert.doesNotMatch(code, /(entity|ball)\.applyForce\(gravity\)/, `${where}: use applyGravity so mass cancels out`);
    }
});

test('rays only hit what is in front of them', () => {
    const cases = [[300, true], [100, false], [205, true]];     // ahead, behind, origin inside
    eachCopy('rayIntersectsCircle', 1, ({ where, code }) => {
        for (const [x, hit] of cases) assert.equal(sandbox(utils, code)(
            `rayIntersectsCircle(new Vector2D(200, 0), new Vector2D(1, 0), new Vector2D(${x}, 0), 10)`), hit, `${where} circle at ${x}`);
    });
    eachCopy('Ray', 2, ({ where, code }) => {
        for (const [x, hit] of cases) assert.equal(sandbox(utils, code)(
            `new Ray(new Vector2D(200, 0), new Vector2D(1, 0)).intersectsCircle(new Vector2D(${x}, 0), 10)`), hit, `${where} circle at ${x}`);
    });
});

test('particle effect snippets run using only shared helpers', () => {
    const [base] = snippetWith('intermediate.html', /^class Particle /m);
    for (const s of snippetWith('intermediate.html', /class (\w+) extends Particle/)) {
        const code = asJs(s);
        const name = code.match(/class (\w+) extends Particle/)[1];
        assert.doesNotThrow(() => sandbox(utils, asJs(base), code)(`(() => { const p = new ${name}(0, 0); for (let i = 0; i < 5; i++) p.update(); })()`), s.where);
    }
});

test('inverse kinematics keeps its base and bone lengths for any target', () => {
    eachCopy('TwoJointIK', 2, ({ where, code }) => {
        for (const [l1, l2] of [[100, 80], [80, 100]]) {
            for (const x of [780, 520, 405]) {                  // out of reach, reachable, too close
                const [base, upper, lower] = sandbox(utils, code)(`(() => {
                    const k = new TwoJointIK(400, 300, ${l1}, ${l2});
                    for (let i = 0; i < 5; i++) k.solve(${x}, 300);
                    return [k.base.x, k.base.distance(k.joint), k.joint.distance(k.end)]; })()`);
                near(base, 400, 1e-9, `${where} base, target ${x}`);
                near(upper, l1, 1e-6, `${where} upper bone, target ${x}`);
                near(lower, l2, 1e-6, `${where} lower bone, target ${x}`);
            }
        }
    });
});

test('shadow caster leaves the light alone and stops rays at walls', () => {
    eachCopy('ShadowCaster', 1, ({ where, code }) => {
        const [hit, light] = sandbox(utils, code)(`(() => { const s = new ShadowCaster(); s.addWall(200, 0, 200, 400);
            const light = new Vector2D(100, 100); return [s.castRay(light, 0).x, light.x]; })()`);
        near(hit, 200, 1e-6, `${where} hit`);
        assert.equal(light, 100, `${where} light position`);
    });
});

test('flow-field units keep a constant speed', () => {
    const [field] = snippetWith('advanced.html', /^class FlowField/m);
    const [usage] = snippetWith('advanced.html', /getFlowDirection\(unit/);
    const speeds = sandbox(utils, asJs(field), 'var units = [{ x: 15, y: 410, maxSpeed: 2, update() {} }], speeds = [];',
        asJs(usage))(`(() => { for (let i = 0; i < 5; i++) { units.forEach((unit) => {
            const direction = flowField.getFlowDirection(unit.x, unit.y); speeds.push(direction.length()); }); }
            speeds.push(units[0].velocity.length()); return speeds; })()`);
    assert.deepEqual([...speeds], [1, 1, 1, 1, 1, 2]);
});

test('behaviour tree example gives each enemy its own tree', () => {
    const [nodes] = snippetWith('advanced.html', /^\/\/ Base Node class/m);
    const [usage] = snippetWith('advanced.html', /Build (a )?behavior tree/i);
    const log = sandbox(utils, asJs(nodes), `var log = [];
        const enemy = (name) => ({ name, health: 100, isPlayerNear: () => (log.push(name + ' looks'), true), canSeePlayer: () => false,
                                   attack: () => (log.push(name + ' attacks'), 'RUNNING') });
        var enemies = [enemy('A'), enemy('B')];`, asJs(usage))('update(); log');
    assert.deepEqual([...log], ['A looks', 'A attacks', 'B looks', 'B attacks']);
});

test('quadtree snippets are self-contained', () => {
    eachCopy('QuadTree', 4, ({ where, code }) => {
        const found = sandbox(utils, code)(`(() => { const q = new QuadTree({ x: 0, y: 0, width: 800, height: 600 });
            for (let i = 0; i < 50; i++) q.insert({ x: i * 10, y: 100 });
            return q.query({ x: 95, y: 0, width: 100, height: 200 }).length; })()`);
        assert.equal(found, 10, where);
    });
});

test('noise generator stays in 0..1 and Perlin uses a true permutation', () => {
    eachCopy('NoiseGenerator', 3, ({ where, code }) => {
        const [low, high] = sandbox(utils, code)(`(() => { const n = new NoiseGenerator(7); let a = 9, b = -9;
            for (let i = 0; i < 20000; i++) { const v = n.noise(i * 0.37 - 900, i * 0.11); a = Math.min(a, v); b = Math.max(b, v); }
            return [a, b]; })()`);
        assert.ok(low >= 0 && high <= 1, `${where}: range ${low}..${high}`);
        assert.ok(low < 0.1 && high > 0.9, `${where}: uses the whole range, got ${low}..${high}`);
    });
    eachCopy('PerlinNoise', 3, ({ where, code }) => {
        const distinct = sandbox(utils, code)('(() => { const n = new PerlinNoise(); return new Set((n.p ?? n.perm ?? n.permutation).slice(0, 256)).size; })()');
        assert.equal(distinct, 256, `${where}: every value 0..255 appears once`);
    });
});

test('network interpolation holds the newest snapshot and never yields NaN', () => {
    eachCopy('NetworkEntity', 2, ({ where, code }) => {
        const at = (time) => sandbox(utils, code)(`(() => { const e = new NetworkEntity(1);
            [0, 50, 100].forEach((t, i) => e.receiveServerUpdate(new Vector2D(i * 100, 0), t));
            e.updateInterpolation(${time}); return e.renderPosition.x; })()`);
        assert.equal(at(175), 150, `${where} between snapshots`);
        assert.equal(at(150), 100, `${where} exactly on a snapshot`);
        assert.equal(at(400), 200, `${where} after a late packet`);
        assert.equal(at(50), 0, `${where} before the first snapshot`);
    });
});

test('RK4 double pendulum conserves energy', () => {
    for (const s of snippetWith('simulation-v2.html', /^function rk4Step/m)) {
        const drift = sandbox(asJs(s))(`(() => { const g = 9.81;
            const E = ([a, w, b, v]) => 0.5 * w * w + 0.5 * (w * w + v * v + 2 * w * v * Math.cos(a - b)) - 2 * g * Math.cos(a) - g * Math.cos(b);
            const state = [1.2, 0, 0.5, 0], before = E(state);
            for (let i = 0; i < 6000; i++) rk4Step(state, 1 / 600);
            return Math.abs(E(state) - before); })()`);
        assert.ok(drift < 1e-3, `${s.where}: energy drift ${drift}`);
    }
});

// Vector2D methods that RETURN a new vector: calling them as a statement does nothing.
// (`this.project(...)` is the fluid solver's own method, so it is excluded.)
test('no Vector2D result is thrown away', () => {
    const discarded = /^\s*(?:if \([^)]*\) )?(?!this\.project)[\w.\[\]]+\.(?:subtract|project|reflect|copy|perpendicular)\([^;=]*\);/m;
    for (const { where, code } of fundamentalsSources()) {
        const match = code.match(discarded);
        assert.equal(match && !/return|=/.test(match[0]) ? match[0].trim() : null, null, where);
    }
});

test('displayed canvas code calls beginPath() before arc()', () => {
    for (const page of ['beginner.html', 'intermediate.html', 'advanced.html', 'expert.html']) {
        for (const s of snippets(page)) {
            let open = false;
            s.code.split('\n').forEach((line, i) => {
                if (line.includes('beginPath(')) open = true;
                if (line.includes('ctx.arc(')) assert.ok(open, `${s.where} +${i}: ${line.trim()}`);
                if (/\.(fill|stroke)\(\)/.test(line)) open = false;
            });
        }
    }
});

// ---- Everyday game systems (beginner.html#common-systems) ----

test('health: one hit, then a moment of safety; the dead do not heal', () => {
    // Another lesson has its own, unrelated Character class.
    const copies = copiesOf('Character').filter(({ code }) => code.includes('takeDamage'));
    assert.equal(copies.length, 3, 'live demo, JS snippet and TS snippet');
    copies.forEach(({ where, code }) => {
        const run = (steps) => sandbox(utils, code)(`(() => { const c = new Character(0, 0, 100); ${steps} return [c.currentHealth, c.isAlive]; })()`);
        assert.deepEqual([...run('c.takeDamage(10); c.takeDamage(10);')], [90, true], `${where}: second hit is ignored`);
        assert.deepEqual([...run('c.takeDamage(10); for (let i = 0; i < 60; i++) c.update(); c.takeDamage(10);')], [80, true], `${where}: vulnerable again after 60 updates`);
        assert.deepEqual([...run('c.takeDamage(999); c.heal(50);')], [0, false], `${where}: health stops at zero and stays there`);
        assert.deepEqual([...run('c.takeDamage(10); c.heal(500);')], [100, true], `${where}: healing stops at the maximum`);
    });
});

test('score: combos multiply points exactly, and end when time runs out', () => {
    eachCopy('ScoreKeeper', 3, ({ where, code }) => {
        const [points, combo, after, high] = sandbox(code)(`(() => { const s = new ScoreKeeper(), points = [];
            for (let i = 0; i < 60; i++) { const before = s.score; s.hit(); points.push(s.score - before); }
            const combo = s.combo; s.update(1999); const kept = s.combo === combo; s.update(2);
            const high = s.score; s.reset(); return [points, kept, s.combo, s.highScore === high]; })()`);
        points.forEach((value, i) => assert.equal(value, 100 + i * 10, `${where} hit ${i + 1}`));
        assert.equal(combo, true, `${where}: combo survives inside the window`);
        assert.equal(after, 0, `${where}: combo ends after the window`);
        assert.equal(high, true, `${where}: reset keeps the high score`);
    });
});

test('inventory: tops up a stack before starting a new slot, and respects capacity', () => {
    const items = 'var ITEM_TYPES = { potion: { maxStack: 10 }, sword: { maxStack: 1 } };';
    eachCopy('Inventory', 3, ({ where, code }) => {
        const run = (steps) => sandbox(items, code)(`(() => { const bag = new Inventory(4); let ok = true; ${steps} return [bag.slots.map((s) => s.quantity), ok]; })()`);
        const quantities = (steps) => [...run(steps)[0]];
        assert.deepEqual(quantities("for (let i = 0; i < 14; i++) bag.add('potion');"), [10, 4], `${where}: potions`);
        assert.deepEqual(quantities("bag.add('sword'); bag.add('sword');"), [1, 1], `${where}: swords do not stack`);
        assert.equal(run("for (let i = 0; i < 5; i++) ok = bag.add('sword');")[1], false, `${where}: a full bag refuses`);
        assert.deepEqual(quantities("bag.add('potion'); bag.add('potion'); bag.use(0); bag.add('sword'); bag.use(0);"), [1], `${where}: an empty slot disappears`);
        assert.equal(run('ok = bag.use(3);')[1], false, `${where}: using an empty slot does nothing`);
    });
});

test('cooldown: blocks until the time has passed, at any frame rate', () => {
    eachCopy('Cooldown', 3, ({ where, code }) => {
        for (const step of [4, 16, 50]) {
            const [first, second, early, late] = sandbox(code)(`(() => { const c = new Cooldown('Fireball', 2000, '');
                const first = c.use(), second = c.use();
                for (let t = 0; t < 1900; t += ${step}) c.update(${step}); const early = c.isReady();
                for (let t = 0; t < 200; t += ${step}) c.update(${step}); return [first, second, early, c.isReady() && c.getProgress() === 1]; })()`);
            assert.deepEqual([first, second, early, late], [true, false, false, true], `${where} at ${step}ms per frame`);
        }
    });
});

test('power-ups: refresh instead of doubling up, combine, and expire', () => {
    eachCopy('ActiveEffects', 3, ({ where, code }) => {
        const speed = "{ name: 'Speed Boost', duration: 5000, effect: { speedMultiplier: 1.5 } }";
        const run = (steps, result) => sandbox(code)(`(() => { const fx = new ActiveEffects(); ${steps} return ${result}; })()`);
        assert.equal(run(`fx.add(${speed}); fx.update(4000); fx.add(${speed});`, 'fx.list.length'), 1, `${where}: one entry per kind`);
        assert.equal(run(`fx.add(${speed}); fx.update(4000); fx.add(${speed}); fx.update(4000);`, "fx.multiplier('speedMultiplier')"), 1.5, `${where}: the timer restarted`);
        assert.equal(run(`fx.add(${speed}); fx.update(5000);`, "fx.multiplier('speedMultiplier')"), 1, `${where}: expires`);
        assert.equal(run(`fx.add(${speed}); fx.add({ name: 'Shield', duration: 8000, effect: { invulnerable: true } });`, "fx.has('invulnerable') && fx.multiplier('speedMultiplier') === 1.5"), true, `${where}: different kinds combine`);
    });
});

# ARCHITECTURE

A **static, build-free** teaching site. Every page is a hand-written `.html`
file opened directly (or via any static server) — no bundler, no framework, no
package step. Learn-by-doing: each topic ships a live, asset-free WebGL/Canvas
demo next to its explanation.

## Big picture

```
index.html                     ← landing page, links to every track
shared/                        ← cross-track helpers (styles, utils, lazy mount, export)
<track>/                       ← one folder per track (e.g. shaders/, isometric-strategy/)
  index.html                   ← that track's clickable topic index (must stay in sync)
  <tier>.html                  ← one page per TIER (shaders: beginner, intermediate,
                                  expert, raymarching, stylization, distortion,
                                  advanced, simulations — 8 tiers)
  <tier>-demos.js              ← page-side interactive demos for that tier
  bundles-<tier>.js            ← standalone-export payload for that tier
memory/YYYY-MM-DD.md           ← running work log (see CLAUDE.md)
```

**Sub-tracks (voxel-worlds only).** Most tracks are flat. `voxel-worlds/` is the
exception: it teaches two distinct game styles, so its `index.html` links to two
**sub-track subdirectories** — `voxel-worlds/terraria/` and `voxel-worlds/noita/`
— and each sub-track is itself a normal track folder (own `index.html` +
`<tier>.html` + `<tier>-demos.js` + `bundles-<tier>.js`). Sub-track pages sit
**two** levels deep, so they reference shared assets as `../../shared/…` and
Fundamentals anchors as `../../<page>.html#…` (vs `../` for a flat track). The
root `index.html` TOC nests two `<ul>` levels for this track (track → sub-track →
tier) where flat tracks nest only one.

**Per-track `<track>/net/`-style helper subfolders.** Most tracks keep helpers
inline at the top of each `<tier>-demos.js`. The exception is when a helper has
to be **shared across multiple tier files** (and is too large or important to
copy-paste). `netcode/` introduces this pattern: `netcode/net/fake-network.js`
and `netcode/net/seeded-rng.js` are loaded by `netcode/index.html` and (later)
every `netcode/<tier>.html`. They expose their classes on `window` (`FakeNetwork`,
`SeededRng`), pre-checked to not collide with anything in `shared/utils.js`.
This is cheaper than promoting them to `shared/` because they're netcode-specific
— if a second track ever needed them, **that** would be the moment to elevate.
The general rule: helpers used by ≥ 2 tier files inside the same track go in a
sibling subfolder named after their concern; helpers used across multiple tracks
go in `shared/`. `roguelike/engine/` is the second instance of this pattern:
`seeded-rng.js` (`RogueRng` — a superset of netcode's `SeededRng`, deliberately
re-named and kept track-local rather than shared so the track is self-contained
and can teach roguelike-flavoured RNG helpers); `grid.js` (`Tile`/`Level`/`RL`/
`drawGlyphGrid` — the turn-based grid core + ASCII glyph renderer every roguelike
tier reuses); and `actors.js` (the `rl*` turn/movement/combat/input/render
toolkit — `rlTryMove`, `rlStepToward`, `rlInstallCanvasKeys`, `rlDrawEntities`,
`rlLog`, …). `actors.js` was extracted from the Beginner tier the moment the
Intermediate capstone became its second consumer — exactly the "≥ 2 tier files
⇒ promote to a sibling folder" trigger above. these expose their names on
`window`, pre-checked against `shared/utils.js`. A fourth, `dungeon.js`
(`generateDungeon` + `dg*` helpers), joined when the Advanced tier became the
third consumer of the rooms-and-corridors generator the Intermediate tier
teaches inline; a fifth, `vision.js`
(`losLine`/`computeFOV`/`aStarPath`/`dijkstraFrom`/`stepDownhill`), promoted out
of the Advanced tier's `advanced-demos.js` once the Expert capstone became a
second consumer; and a sixth, `rpg.js` (`Item`/`attackDice`/`tickStatuses`/
`speedOf`/`applyConsumable`, …), which packages the Expert tier's RPG systems
for the Simulations grand capstone. Note the two distinct promotion styles:
`actors.js`/`vision.js` were *moved* (the origin tier now loads the engine copy),
whereas `dungeon.js`/`rpg.js` are *lib copies* (the origin tier still teaches the
system inline) — so `rpg.js` is loaded only on `simulations.html`, never on
`expert.html`, since a second `class Item` on one page is a redeclaration error. Tier-*specific* algorithms still stay inline in their
`<tier>-demos.js` because they're the lesson, not shared infrastructure — e.g.
the Advanced tier's `losLine`/`computeFOV`/`aStarPath`/`dijkstraFrom` are
top-level functions in `advanced-demos.js` (top-level so they're unit-testable
from the console, not just usable by the demos). `platformer/engine/` is the
**third** instance of this per-track helper-folder pattern: `tilemap.js`
(`PFTile`/`TileMap`/`PF`/`drawTileMap`), `physics.js` (`AABB`/`moveAndCollide` —
per-axis AABB-vs-tile collision, the single most-reused platformer primitive),
and `input.js` (`pfInstallKeys` held-key input + `pfLoop` fixed-timestep
accumulator), all on `window`, pre-checked vs `shared/utils.js`. The platformer
differs from the roguelike in being **real-time, not turn-based** — a continuous
fixed-timestep loop (`pfLoop`) with held-key + edge-detected input, vs the
roguelike's one-action-per-keypress `rlInstallCanvasKeys`. Its taught,
tier-specific algorithms start inline in their tier and promote to `engine/` only
on the 2nd consumer. This already happened once: the **Intermediate** tier's
`PlayerBody` controller + feel kit was *moved* to **`engine/player.js`** when the
**Advanced** tier became its 2nd consumer (intermediate.html now loads the engine
copy; its demos file no longer declares the class — a `class PlayerBody` on both
the inline and engine copy on one page would be a redeclaration error). The
abilities (wall-slide/wall-jump, dash) live *in* `PlayerBody` behind the same
zeroable-knob pattern as the feel kit, while the **collision extensions** stay
inline in `advanced-demos.js` as the tier's lesson: `pfResolveWorld` (SOLID +
one-way platforms + 45° slope tiles — top-level + console-testable) and
`MovingPlatform`/`pfRidePlatforms`. The seam between them is `PlayerBody`'s
swappable **`resolve(box,dx,dy)` hook** (default = plain `moveAndCollide`; the
Advanced demos inject `pfResolveWorld`) — the controller learns one-ways and
slopes without a single edit. The **Expert** tier's `Camera` (follow + deadzone +
look-ahead + trauma shake), `ParticleField`, `pfDrawCharacter` and `drawParallax`
are likewise taught inline in `expert-demos.js`. `Camera` then **graduated to
`engine/camera.js`** when the Simulations capstone became its 2nd consumer (a
move: expert.html now loads it, expert-demos.js no longer declares the class) — so
`platformer/engine/` holds the full cross-tier core (tilemap, physics, input,
player, camera). The Simulations tier is self-contained the lib-copy way: it
**re-declares** the compact helpers its "Summit" capstone composes (`pfResolveWorld`,
`MovingPlatform`/`pfRidePlatforms`, `drawParallax`, `pfDrawCharacter`) verbatim
inline rather than loading the Advanced/Expert demos files, and teaches its four
performance systems (culling, `ParticlePool`, `SpatialGrid`, `ChunkCache`) as new
inline lessons. **The platformer track is complete — 5 tiers, 28 demos, 5 engine modules.**

`physics-puzzle/engine/` is the **fourth** instance of the per-track helper-folder
pattern, scaffolded the same way (names on `window`, `pz`/`PZ`-prefixed, pre-checked
vs `shared/utils.js`, and deliberately reusing utils' `Vector2D` rather than
rebuilding vectors). It splits the core three ways by concern: `world.js`
(`PZWorld`/`PZBody`) is a **pure integrator** — gravity + semi-implicit Euler only;
`loop.js` (`pzLoop` fixed-timestep accumulator, a sibling of `pfLoop`, +
`pzInstallPointer` for drag/touch input); `render.js` (`PZ` palette +
`pzDrawBody`/`pzDrawArena`/`pzDrawDots`). The deliberate design choice mirrors the
platformer's "one shared primitive, lessons on top": collision is **not** in the
engine — the Beginner tier teaches it inline in `beginner-demos.js` as three
top-level (console-testable) routines `pzResolveStatic` (circle-vs-arena),
`pzResolveBlock` (circle-vs-AABB) and `pzCollideCircles` (impulse along the normal,
inverse-mass weighted). **A key subtlety drove the actual tier outcomes: each tier
brings its OWN collision family, so the early "promotes in the next tier" guesses were
wrong twice.** The **Intermediate** tier teaches **position-based Verlet** inline
(`PZVerletPoint`/`PZConstraint`/`pzStepRope`, the cut via `pzCutBlade`/`pzClickCut` +
`lineIntersection`, payload-vs-wall as plain `pos`-depenetration — a Verlet point has no
velocity to reflect), so it does NOT consume the Beginner circle routines. The
**Advanced** tier teaches **convex-polygon rigid bodies** inline (`PZRigidBody`,
`pzPolyVsPoly` = SAT + reference/incident-face clipping, `pzSolveManifold` = sequential
impulses with `r × J` + Coulomb friction + Baumgarte bias, `PZJoint` = a 2×2
effective-mass pivot constraint with a break threshold) — a *different, more general*
collision family that **supersedes** the Beginner circle solver rather than reusing it.
The **Expert** tier ("Destruction & Debris") is the rigid engine's genuine 2nd consumer
(debris are rigid fragments; demolition reads the impact impulse) — so that engine was
**promoted** from inline into **`engine/rigid.js`** (a *move*: `advanced.html` +
`expert.html` both load it, `advanced-demos.js` no longer declares it), and the engine
gained one reporting feature the tier needs: `body.impact` (the total normal impulse a
body received last step, summed in `pzSolveManifold` and reset each step). Expert teaches
its own destruction algorithms inline (`pzFractureBody` Voronoi shatter + the convex-clip
helpers, a debris pool, dust/trauma-shake/hitstop juice). The Beginner circle routines
(`pzResolveStatic`/`pzCollideCircles`) and the Intermediate Verlet classes still have a
single consumer each and **stay inline** — their 2nd consumers come in Simulations (the
grand-capstone slingshot for circles; soft-bodies/ragdolls for Verlet → a future
`engine/constraints.js`). So `engine/` is now **4 modules** (world, loop, render, rigid).
This is the honest application of "promote on the 2nd consumer" — never promote on a
guess (the earlier "promotes in the next tier" notes were wrong twice because each tier
brings its own collision family). Three
track-specific footguns are load-bearing here: (1)
`Vector2D` **mutates in place** (`add`/`multiply`/`divide`/`normalize`/`limit` change
`this`; only `subtract`/`copy` return new), so all engine maths `.copy()`s a shared
vector before mutating — corrupting the shared `gravity` vector is the classic bug
this avoids; (2) launch speed is clamped so a fast shot still steps less than its
radius, honouring the per-step resolver's sub-tile contract (high-speed tunneling is a
deferred Simulations topic); (3) a mouse-dragged body is driven by **velocity only**
via the shared `pzDragTo` helper (`vel=(target−pos)/dt`, then the world step integrates
it onto the cursor) — *also* writing `pos` directly double-applies the move (the
integrator adds it a second time) and makes the body jitter, worst on frames the fixed
loop runs two sub-steps and the velocity sign-flips; the helper also speed-clamps so a
laggy cursor jump can't tunnel a thin wall. Demos are pointer-driven, so (like platformer/roguelike)
they omit `data-demo-id`. The **Simulations** tier (the finale) is the Verlet core's 2nd
consumer, so `PZVerletPoint`/`PZConstraint`/`pzStepRope`/`pzVerletArena` were **promoted**
(a *move*) from `intermediate-demos.js` into **`engine/constraints.js`** — so the engine
ends at **5 modules** (world, loop, render, rigid, constraints), the two physics families
(position-based Verlet + impulse-based rigid) side by side, each promoted on its genuine
2nd consumer. The tier's own content (a `PZSpatialHash` broadphase, sleeping/islands, a
pressure soft-body on the Verlet core, a ragdoll on the rigid core, and a position-based
particle fluid `pzFluidStep` with emergent buoyancy) is inline (terminal consumer); the
grand capstone "Rube" runs both families in one world (heavy rigid bodies are kept out of /
removed-on-entry to the fluid so the position-based water stays stable). **Status: the
Physics Puzzle track is COMPLETE — 5 tiers, 30 demos, 5 engine modules.**

`bullet-hell/engine/` is the **fifth** instance of the per-track helper-folder pattern (names
on `window`, `bh`/`BH`-prefixed, pre-checked vs `shared/utils.js`, and deliberately reusing
utils' `Vector2D` — especially `Vector2D.fromAngle(θ, len)`, since a danmaku bullet's velocity
is a polar coordinate). It is a **vertical danmaku (Touhou/Cave) shooter** track, scaffolded the
same way the physics-puzzle was — and split by the same "one shared primitive, lessons on top"
principle. The **scaffold ships three modules**: `loop.js` (`bhLoop`, a fixed-timestep
accumulator that is a near-verbatim sibling of `pzLoop`/`pfLoop` — patterns are equations in
time and a replay must reproduce a run exactly, so both need a constant `dt`; plus
`bhInstallKeys`, **canvas-scoped** held-key + edge-detected input, and `bhInstallPointer` for the
editor); `render.js` (the `BH` palette + a parallax `bhMakeStars`/`bhUpdateStars`/`bhDrawStars`
starfield, `bhDrawField`, `bhDrawPlayer`, `bhDrawBullet`); and `field.js` (`BHField` + `BHBullet`
— a pure **bullet container/integrator**: spawn, advance positions, cull off-screen, **no
collision**). The deliberate omission mirrors physics-puzzle keeping `PZWorld` a pure integrator:
hit/graze detection is the *lesson* of the Beginner tier (the tiny **hitbox** vs larger
**graze-box** is the genre's whole identity), taught inline there as `bhHitTest`/`bhGrazeTest`,
not hidden in the engine. Two design choices worth flagging: (1) input is **canvas-scoped, not
window-global** — a danmaku tier page stacks many keyboard demos on one scroll, so each canvas is
made focusable (`tabIndex`) and only swallows the arrow/space keys (to stop page-scroll) **while
focused**, clearing all held keys on `blur` so nothing sticks (the roguelike's
`rlInstallCanvasKeys` made the same call; the platformer's window-global `pfInstallKeys` works
only because it ships one demo per page); (2) `BHBullet` carries **inert** `turn` (angular
velocity on the heading) and `accel` (speed change along it) knobs — zero by default so a plain
bullet flies straight — which the Intermediate "curved paths" lesson simply switches on, the same
way `PZBody`'s `angle`/`angularVel` sat inert until the Advanced rigid tier. The same
**Vector2D-mutates-in-place footgun** applies (a bullet owns its `pos`/`vel`, so mutating those is
safe, but the integrator still `.copy()`s `vel` before scaling it for the position update).
**Promotions (on the genuine 2nd consumer, never on a guess):** the Intermediate `BHEmitter` +
`bhFireRing`/`bhFireFan` pattern primitives were **moved** to `engine/emitter.js` when the Advanced
boss tier became their 2nd consumer (intermediate-demos.js no longer declares them; both pages load
the engine copy). `engine/render.js` gained `bhDrawBoss`/`bhDrawHpBar` with the Advanced tier. The
Advanced spell-card/timeline runtime (`BHSpellCard`) stays inline, earmarked for `engine/script.js`
when the Simulations boss-rush reuses it. **A planned promotion that was correctly NOT taken:** the
early plan said the Expert tier would "upgrade `field.js` in place" to a Struct-of-Arrays store —
but that would shatter the **object API** (`field.bullets` as objects with `.pos`/`.grazed`) that
Beginner→Advanced teach against and iterate. So the engine's `BHField` stays the object-based
*teaching* store, and the Expert tier instead teaches the **production** stores **inline** as its
lesson: `BHBulletPool` (free-list, plain-number fields, zero-alloc), `BHSoaBullets` (flat
`Float32Array`s + O(1) swap-remove cull), `BHSpatialHash` (uniform grid; N hit-checks → ~k), plus
batched rendering (one `beginPath`/`fill` for the whole store) — each with a live work-ms meter
proving 10k+ bullets at 60 fps. This is the honest "promote-on-a-guess was wrong" correction the
physics-puzzle ARCHITECTURE already documents; the SoA store + spatial hash would promote to
`engine/` only if the Simulations capstone genuinely reuses them. The track `index.html` carries a
**scaffold self-check** that proves integration, off-screen culling, and **bit-for-bit determinism**
across two identically-seeded runs — the guarantee the Simulations replay tier rests on. Demos are
keyboard/pointer-driven so they omit `data-demo-id` (opt out of the Export button), like
platformer/roguelike/physics-puzzle. The **Simulations** finale (`BHSpellCard`+`BHBoss` are its 2nd
consumer ⇒ both **moved** to `engine/boss.js`) adds the tooling — a seeded `BHRng` (mulberry32) for
bit-exact determinism, input-stream **replay** (record per-tick inputs + seed → reconstruct; proven
0.000 max-diff), a visual **pattern editor** emitting spell-card JSON (`bhPatternFromSpec`), and the
juice toolkit (hitstop that pauses the sim without desyncing the replay, trauma² screen-shake,
pooled `BHParticles`, Cave-style bullet-cancel) — culminating in the capstone **"Danmaku"**, a
deterministic, replayable two-phase boss rush composing every system. (Determinism discipline: only
the sim touches `BHRng`; cosmetics use `Math.random`, so shake/particles never break the replay.
`BHRng`/`BHParticles` stay inline — the finale is their terminal consumer.) **Status: the Bullet Hell
track is COMPLETE — 5 tiers, 31 demos, 5 engine modules (loop, render, field, emitter, boss).**

`tower-defense/engine/` is the **sixth** instance of the per-track helper-folder pattern (names on
`window`, `td`/`TD`-prefixed, pre-checked vs `shared/utils.js`, reusing utils' `Vector2D`). It is a
**Kingdom Rush / Bloons-style tower defense** track and the deliberate *applied home* for the
Fundamentals' flow-field + A* demos (`advanced.html#flow-fields`/`#pathfinding`), which exist today only
as isolated visualisers — a TD makes them gameplay-critical (a flow field routes a crowd, A* re-routes it
when a tower is dropped). It covers **both** genre styles: Kingdom Rush fixed lanes (Beginner/Intermediate)
and Bloons-style open-field / maze play (Advanced). The **scaffold ships three modules**, split by the
same "one shared substrate, lessons on top" principle the physics-puzzle and bullet-hell scaffolds use:
`loop.js` (`tdLoop`, a fixed-timestep accumulator that is a near-verbatim sibling of `bhLoop`/`pzLoop`/
`pfLoop` — a TD sim must be `dt`-constant so a *balanced* run and a *replayed* run reproduce exactly — plus
a fast-forward `speed` knob the TD genre needs; `tdInstallPointer` for the primary "click a tile to place a
tower" verb; and a light `tdInstallKeys` for hotkeys); `render.js` (the `TD` palette + asset-free
`tdDrawGround`/`tdDrawGrid`/`tdDrawPath`/`tdDrawRange`/`tdDrawTower`/`tdDrawEnemy`/`tdDrawProjectile`/
`tdDrawHUD`); and `world.js`, the **map substrate** every tier builds on: `TDGrid` (tile↔world conversion,
a `blocked` lane mask + an `occupied` tower mask, and the one question placement asks — `isBuildable`) and
`TDPath` (a waypoint route, optionally Catmull-Rom-smoothed into a curved lane, then **arc-length
parameterized** — it precomputes a dense polyline + a cumulative-distance table so a creep follows the lane
by advancing a single scalar `dist += speed*dt` and asking `pointAt(dist)`, cleanly separating
frame-rate-independent *speed* from lane *geometry*). The deliberate omission mirrors `PZWorld`/`BHField`
being pure: **pathfinding, targeting and combat are NOT in the engine** — they're each a tier's *lesson*,
taught inline and promoted only on the genuine 2nd consumer. Planned promotions (on the 2nd consumer, never
on a guess): the Beginner tier's `TDTower`/`TDEnemy`/`TDProjectile` entity model → `engine/entities.js` when
Intermediate reuses it; the Advanced tier's top-level (console-testable) `tdAStar`/`tdFlowField`/
`tdLineOfSight` → `engine/nav.js` when the Expert scale tier reuses them — ending at **5 modules** (loop,
render, world, entities, nav), the same family size as the bullet-hell/physics-puzzle/platformer engines.
One footgun is load-bearing: `TDPath` hands out **plain `{x,y}`** from `pointAt`/`tangentAt` (not
`Vector2D`) precisely because `Vector2D` mutates in place — returning a vector would invite a demo to
mutate the cached polyline. A scaffold-stage bug the self-check caught and fixed: `TDGrid.blockAlongPath`
originally stamped only the path's polyline *vertices*, which leaves the cells along a raw waypoint
segment un-blocked (a sparse path only has points at its corners) — it now **marches each segment in
sub-tile steps** so every crossed cell is blocked (a Bresenham-style line walk). The track index carries a
**scaffold self-check** (globals present, arc-length correctness, a creep walking a known distance,
buildability rejecting the lane + occupied tiles, and two seeded mini-waves matching bit-for-bit — the
determinism the Simulations balancing tier rests on). Demos will be pointer/keyboard-driven so (like
platformer/roguelike/physics-puzzle/bullet-hell) they omit `data-demo-id`. The **Beginner tier ("The Path
& The Tower", 6 demos)** is live: it teaches the inline entity model (`TDEnemy` — path-following as one
scalar `dist += speed·dt`; `TDTower` — squared-range check + `tdPickTarget` "first/furthest-along" mode +
a `1/fireRate` cooldown, returning the creep it fired at so the demo decides hitscan-beam vs projectile;
`TDProjectile` — a travelling shot with a sub-step reach hit test that fizzles on overkill), all top-level
and console-testable. Its capstone "First Line of Defense" composes map + spawner + towers + projectiles +
a gold/lives economy. The **Intermediate tier ("Tower Types & Targeting", 7 demos)** is the entity model's
genuine 2nd consumer, so `TDEnemy`/`TDTower`/`TDProjectile` + `tdPickTarget` were **promoted** (a *move*,
the `actors.js`/`PlayerBody` rule) into **`engine/entities.js`** — both `beginner.html` and
`intermediate.html` load it, and neither demos file re-declares the classes (a 2nd `class TDTower` on a page
is a redeclaration error). On promotion the classes gained optional powers behind defaults (the inert-knob
pattern, so the Beginner calls keep working): a timed SLOW on `TDEnemy` (+ a `velocity()` for lead), a
`targeting` mode + `lead` aiming + `splash`/`slow` on `TDTower`, and a BALLISTIC flight mode on
`TDProjectile`. The lead-the-target MATH (`tdInterceptTime`/`tdLeadPoint` — the intercept quadratic) and the
targeting selection live in the engine; the tower ROSTER (gun/sniper/splash/frost stats) stays as CONTENT in
the tier demos. The cosmetic `tdDrawPop` likewise moved to `engine/render.js`. The **Advanced tier ("Mazing, Flow Fields & Sight", 6 demos)** is the
flagship — it makes the Fundamentals' A* and flow-field demos *gameplay*. Its navigation algorithms are
taught **inline + top-level** (console-testable) in `advanced-demos.js`, **awaiting promotion to
`engine/nav.js` when the Expert scale tier reuses them**: `tdAStar` (4-connected A*, Manhattan heuristic),
`tdBlocksPath` (the connectivity guard — a *hypothetical* A* run on a tentatively-occupied cell, refusing
any placement that seals the goal), `tdFlowField` (one BFS sweep from the goal → an integration field +
per-cell downhill 8-neighbour vectors), and `tdLineOfSight` (a sub-cell raycast that fails at the first
wall). A deliberate split in the creep movement model: **maze creeps reuse the engine `TDEnemy`** over an
A*-derived `TDPath` (re-planned from the creep's exact position on every map change, so it doesn't snap to a
cell centre), while **flow creeps are a separate inline open-field model** (`tdMakeFlowCreep`/
`tdStepFlowCreep` — no path, just read the field vector at the current cell and steer) — the two navigation
paradigms side by side, which is the tier's whole point. The capstone "Build Your Maze" makes a tower both a
gun and a wall (placement reshapes the A* route). The **Expert tier ("Ten Thousand Creeps", 6 demos)** is the
navigation toolkit's 2nd consumer (the swarm steers thousands of creeps with `tdFlowField`), so
`tdWalkable`/`tdAStar`/`tdBlocksPath`/`tdFlowField`/`tdLineOfSight` were **promoted** (a *move*, the
`vision.js` rule) into **`engine/nav.js`** — `advanced.html` + `expert.html` both load it and
`advanced-demos.js` no longer declares them — bringing the engine to **5 modules** (loop, render, world,
entities, nav). The tier's production stores are taught **inline** as the *terminal* consumer (the
bullet-hell-Expert pattern, deliberately NOT an engine rewrite): `TDPool` (free-list object pool, reuse vs
allocate), `TDSwarm` (Struct-of-Arrays creeps in flat `Float32Array`s with O(1) swap-remove), and
`TDSpatialHash` (uniform-grid range queries so a tower tests ~k nearby creeps, not all E). Each demo carries
a before/after meter (allocations plateau-vs-climb, AoS-vs-SoA update time, naive-vs-hashed pair-tests,
per-dot-vs-batched render); the capstone "Swarm" composes all of them on the open-field flow field (verified
~7,600 SoA creeps + 20 hash-targeting hitscan towers + pooled sparks + batched draw at ~1.7 ms/frame).
The **Simulations finale ("The Whole Game & Balancing", 6 demos)** is the terminal consumer — all inline, no
new engine module. Its through-line is **determinism**: a seeded mulberry32 `tdRng` (the `BHRng`/`RogueRng`
family) makes a run a pure function of its seed, which is what makes a balancing measurement (or the threat
heatmap's "two seeded runs identical ✓" badge) mean anything. A *pure* `tdGenerateWave(n)` makes difficulty a
curve (the design you tune, not a list you write). Demos: the wave-threat curve, the economy (income +
compounding interest → the eco-vs-rush tension), upgrade scaling + the **slow→DPS synergy** (a creep at
`slowFactor` speed spends `1/slowFactor` longer in range → frost multiplies everyone's effective DPS), a
balancing **dashboard** (`simDPS`/DPS-per-gold + time-to-kill vs each enemy type), and a **threat heatmap**
(accumulate creep-HP-seconds per cell over a seeded sim → the hottest cell is the best build spot). The grand
capstone **"The Last Stand"** composes every tier in one game: a seeded 12-wave maze-TD reusing the engine
(`TDGrid`/`TDPath`/`TDEnemy`/`TDTower`/`TDProjectile`) + `nav.js` (`tdAStar`/`tdBlocksPath`, re-planned per
creep on each placement) with a tower shop, click-to-upgrade, targeting modes, the connectivity guard, and a
gold/lives/interest economy. **Status: the Tower Defense track is COMPLETE — 5 tiers, 31 demos
(6/7/6/6/6), 5 engine modules (loop, render, world, entities, nav). From one creep on one lane to a
deterministic 12-wave maze defense.**

**Why tiers are separate files:** content is split beginner → intermediate →
expert → raymarching → stylization → distortion → advanced → simulations so each
file stays editable without hitting length limits, and the per-track
`index.html` is the single source of truth that links them. **Any content add/edit must keep that index consistent** (project
rule). For long pages, the in-page `<nav class="toc">` is also a clickable
index. The isometric, shaders and Terraria tracks teach Expert *before* Advanced; roadmap cards are
numbered by a CSS counter, so their order in the HTML is the reading order.

## Shared canvas runtime

Every page loads `shared/page.js` and, if it has a canvas, `shared/canvas-setup.js` **before** any
drawing script. Demos stay plain Canvas2D code; these pieces take care of screens and input:

| Concern | Where | Rule for demos |
|---|---|---|
| Pointer position | `canvasPoint(canvas, event)` in `utils.js` | Never use `clientX - rect.left` alone: CSS shrinks canvases, so it needs scaling |
| Animation | `nextFrame(canvas, fn, fps?)` in `utils.js` | Use it instead of `requestAnimationFrame`. Pass `60` if the demo moves a fixed amount per frame; leave it out if the demo uses delta time |
| Engine loops | `pfLoop` / `pzLoop` / `bhLoop` take `{ canvas }` | Pass the canvas so the loop sleeps off-screen. Tower Defense uses `tdRunWhenVisible` |
| High-resolution screens | `canvas-setup.js` | Nothing to do. `canvas.width` keeps reporting the size you asked for. Add `data-raw-pixels` if the demo calls `getImageData`/`putImageData` on the visible canvas |
| Dragging | `data-drag` on the canvas | Stops a finger from scrolling the page while it drags |
| Keyboard demos on touch | `data-keys="ArrowLeft ArrowRight Space:Jump"` | `touch-keys.js` shows those keys and sends normal key events |
| Input events | `pointerdown/move/up/leave` | Not `mouse*`, so pens and fingers work too |

WebGL pages keep using `lazyToy` (below), which also frees the GL context.

Each canvas needs a `role` and a distinct `aria-label`; `tests/browser/a11y.test.mjs` enforces it.

## Critical workflows

- **Run / preview:** open the `.html` directly or serve statically
  (`python3 -m http.server`). No build.
- **Test:** `npm test` (seconds, Node only) and `npm run test:browser` (Chromium). CI runs both.
  `tests/lessons.test.mjs` executes the code *displayed* in the lessons and checks every copy of a
  class at once, because a working live demo says nothing about the snippet beside it.
- **Refresh export data:** `npm run build` after touching a Fundamentals demo or `shared/utils.js`.
- **Verify a demo:** open the tier page in a real browser; the DevTools console
  must be **error-free** (hard project rule — shaders compile at runtime, so a
  GLSL typo only shows in the console).
- **Add a topic:** edit the tier `.html` (section + collapsible code + canvas)
  **and** the tier `<demos>.js`, **and** update the track `index.html` + in-page
  TOC. Keep code examples bug-free.

## Shaders track — the demo harness pattern (the key design)

The shaders track renders many WebGL demos on one long scroll. Browsers cap
simultaneous WebGL contexts (~16) and silently evict the oldest, so demos are
**lazy-mounted**.

**The extension seam is the harness contract**, consumed by
[`lazyToy`](shared/lazy-demo.js):

```
lazyToy(canvas, factory)
  factory: (canvas) => harness
  harness contract: { destroy(), stop(),
                      setParam?, setPaused?, reset?, rebuild?, … }
```

`lazyToy` is **harness-agnostic**: it only mounts the factory while the canvas
is on-screen and calls `destroy()` (free GL objects + lose context) when it
scrolls away, replaying the last mutator calls on re-mount. Any engine that
returns that object shape Just Works — page demos and standalone exports alike.

Engines that conform (all in the tier `*-demos.js` files):

| Harness        | Model                                   | Use for |
|----------------|-----------------------------------------|---------|
| `makeShaderToy`| single fragment shader (fullscreen quad) | most effects, NPR, UV-warps, raymarching |
| `makeMeshToy`  | a real triangulated grid mesh + **user vertex shader** (a_position/a_uv) | vertex-stage geometry FX (jelly/wind/flag) — `distortion-demos.js` |
| `makeFXChain`  | multi-pass post-processing chain        | bloom, blur, … |
| `makeSim`      | **one** ping-pong float grid, one step, gather-only (RGBA channels packed) | Life, RD, fluid, wave, particles/boids (`points` display) |
| `makeAgentSim` | **two** coupled buffer pairs (small agents + screen trail), multi-pass, **scatter** (`gl.POINTS` additive deposit) | Physarum/slime-mold-class agent sims |

**Rule of thumb:** a new *example* of an existing class ⇒ add only shaders to a
new demo IIFE. A new *class* of simulation that the existing harnesses can't
express ⇒ add a **sibling harness** (do not retrofit a working one — `makeSim`
powers 9 demos). Two worked examples: `makeAgentSim`
([shaders/simulations-demos.js](shaders/simulations-demos.js)) exists because
`makeSim`'s single-grid gather model can't represent agents sensing a
separately-diffused trail; `makeMeshToy`
([shaders/distortion-demos.js](shaders/distortion-demos.js)) exists because
`makeShaderToy`'s fullscreen quad has no geometry — a vertex-stage effect needs
a real mesh. Both still return the `lazyToy` handle shape (`makeMeshToy` adds
`rebuild({vert,frag})`, already in `LAZY_DEMO_METHODS`) so the shared runtime is
untouched.

### makeAgentSim per-frame pipeline

```
①  agentStep   (quad, agent grid)   agents sense trail @3 sensors → steer → move
②  trailStep   (quad, trail grid)   3×3 blur (diffuse) × decay
③  deposit     (gl.POINTS → trail)  one point/agent, additive blend ONTO ②'s result
④  display     (quad, screen)       colourise the trail
```
Two RGBA16F ping-pong pairs (agents NEAREST/CLAMP, trail LINEAR/REPEAT for a
toroidal world). Float blending into the trail is covered by
`EXT_color_buffer_float` (RGBA16F); `EXT_float_blend` is only needed for 32-bit
targets. Uniform convention shared with `makeSim`: `u_time/u_frame/u_mouse/
u_mouseDown/u_param`, plus `u_agents` (unit 0), `u_trail` (unit 1), `u_trailRes`.

## Standalone export (shaders track)

[`shared/export-demo.js`](shared/export-demo.js) injects an **Export** button
into every `<details data-demo-id="…" data-deps="…">`, assembling a single-file
copy from `bundles-<tier>.js` (`DEPENDENCY_BUNDLES` = verbatim helper source,
`DEMO_CODE`/`DEMO_HTML` = the demo). On this track the bundle is a **hand-maintained,
lazy-free copy** (standalone pages have one always-visible canvas), separate
from the live source. A demo is exportable **only** if registered there;
omitting `data-demo-id` cleanly opts a demo out (no broken button). The Physarum
demo currently ships page-only — registering `sh_makeAgentSim` + `sh_slime` for
export is a clean follow-up iteration.

The **Fundamentals pages** (`beginner` → `simulation-v2`) use **generated** bundles:
`tools/build-bundles.mjs` writes `bundles-<page>.js` from the live demo code, the page's own markup and
the `shared/utils.js` helpers the demo calls (found by parsing, including indirect ones). Do not edit
those files. Each demo must keep one of two shapes so the tool can find it: `const xCanvas = …;
if (xCanvas) { … }`, or an IIFE that looks its canvas up. A new exportable demo needs a line in the
tool's `DEMOS` table and `data-demo-id` on its `<details>`; it needs no `data-deps`.

TypeScript exports load Sucrase from esm.sh to strip the types, so they need a connection; JavaScript
exports work offline. When a demo has no TypeScript bundle, the button copies JavaScript and says so.
The button copies through the Clipboard API, falling back to `execCommand('copy')` on `file://`.
`tests/browser/exports.test.mjs` opens every export as a standalone file.

## Conventions that differ from common practice

- GLSL lives in JS template literals; **every shader's first line is literally
  `#version 300 es`** (WebGL2). Shared GLSL kit is module-level consts
  (`SIM_HEAD`, `SIM_LIB`, `AGENT_HEAD`, `AGENT_LIB`, `DEPOSIT_*`, …).
- Demos are IIFEs that early-`return` if their canvas id is absent (one demos
  file is safely shared by a whole tier page).
- **Each `<tier>-demos.js` is self-contained** — it re-declares the core
  helpers it needs (palette, `TileWorld`, noise, …) rather than importing,
  because only one tier's demos file loads per page. **Caveat:** a tier file's
  *top-level* `const`/`let`/`class` must not shadow a global already defined by
  `shared/utils.js` (e.g. `lerp`, `clamp`, `map`). A script-level `const lerp`
  colliding with utils.js's `function lerp` throws an "already declared" error
  at *instantiation* — silently killing the whole file (every IIFE included).
  Such helpers must live *inside* an IIFE, or just reuse the utils.js global.
- Harnesses degrade gracefully (`fail()` paints the error onto a 2D canvas)
  rather than throwing — feature gaps are a message, not a crash.
- Other tracks (`isometric-strategy/`, `voxel-worlds/`) follow the same
  tier-file + per-track-index structure but are plain Canvas2D, not the WebGL
  harness stack. Their `bundles-<tier>.js` only needs to register demos whose
  controls are buttons — the export scaffold (`shared/export-demo.js`) renders
  `controls` entries as `<button>` only, so a demo using sliders/checkboxes/
  radios omits `data-demo-id` to cleanly opt out of the Export button.

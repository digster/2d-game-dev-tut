# Learnings

- **`Vector2D` mixes two styles.** `add`, `multiply`, `divide`, `normalize`, `limit`, `lerp` change the
  vector in place; `subtract`, `project`, `reflect` return a new one. Two bugs keep coming back:
  - `a.subtract(b);` on its own line does nothing. Use `a = a.subtract(b)` or `a.add(b.copy().multiply(-1))`.
  - `const c = a.add(b)` also changes `a`. Use `a.copy().add(b)`.
- **Canvas Y points down**, so a positive 2D cross product means the target is to the *right* (clockwise).
- **Gravity is an acceleration.** Passing it to `applyForce()` divides it by mass, so heavy things fall
  slower. Use `applyGravity()`.
- **`Matrix2D` composes in canvas order**: `translate().rotate()` spins in place, `rotate().translate()` orbits.
- **Fix every copy.** A demo may exist as live code plus JS and TS snippets (and a hand-written export
  bundle on the shaders, isometric and voxel tracks). `tests/lessons.test.mjs` checks all copies of a
  class at once; add to it when fixing a lesson.
- **Run displayed snippets**, not only the live demo. A clean console says nothing about code shown in `<pre>`.
- **Pointer positions need scaling**, because CSS shrinks canvases. Always use `canvasPoint()`.
- **Demos that move a fixed amount per frame run 2.4x too fast at 144 Hz.** Use `nextFrame(canvas, fn, 60)`.
- **WebGL: never read the texture you are drawing to.** Seeding a ping-pong buffer from itself is a GL error.
- **Check CDN URLs return 200.** "Blocked in the sandbox" is not the same as working.
- **Reused ids fail silently.** `getElementById` returns the first match, so the second button looks fine and
  does nothing. `tests/static.test.mjs` catches this.
- **A demo without its canvas fails silently.** Five Beginner demos were invisible for months, and collected bugs
  nobody could see. `tests/static.test.mjs` now checks that every canvas a script looks for exists.
- **Inventory stacks:** look for a stack *with room left*, not just the first stack of that item.
- **Round, do not floor, computed points:** `100 * 2.3` is `229.99999999999997`.

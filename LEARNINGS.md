# Learnings

- **`Vector2D` mixes two styles.** `add`, `multiply`, `divide`, `normalize`, `limit`, `lerp` change the
  vector in place; `subtract`, `project`, `reflect` return a new one. Two bugs keep coming back:
  - `a.subtract(b);` on its own line does nothing. Use `a = a.subtract(b)` or `a.add(b.copy().multiply(-1))`.
  - `const c = a.add(b)` also changes `a`. Use `a.copy().add(b)`.
- **Canvas Y points down**, so a positive 2D cross product means the target is to the *right* (clockwise).
- **Fix every copy.** A demo may exist as live code, JS and TS snippets, and JS and TS export bundles.
  Search for the function name across `*.html`, `*-demos.js` and `*bundles*.js` before calling a fix done.
- **Run displayed snippets**, not only the live demo. A clean console says nothing about code shown in `<pre>`.
- **Pointer positions must be scaled** by `canvas.width / rect.width`; CSS shrinks canvases on small screens.
- **Check CDN URLs return 200.** Blocked-in-sandbox is not the same as working.

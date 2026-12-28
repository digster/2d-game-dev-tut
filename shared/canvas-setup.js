// ===================================
// CANVAS SETUP: sharp drawing on high-resolution screens, and touch input
//
// Load this BEFORE any script that draws. Demos need no changes: they keep using
// canvas.width / canvas.height and plain pointer events.
// ===================================

(function () {
    // ---------- 1. Sharp canvases on high-resolution screens ----------
    //
    // On a phone or a modern laptop one CSS pixel covers 2 or more real pixels, so an
    // 800x400 canvas is stretched and looks blurry. The cure is to give the canvas more
    // real pixels and scale all drawing up by the same amount. This does that behind the
    // scenes, while canvas.width and canvas.height keep reporting the size the demo
    // asked for, so its coordinates stay the same.
    //
    // Opt out with <canvas data-raw-pixels>. Needed when a demo uses getImageData or
    // putImageData on the visible canvas, because those count real pixels.
    const SCALE = Math.min(window.devicePixelRatio || 1, 2);    // above 2x costs a lot and shows little

    if (SCALE > 1) {
        const prototype = HTMLCanvasElement.prototype;
        const getContext = prototype.getContext;
        const real = {
            width: Object.getOwnPropertyDescriptor(prototype, 'width'),
            height: Object.getOwnPropertyDescriptor(prototype, 'height'),
        };
        const sharpened = new WeakSet();

        prototype.getContext = function (type, ...rest) {
            const ctx = getContext.call(this, type, ...rest);
            // Only canvases on the page: off-screen buffers are often used pixel by pixel.
            if (type === '2d' && ctx && this.isConnected && !('rawPixels' in this.dataset) && !sharpened.has(this)) {
                sharpened.add(this);
                sharpen(this, ctx);
            }
            return ctx;
        };

        function sharpen(canvas, ctx) {
            const size = { width: canvas.width, height: canvas.height };
            const setTransform = ctx.setTransform;

            // Setting the size clears the canvas and its transform, so re-apply the scale.
            const apply = () => {
                real.width.set.call(canvas, Math.round(size.width * SCALE));
                real.height.set.call(canvas, Math.round(size.height * SCALE));
                setTransform.call(ctx, SCALE, 0, 0, SCALE, 0, 0);
                // Keep the shown size: the demo's size plus the CSS border (box-sizing: border-box).
                const css = getComputedStyle(canvas);
                const border = parseFloat(css.borderLeftWidth) + parseFloat(css.borderRightWidth);
                canvas.style.width = `${size.width + border}px`;
            };
            for (const side of ['width', 'height']) {
                Object.defineProperty(canvas, side, {
                    configurable: true,
                    get: () => size[side],
                    set: (value) => { size[side] = Number(value); apply(); },
                });
            }

            // "Reset to the identity transform" now has to mean "back to our scale".
            ctx.resetTransform = () => setTransform.call(ctx, SCALE, 0, 0, SCALE, 0, 0);
            ctx.setTransform = (a, b, c, d, e, f) => {
                const m = typeof a === 'object' ? a : { a, b, c, d, e, f };
                setTransform.call(ctx, m.a * SCALE, m.b * SCALE, m.c * SCALE, m.d * SCALE, m.e * SCALE, m.f * SCALE);
            };
            apply();
        }
    }

    // ---------- 2. Touch and drag ----------

    const onCanvas = (event) => event.target instanceof HTMLCanvasElement;

    // Runs in the capture phase, so it happens before the demo's own pointerdown handler.
    document.addEventListener('pointerdown', (event) => {
        if (!onCanvas(event)) return;
        const canvas = event.target;

        // Keep receiving events when a drag leaves the canvas. Without this, letting go
        // outside means the demo never hears about it and the object stays stuck to the mouse.
        try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }

        // A finger cannot hover, so its first touch also counts as a move. Demos that only
        // follow the pointer then react to a simple tap.
        if (event.pointerType !== 'mouse') canvas.dispatchEvent(new PointerEvent('pointermove', event));
    }, true);
})();

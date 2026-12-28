// ===================================
// ON-SCREEN KEYS for keyboard demos on phones and tablets
//
// Mark a canvas with the keys its demo reads and a small game pad appears when it is tapped:
//
//     <canvas data-keys="ArrowLeft ArrowRight Space:Jump x:Dash"></canvas>
//
// Each entry is a KeyboardEvent key ("Space" stands for " "), optionally followed by a label.
// Direction keys (arrows or w a s d) form the pad on the left; everything else becomes a round
// button on the right. The buttons send ordinary keydown/keyup events, so demos need no changes.
// Nothing is created on devices without a touch screen.
// ===================================

(function () {
    const canvases = document.querySelectorAll('canvas[data-keys]');
    if (!canvases.length || !window.matchMedia('(any-pointer: coarse)').matches) return;

    const DIRECTIONS = {
        ArrowUp: ['up', '▲'], ArrowDown: ['down', '▼'], ArrowLeft: ['left', '◀'], ArrowRight: ['right', '▶'],
        w: ['up', '▲'], s: ['down', '▼'], a: ['left', '◀'], d: ['right', '▶'],
    };
    const REPEAT_AFTER = 350, REPEAT_EVERY = 140;   // ms, close to a real keyboard's auto-repeat

    /** The physical key code that belongs to a key, e.g. "x" -> "KeyX". */
    function codeFor(key) {
        if (/^[a-z]$/.test(key)) return `Key${key.toUpperCase()}`;
        if (/^\d$/.test(key)) return `Digit${key}`;
        return { Shift: 'ShiftLeft', '>': 'Period' }[key] ?? key;
    }

    const pad = document.createElement('div');
    pad.className = 'touch-keys';
    pad.hidden = true;
    document.body.append(pad);
    let active = null;      // the canvas being played

    function makeButton(entry) {
        const [key, label] = entry.split(':');
        const direction = DIRECTIONS[key];
        const button = document.createElement('button');
        button.type = 'button';
        button.className = direction ? `touch-key touch-key-${direction[0]}` : 'touch-key';
        button.textContent = direction ? direction[1] : (label ?? key);
        button.setAttribute('aria-label', direction ? direction[0] : (label ?? key));

        const send = (type, repeat = false) => active?.dispatchEvent(new KeyboardEvent(type, {
            key: key === 'Space' ? ' ' : key, code: codeFor(key), repeat, bubbles: true, cancelable: true,
        }));
        let timer = 0;
        const press = (event) => {
            event.preventDefault();                 // keep the focus on the canvas
            button.setPointerCapture(event.pointerId);
            send('keydown');
            timer = setTimeout(function again() { send('keydown', true); timer = setTimeout(again, REPEAT_EVERY); }, REPEAT_AFTER);
        };
        const release = () => { clearTimeout(timer); send('keyup'); };
        button.addEventListener('pointerdown', press);
        button.addEventListener('pointerup', release);
        button.addEventListener('pointercancel', release);
        button.addEventListener('contextmenu', (event) => event.preventDefault());   // long press
        return button;
    }

    function show(canvas) {
        if (active === canvas) return;
        active = canvas;
        const arrows = document.createElement('div'), actions = document.createElement('div');
        arrows.className = 'touch-keys-pad';
        actions.className = 'touch-keys-actions';
        for (const entry of canvas.dataset.keys.split(/\s+/)) {
            (DIRECTIONS[entry.split(':')[0]] ? arrows : actions).append(makeButton(entry));
        }
        pad.replaceChildren(arrows, actions);
        pad.hidden = false;
    }

    function hide() {
        active = null;
        pad.hidden = true;
    }

    // Leave when the demo scrolls out of view.
    const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) if (entry.target === active && !entry.isIntersecting) hide();
    });
    canvases.forEach((canvas) => {
        canvas.addEventListener('pointerdown', (event) => { if (event.pointerType !== 'mouse') show(canvas); });
        observer.observe(canvas);
    });
})();

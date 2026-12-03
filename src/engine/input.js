const MOVEMENT_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyM', 'KeyQ', 'KeyF', 'KeyR', 'KeyE']);

// A roda do mouse vira os "botões" WheelUp / WheelDown (um clique por giro), lidos com consumePress.
// Giros pequenos (trackpad, roda de alta resolução) se acumulam até WHEEL_THRESHOLD; WHEEL_COOLDOWN (ms)
// evita passar por várias armas com um único gesto.
const WHEEL_THRESHOLD = 50;
const WHEEL_COOLDOWN = 120;

export class InputHandler {
    constructor(canvas, { onLockChange, onPause, onError }) {
        this.canvas = canvas;
        this.keys = new Set();
        this.pressed = new Set();
        this.mouse = { x: 0, y: 0 };
        this.wheel = 0;
        this.lastWheel = -Infinity;
        this.events = new AbortController();
        const options = { signal: this.events.signal };
        this.onError = onError;

        window.addEventListener('keydown', event => {
            if (event.code === 'KeyP') {
                event.preventDefault();
                if (!event.repeat) onPause();
                return;
            }
            if (this.locked && (MOVEMENT_CODES.has(event.code) || /^Digit[0-9]$/.test(event.code))) {
                event.preventDefault();
                this.keys.add(event.code);
                if (!event.repeat) this.pressed.add(event.code);
            }
        }, options);
        window.addEventListener('keyup', event => this.keys.delete(event.code), options);
        document.addEventListener('mousedown', event => {
            if (this.locked && event.button === 0) {
                event.preventDefault();
                this.pressed.add('MouseLeft');
                this.keys.add('MouseLeft');
            }
        }, options);
        document.addEventListener('mouseup', event => {
            if (event.button === 0) this.keys.delete('MouseLeft');
        }, options);
        document.addEventListener('wheel', event => {
            if (!this.locked) return;
            event.preventDefault();   // não rola a página
            this.addWheel(event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? 800 : 1), event.timeStamp);
        }, { ...options, passive: false });
        document.addEventListener('mousemove', event => {
            if (this.locked) {
                this.mouse.x += event.movementX;
                this.mouse.y += event.movementY;
            }
        }, options);
        document.addEventListener('pointerlockchange', () => {
            this.reset();
            onLockChange(this.locked);
        }, options);
        document.addEventListener('pointerlockerror', () => {
            onError('Não foi possível capturar o mouse. Clique em Entrar para tentar novamente.');
        }, options);
        const loseFocus = () => {
            this.unlock();
            onLockChange(false);
        };
        window.addEventListener('blur', loseFocus, options);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) loseFocus();
        }, options);
    }

    get locked() {
        return document.pointerLockElement === this.canvas;
    }

    async lock() {
        try {
            await this.canvas.requestPointerLock();
        } catch {
            this.onError('O navegador não capturou o mouse. Clique em Entrar para tentar novamente.');
        }
    }

    unlock() {
        this.reset();
        if (this.locked) document.exitPointerLock();
    }

    isPressed(code) {
        return this.keys.has(code);
    }

    consumePress(code) {
        const pressed = this.pressed.has(code);
        this.pressed.delete(code);
        return pressed;
    }

    // delta > 0 (girar para baixo) → WheelDown; delta < 0 (para cima) → WheelUp.
    addWheel(delta, now = performance.now()) {
        this.wheel += delta;
        if (Math.abs(this.wheel) < WHEEL_THRESHOLD) return;
        const code = this.wheel > 0 ? 'WheelDown' : 'WheelUp';
        this.wheel = 0;
        if (now - this.lastWheel < WHEEL_COOLDOWN) return;
        this.lastWheel = now;
        this.pressed.add(code);
    }

    getMouseDelta() {
        const delta = this.mouse;
        this.mouse = { x: 0, y: 0 };
        return delta;
    }

    reset() {
        this.keys.clear();
        this.pressed.clear();
        this.mouse = { x: 0, y: 0 };
        this.wheel = 0;
        this.lastWheel = -Infinity;
    }

    dispose() {
        this.events.abort();
        this.unlock();
    }
}

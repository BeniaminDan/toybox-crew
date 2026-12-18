const TAP_SLOP = 8; // pixels a finger can wander and still count as a tap
const REST = 0.12; // seconds still before letting go: no fling
const WHEEL = 0.0012; // zoom per wheel step

// Turns pointer events into what the toy cares about: a press (which the toy may take, for a
// block or the builder, then gets the drag and the let-go), a tap, a drag on empty space to
// turn the camera, two fingers (or the right mouse button, or Shift) to move it about, and a
// pinch or wheel to zoom.
export class Gestures {
    #down = new Map();
    #pinch = 0;

    constructor(canvas, handlers) {
        this.handlers = handlers;
        canvas.addEventListener("pointerdown", (e) => this.#press(e, canvas));
        canvas.addEventListener("pointermove", (e) => this.#move(e));
        canvas.addEventListener("pointerup", (e) => this.#lift(e, false));
        canvas.addEventListener("pointercancel", (e) => this.#lift(e, true));
        canvas.addEventListener("lostpointercapture", (e) => this.#lift(e, true));
        canvas.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && handlers.hover(null));
        canvas.addEventListener("contextmenu", (e) => e.preventDefault());
        canvas.addEventListener(
            "wheel",
            (e) => {
                e.preventDefault();
                handlers.zoom(Math.exp(-e.deltaY * WHEEL));
            },
            { passive: false },
        );
    }

    #press(e, canvas) {
        canvas.setPointerCapture?.(e.pointerId);
        const first = this.#down.size === 0;
        const panning = e.pointerType === "mouse" && (e.button === 1 || e.button === 2 || e.shiftKey);
        const taken = first && !panning && this.handlers.press(e.clientX, e.clientY);
        this.#down.set(e.pointerId, {
            x: e.clientX,
            y: e.clientY,
            from: [e.clientX, e.clientY],
            at: e.timeStamp,
            taken,
            panning,
            moved: false,
        });
        if (this.#down.size === 2) {
            // a second finger: whatever the first one held is let go, and the pair pinch
            for (const other of this.#down.values()) {
                if (other.taken) this.handlers.drop(other.x, other.y, false);
                other.taken = false;
            }
            this.#pinch = this.#spread();
            this.handlers.grab();
        }
    }

    #move(e) {
        if (e.pointerType === "mouse" && !this.#down.size) this.handlers.hover(e.clientX, e.clientY);
        const p = this.#down.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        const seconds = Math.max(0.001, (e.timeStamp - p.at) / 1000);
        p.x = e.clientX;
        p.y = e.clientY;
        p.at = e.timeStamp;
        if (this.#down.size >= 2) {
            const spread = this.#spread();
            if (this.#pinch > 0 && spread > 0) this.handlers.zoom(spread / this.#pinch);
            this.#pinch = spread;
            this.handlers.pan(dx / 2, dy / 2);
            return;
        }
        if (p.panning) {
            this.handlers.grab();
            this.handlers.pan(dx, dy);
            p.moved = true;
            return;
        }
        if (p.taken) {
            if (Math.hypot(p.x - p.from[0], p.y - p.from[1]) > TAP_SLOP) p.moved = true;
            if (p.moved) this.handlers.hold(p.x, p.y, seconds);
            return;
        }
        if (!p.moved && Math.hypot(p.x - p.from[0], p.y - p.from[1]) > TAP_SLOP) {
            p.moved = true;
            this.handlers.grab();
        }
        if (p.moved) this.handlers.turn(dx, dy, seconds);
    }

    #lift(e, cancelled) {
        const p = this.#down.get(e.pointerId);
        if (!p) return;
        this.#down.delete(e.pointerId);
        if (this.#down.size === 1) {
            // one finger of a pinch left: carry on moving about with it, without a jump
            const [other] = this.#down.values();
            other.moved = true;
            other.taken = false;
            other.panning = true;
            return;
        }
        if (p.panning) this.handlers.release(true);
        else if (p.taken) this.handlers.drop(e.clientX, e.clientY, !p.moved && !cancelled);
        else if (p.moved) this.handlers.release((e.timeStamp - p.at) / 1000 > REST);
        else if (!cancelled) this.handlers.tap(e.clientX, e.clientY);
        else this.handlers.release(true);
    }

    #spread() {
        const [a, b] = this.#down.values();
        return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    }
}

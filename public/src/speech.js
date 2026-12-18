import { vec } from "./vec.js";

const SHOW = 1.6; // seconds a line stays up, plus a little per letter
const PER_LETTER = 0.04;
const ABOVE = 1.02; // metres above a builder's feet his bubble hangs
const EDGE = 8; // pixels a bubble keeps from the screen's edge
const GAP = 4; // pixels between two bubbles
const TAIL_ROOM = 22; // pixels at each end of a bubble the tail stays off, clear of the round corners

// A speech bubble over a builder: a plain page element moved to follow it each frame.
class Speech {
    #left = 0;

    constructor(host) {
        this.el = document.createElement("p");
        this.el.className = "speech";
        this.el.setAttribute("aria-live", "polite");
        host.append(this.el);
    }

    say(words, seconds) {
        this.el.textContent = words;
        this.#left = seconds ?? SHOW + words.length * PER_LETTER;
        this.el.classList.remove("pop");
        void this.el.offsetWidth; // restart the pop
        this.el.classList.add("pop", "shown");
    }

    get shown() {
        return this.el.classList.contains("shown");
    }

    clear() {
        this.#left = 0;
        this.el.classList.remove("shown");
    }

    // `spot` is where it hangs on screen, in pixels; `tail` how far the speaker is from its
    // middle, when it had to move to stay on screen.
    update(seconds, spot, tail = 0) {
        this.#left -= seconds;
        if (this.#left <= 0) this.el.classList.remove("shown");
        if (!spot) return;
        this.el.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px) translate(-50%, -100%)`;
        this.el.style.setProperty("--tail", `${Math.round(tail)}px`);
    }
}

// The crew's bubbles, one per builder who has spoken, kept on screen and out of each other's way.
export class Bubbles {
    #host;
    #camera;
    #clear; // { top }: screen pixels kept clear for the corner buttons
    #bubbles = new Map(); // builder -> Speech

    constructor(host, camera, clear) {
        this.#host = host;
        this.#camera = camera;
        this.#clear = clear;
    }

    say(builder, words) {
        let bubble = this.#bubbles.get(builder);
        if (!bubble) {
            bubble = new Speech(this.#host);
            this.#bubbles.set(builder, bubble);
        }
        bubble.say(words);
    }

    // A builder left: his bubble goes too.
    remove(builder) {
        this.#bubbles.get(builder)?.el.remove();
        this.#bubbles.delete(builder);
    }

    removeAll() {
        for (const bubble of this.#bubbles.values()) bubble.el.remove();
        this.#bubbles.clear();
    }

    // Each bubble hangs over its builder, kept on screen and clear of the bars. When two would
    // overlap, the lower one stays and the other moves up above it, again until none do; its
    // tail still points at its builder.
    update(seconds) {
        const spots = [];
        for (const [b, bubble] of this.#bubbles) {
            const at = this.#camera.project(vec(b.x, b.lift + ABOVE, b.z));
            if (!at) bubble.update(seconds, null);
            else
                spots.push({
                    bubble,
                    at,
                    spot: { ...at },
                    width: bubble.el.offsetWidth,
                    height: bubble.el.offsetHeight,
                    shown: bubble.shown,
                });
        }
        const width = innerWidth;
        for (const s of spots) {
            const half = s.width / 2 + EDGE;
            s.spot.x = half * 2 > width ? width / 2 : Math.min(Math.max(s.spot.x, half), width - half);
            s.spot.y = Math.max(s.spot.y, this.#clear.top + s.height + EDGE);
        }
        const shown = spots.filter((s) => s.shown).sort((a, b) => b.spot.y - a.spot.y);
        for (let round = 0, moved = true; moved && round < shown.length; round++) {
            moved = false;
            for (let i = 1; i < shown.length; i++) {
                const s = shown[i];
                for (const p of shown.slice(0, i)) {
                    const side = Math.abs(p.spot.x - s.spot.x) < (p.width + s.width) / 2 + GAP;
                    const level = s.spot.y > p.spot.y - p.height - GAP && s.spot.y - s.height < p.spot.y + GAP;
                    if (!side || !level) continue;
                    s.spot.y = p.spot.y - p.height - GAP;
                    moved = true;
                }
            }
        }
        // no room left above: the line pushed off the top goes unsaid
        for (const s of shown) if (s.spot.y - s.height < this.#clear.top) s.bubble.clear();
        for (const s of spots) {
            const room = Math.max(0, s.width / 2 - TAIL_ROOM);
            s.bubble.update(seconds, s.spot, Math.max(-room, Math.min(room, s.at.x - s.spot.x)));
        }
    }
}

import { PLANS, supportsOf, planRadius } from "./plans.js";

// One thing the crew is building: which plan, where, and which of its blocks are in place. A
// block counts as fallen once it has slid, dropped or tipped clearly out of place.

const SLID = 0.4; // fraction of a block's depth it may slide before it's out
const DROPPED = 0.45; // fraction of a block's height it may sink
const TIPPED = 0.22; // radians of lean

const NONE = new Set();
const ON_END = Math.SQRT1_2; // half of a quarter turn about the long axis, as a quaternion part

// The turn a block in `slot` ends up with, as a quaternion: round the up axis by slot.turn,
// and stood on end first if it's a domino.
export function slotTurn(slot) {
    const c = Math.cos(slot.turn / 2);
    const s = Math.sin(slot.turn / 2);
    if (!slot.upright) return { qw: c, qx: 0, qy: s, qz: 0 };
    return { qw: c * ON_END, qx: s * ON_END, qy: s * ON_END, qz: c * ON_END };
}

export class Build {
    placed = new Map(); // plan index -> { body, x, y, z }
    #over; // plan index -> the slots resting on it

    constructor(name = "tower", x = 0, z = 0) {
        this.x = x;
        this.z = z;
        this.yaw = 0; // the whole plan's turn round the up axis
        this.name = PLANS[name] ? name : "tower";
        this.plan = PLANS[this.name];
        this.supports = supportsOf(this.plan);
        this.#over = this.plan.blocks.map((_, i) =>
            this.supports.flatMap((under, j) => (under.includes(i) ? [j] : [])),
        );
        this.radius = planRadius(this.plan); // how far the plan reaches from its middle
    }

    get label() {
        return this.plan.label;
    }

    get height() {
        return this.placed.size;
    }

    // Whether a block still to go on sits higher than `reach` (blocks `high` tall).
    highLeft(reach, high) {
        return this.plan.blocks.some((b, i) => !this.#has(i) && (b.layer + 0.5) * high > reach);
    }

    get done() {
        return this.plan.blocks.every((_, i) => this.#has(i));
    }

    // Whether slot `i` is in place, or past filling: a block knocked out from under others
    // leaves a gap nobody can lay into, so the build goes on without it.
    #has(i) {
        return this.placed.has(i) || this.#over[i].some((j) => this.placed.has(j));
    }

    get blocks() {
        return [...this.placed.values()].map((p) => p.body);
    }

    // Which plan block `body` is, or -1 if it isn't part of this build.
    indexOf(body) {
        for (const [i, p] of this.placed) if (p.body === body) return i;
        return -1;
    }

    // Where plan block `i` goes in the world, before any nudging.
    #spot(i, size) {
        const b = this.plan.blocks[i];
        const c = Math.cos(this.yaw);
        const s = Math.sin(this.yaw);
        return {
            x: this.x + b.x * c + b.z * s,
            y: b.upright ? size[0] / 2 : size[1] / 2 + b.layer * size[1],
            z: this.z + -b.x * s + b.z * c,
            turn: this.yaw + (b.quarter ? Math.PI / 2 : 0) + (b.turn ?? 0),
            upright: !!b.upright,
        };
    }

    // The next block to put on: the first missing one whose supports are all in place, skipping
    // any in `taken` (slots mates are already fetching blocks for). It goes where the plan says,
    // shifted by however far its supports have shifted, so a slightly crooked build stays
    // crooked instead of overhanging. With `ahead`, a slot whose missing supports are all taken
    // counts too, marked not `ready`, so a builder can fetch for it and wait his turn, but only one
    // step behind: a slot waiting on another waiting slot is too far off to fetch for.
    next(size, taken = NONE, ahead = false) {
        let waiting = null;
        for (let i = 0; i < this.plan.blocks.length; i++) {
            if (this.#has(i) || taken.has(i)) continue;
            const under = this.supports[i];
            if (under.every((k) => this.#has(k))) return this.#slot(i, size);
            if (ahead && waiting === null && under.every((k) => this.#has(k) || this.#comingNext(k, taken)))
                waiting = i;
        }
        return waiting === null ? null : { ...this.#spot(waiting, size), index: waiting, ready: false };
    }

    // Whether a mate is fetching the block for slot `k` and can put it straight on.
    #comingNext(k, taken) {
        return taken.has(k) && this.supports[k].every((j) => this.#has(j));
    }

    // How many can work on it at once: one for each slot that could take a block now, and one
    // more waiting his turn. More than that and they only stand about in each other's way.
    get room() {
        let open = 0;
        for (let i = 0; i < this.plan.blocks.length; i++)
            if (!this.#has(i) && this.supports[i].every((k) => this.#has(k))) open++;
        return open + 1;
    }

    // Every slot that could take a block right now, skipping any in `taken`.
    open(size, taken = NONE) {
        const list = [];
        for (let i = 0; i < this.plan.blocks.length; i++) {
            if (this.#has(i) || taken.has(i)) continue;
            if (this.supports[i].every((k) => this.#has(k))) list.push(this.#slot(i, size));
        }
        return list;
    }

    #slot(i, size) {
        const under = this.supports[i].filter((k) => this.placed.has(k));
        const spot = this.#spot(i, size);
        let dx = 0;
        let dz = 0;
        let top = -Infinity;
        for (const k of under) {
            const p = this.placed.get(k);
            const planned = this.#spot(k, size);
            dx += (p.body.x - planned.x) / under.length;
            dz += (p.body.z - planned.z) / under.length;
            top = Math.max(top, p.body.y + p.body.hy);
        }
        return {
            ...spot,
            index: i,
            x: spot.x + dx,
            y: under.length ? top + size[1] / 2 : spot.y,
            z: spot.z + dz,
            ready: true,
        };
    }

    add(body, index) {
        body.built = true;
        this.placed.set(index, { body, x: body.x, y: body.y, z: body.z, upright: !!this.plan.blocks[index].upright });
    }

    // Takes out every block that has fallen out of place. Returns the fallen bodies.
    check() {
        const fallen = [];
        for (const [i, { body, x, y, z, upright }] of this.placed) {
            // a domino stands on end: its long side is the one pointing up
            const tall = upright ? body.hx : body.hy;
            const up = upright ? body.r[3] : body.r[4];
            const slid = Math.hypot(body.x - x, body.z - z) > body.hz * 2 * SLID;
            const dropped = y - body.y > tall * 2 * DROPPED;
            const tipped = Math.acos(Math.min(1, Math.abs(up))) > TIPPED;
            if (slid || dropped || tipped || body.held) {
                body.built = false;
                this.placed.delete(i);
                fallen.push(body);
            }
        }
        return fallen;
    }

    // The top of the build (or the empty spot), for the builder to look at.
    top() {
        let best = null;
        for (const { body } of this.placed.values()) if (!best || body.y > best.y) best = body;
        return best ? { x: best.x, y: best.y + best.hy, z: best.z } : { x: this.x, y: 0.1, z: this.z };
    }

    // Where the middle of the build is, at mid height.
    get middle() {
        return { x: this.x, y: 0.3, z: this.z };
    }

    // With nothing standing, moves to clear ground: stays put if `free(x, z, radius)` says the
    // spot is clear, else tries rings round `centre`. Returns false if there's no room anywhere.
    respot(free, centre, room, turn = 0) {
        if (this.placed.size) return true;
        const reach = this.radius;
        if (free(this.x, this.z, reach)) return true;
        for (let r = 0; r <= room; r += 0.25) {
            const steps = r ? Math.round(r * 14) : 1;
            for (let i = 0; i < steps; i++) {
                const a = turn + (i / steps) * Math.PI * 2;
                const x = centre.x + Math.cos(a) * r;
                const z = centre.z + Math.sin(a) * r;
                if (free(x, z, reach)) {
                    this.x = x;
                    this.z = z;
                    return true;
                }
            }
        }
        return false;
    }

    // Faces the long side of the plan towards `eye`, so walls and bridges are seen side on.
    face(eye) {
        if (this.placed.size) return;
        this.yaw = Math.atan2(eye.x - this.x, eye.z - this.z);
    }
}

import { NavGrid } from "./navgrid.js";

// Where the crew can walk: a ground map of everything lying or standing about, redrawn a few
// times a second, and the walks planned on it. Also knows which blocks have another lying on
// them, so nobody pulls a block out from under a pile.

const EVERY = 0.2; // seconds between redraws of the map
export const BODY = 0.15; // metres of room a builder's feet need
const CARRY = 0.36; // metres a carried block needs from anything tall
const MATE = 0.17; // metres: a standing mate, seen from above
export const GAP = 0.2; // metres from a block's side he stands to pick it up
const LOW = 0.06; // metres: props lower than twice this (pallets) can be stood on at the edge
const TOES = 0.08; // and by this much

export class Walkways {
    #site;
    #in = 0;
    covered = new Set(); // blocks with another lying on top

    constructor(site, radius) {
        this.#site = site;
        this.grid = new NavGrid(radius + 0.1, radius);
        this.refresh();
    }

    update(seconds) {
        this.#in -= seconds;
        if (this.#in > 0) return;
        this.#in = EVERY;
        this.refresh();
    }

    refresh() {
        const grid = this.grid;
        const site = this.#site;
        grid.clear();
        for (const b of site.blocks) if (!b.held) grid.body(b);
        for (const b of site.world.bodies) {
            if (b.kind !== "prop") continue;
            // low things like pallets he can stand with his toes on
            if (b.hy < LOW) grid.box(b.x, b.z, b.hx - TOES, b.hz - TOES, b.r[0], -b.r[6], b.y + b.hy);
            else grid.body(b);
        }
        // the barrow parked, the ladder stood up, the delivery and where its load comes down are in
        // the way like anything else
        const { yard } = site;
        const things = [site.barrow, ...(site.ladders ?? []), yard, yard.delivery].map((t) => t?.footprint);
        for (const thing of things) {
            if (!thing) continue;
            const { x, z, across, long, high, yaw } = thing;
            grid.box(x, z, across, long, Math.cos(yaw), Math.sin(yaw), high);
        }
        this.covered.clear();
        for (const b of site.blocks) {
            if (b.held || b.built) continue; // only loose blocks are ever picked up
            for (const o of site.blocks) {
                if (Math.abs(o.x - b.x) > 0.4 || Math.abs(o.z - b.z) > 0.4) continue;
                if (o !== b && !o.held && o.y > b.y + 0.08 && o.y < b.y + 0.45 && over(o, b)) {
                    this.covered.add(b);
                    break;
                }
            }
        }
    }

    // A walk for `me` to the best of `goals` (see NavGrid.search), round blocks, builds and
    // standing mates. `carry` keeps a carried block clear of tall things, except within `near`
    // ({ x, z, r }), where it's being put down.
    route(me, goals, { carry = false, near = null } = {}) {
        const mates = [];
        const headings = [];
        for (const b of this.#site.crew) {
            if (b === me || b.teamedWith(me) || b.lift > 0.3 || b.state === "held") continue;
            if (!b.moving) mates.push({ x: b.x, z: b.z, r: MATE });
            const to = b.heading;
            if (to) headings.push(to);
        }
        // nobody picks a spot a mate is already heading for
        const free = goals.filter((g) => headings.every((h) => Math.hypot(h.x - g.x, h.z - g.z) > MATE + BODY));
        return this.grid.search(me, free, { body: BODY, carry: carry ? CARRY : 0, near, mates });
    }

    // Whether the walk ahead of `me` still has nothing in the way (mates aside).
    clear(me, path, carry, near) {
        const rules = { carry: carry ? CARRY : 0, near };
        if (!this.grid.fits(me.x, me.z, rules)) return true; // still getting out of a tight spot
        let at = me;
        for (const p of path) {
            if (!this.grid.clearLine(at, p, rules)) return false;
            at = p;
        }
        return true;
    }

    // Metres from (x, z) to the nearest thing on the ground.
    room(x, z) {
        return this.grid.room(x, z);
    }

    // Whether a carried block at (x, z) has room to turn.
    roomToCarry(x, z) {
        return this.grid.fits(x, z, { carry: CARRY });
    }
}

// Whether `o`'s middle is over `b`'s top.
function over(o, b) {
    const r = b.r;
    const dx = o.x - b.x;
    const dz = o.z - b.z;
    const lx = Math.abs(dx * r[0] + dz * r[6]);
    const lz = Math.abs(dx * r[2] + dz * r[8]);
    return lx < b.hx + 0.04 && lz < b.hz + 0.04;
}

// Spots beside each side of a box lying flat (block or slot): `gap` metres off its sides, each
// facing the box. `box` has x, z and either a turn or a body's r.
export function besides(box, hx, hz, gap = GAP, extra = 0) {
    const turn = box.r ? Math.atan2(box.r[2], box.r[8]) : box.turn;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const spots = [];
    for (const [ax, az, off] of [
        [s, c, hz],
        [-s, -c, hz],
        [c, -s, hx],
        [-c, s, hx],
    ]) {
        spots.push({ x: box.x + ax * (off + gap), z: box.z + az * (off + gap), face: box, extra });
    }
    return spots;
}

// `count` spots round `centre`, `away` metres off, each facing `face`.
export function ring(centre, away, face = centre, count = 16, extra = () => 0) {
    const spots = [];
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const x = centre.x + Math.sin(a) * away;
        const z = centre.z + Math.cos(a) * away;
        spots.push({ x, z, face, extra: extra(x, z) });
    }
    return spots;
}

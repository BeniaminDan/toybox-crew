import { chain, translation, scaling, rotationX, rotationY, rotationZ } from "./matrix.js";
import { turnBetween } from "./maths.js";

// The wheelbarrow: where it is, what's in it, and its user's hands on the handles. Parked, it's
// in the way like anything else, so nobody walks through it. A run with it is in barrow-run.js.

export const LOAD = 6; // blocks it carries
export const AHEAD = 0.88; // metres from the pusher's middle to the barrow's: his hands reach the handle ends
const SCALE = 1.3; // drawn a little big, so four blocks fit
const TIP = 0.22; // radians it tips forward about the wheel when the handles are up
const AXLE = [0.1, 0.36]; // [up, ahead] of the wheel's middle in the barrow, before SCALE
const HANDLE = 0.3; // length of a handle, before SCALE
const STEER = 4; // per second: how quickly it swings round after him
const LIFT = 4; // per second: handles up or down
export const HANDS = 0.4; // seconds to lift a block in or out
export const LOAD_FROM = 1.9; // metres from its middle a block is fetched from to load it
const KEEP = 90; // seconds a stack unloaded by a build isn't counted as mess
const FOOTPRINT = { across: 0.27, long: 0.58, back: 0, high: 0.45 }; // metres, for the walking map: handle ends to wheel
const BED = [
    [-0.1, 0.42],
    [0.1, 0.42],
    [-0.1, 0.6],
    [0.1, 0.6],
    [-0.1, 0.78],
    [0.1, 0.78],
]; // where the blocks ride: [across, up] in the barrow

// Turns a block square with `yaw`, tipped forward by `tip` radians.
export const square = (block, yaw, tip = 0) => {
    const turn = yaw + Math.PI / 2;
    const [cy, sy, ct, st] = [Math.cos(turn / 2), Math.sin(turn / 2), Math.cos(tip / 2), Math.sin(tip / 2)];
    // the turn about up, then the tip about a line parallel to the axle
    block.setTurn(cy * ct, sy * st, sy * ct, cy * st);
};

export class Barrow {
    x;
    z;
    yaw;
    home;
    user = null; // whoever is using it, from fetching it to putting it back
    pushing = false; // being wheeled about, handles up
    loading = false; // set down at a pile and being filled, so mates may help
    lifted = 0; // 0 legs down, 1 handles up
    load = [];
    #moving = []; // { block, from, t }: on its way into the bed
    #site;

    constructor(site, [x, z, turn]) {
        this.#site = site;
        this.x = x;
        this.z = z;
        this.yaw = turn;
        this.home = { x, z, yaw: turn };
    }

    get free() {
        return !this.user;
    }

    get full() {
        return this.load.length >= LOAD;
    }

    // Where its user stands to take the handles, parked here or at home.
    handles(at = this) {
        return { x: at.x - Math.sin(at.yaw) * AHEAD, z: at.z - Math.cos(at.yaw) * AHEAD, face: at };
    }

    // The ground it takes up while parked, for the walking map.
    get footprint() {
        if (this.pushing) return null;
        return {
            x: this.x - Math.sin(this.yaw) * FOOTPRINT.back,
            z: this.z - Math.cos(this.yaw) * FOOTPRINT.back,
            across: FOOTPRINT.across,
            long: FOOTPRINT.long,
            high: FOOTPRINT.high,
            yaw: this.yaw,
        };
    }

    // Blocks a builder stacked by a build a little while ago: meant to be there, not mess.
    keeps(block) {
        return block.barrowedAt !== undefined && this.#site.time - block.barrowedAt < KEEP;
    }

    // A block put in by hand, from wherever it is now.
    add(block) {
        block.held = true;
        this.#moving.push({ block, from: { x: block.x, y: block.y, z: block.z }, t: 0 });
        this.load.push(block);
    }

    // The top block, lifted out.
    take() {
        const block = this.load.pop() ?? null;
        this.#moving = this.#moving.filter((m) => m.block !== block);
        return block;
    }

    update(seconds) {
        const site = this.#site;
        // called away (or picked up) halfway: he lets go, and it stays where it is, loaded
        if (this.user && this.user.life.kind !== "barrow") this.letGo();
        // a block you took out isn't in it any more
        this.load = this.load.filter((b) => b.held && b !== site.grabbed && site.blocks.includes(b));
        this.lifted += ((this.pushing ? 1 : 0) - this.lifted) * Math.min(1, seconds * LIFT);
        if (this.pushing && this.user) {
            // it swings round after him a little late, like a real one
            const b = this.user;
            this.yaw += turnBetween(b.yaw, this.yaw) * Math.min(1, seconds * STEER);
            this.x = b.x + Math.sin(this.yaw) * AHEAD;
            this.z = b.z + Math.cos(this.yaw) * AHEAD;
        }
        for (const m of this.#moving) m.t = Math.min(1, m.t + seconds / HANDS);
        this.#moving = this.#moving.filter((m) => m.t < 1 && this.load.includes(m.block));
        this.load.forEach((block, i) => this.#hold(block, i));
    }

    // He lets go of it, and of any block in his hands (it drops where it is).
    letGo() {
        const user = this.user;
        if (user) {
            user.pushing = false;
            const block = user.holding;
            user.holding = null;
            if (block && !this.load.includes(block)) {
                block.held = false;
                this.#site.world.wakeIsland(block);
            }
        }
        this.user = null;
        this.pushing = false;
        this.loading = false;
    }

    // Keeps a loaded block in its place in the bed, or on its way there.
    #hold(block, i) {
        const [across, up] = BED[i];
        const c = Math.cos(this.yaw);
        const s = Math.sin(this.yaw);
        // its spot in the bed, swung about the wheel as the handles go up
        const tip = this.lifted * TIP;
        const dy = up * 0.82 - AXLE[0];
        const dz = 0.05 - AXLE[1];
        const ahead = (AXLE[1] + dy * Math.sin(tip) + dz * Math.cos(tip)) * SCALE;
        let x = this.x + across * SCALE * c + ahead * s;
        let y = (AXLE[0] + dy * Math.cos(tip) - dz * Math.sin(tip)) * SCALE;
        let z = this.z - across * SCALE * s + ahead * c;
        const m = this.#moving.find((n) => n.block === block);
        if (m) {
            const t = m.t;
            x = m.from.x + (x - m.from.x) * t;
            z = m.from.z + (z - m.from.z) * t;
            y = m.from.y + (y - m.from.y) * t + 0.15 * 4 * t * (1 - t);
        }
        block.x = x;
        block.y = y;
        block.z = z;
        square(block, this.yaw, m ? tip * m.t : tip);
        block.stop();
    }

    draw(p, s) {
        const base = chain(
            translation(this.x, 0, this.z),
            rotationY(this.yaw),
            translation(0, AXLE[0] * SCALE, AXLE[1] * SCALE),
            rotationX(this.lifted * TIP), // handles up, about the wheel
            translation(0, -AXLE[0] * SCALE, -AXLE[1] * SCALE),
            scaling(SCALE),
        );
        p.add(s.cube, chain(base, translation(0, 0.24, 0.05), scaling(0.42, 0.16, 0.5)), "#5d9cec");
        p.add(s.cube, chain(base, translation(0, 0.31, 0.05), scaling(0.34, 0.03, 0.42)), "#3d6fb0", false);
        p.add(s.disc, chain(base, translation(0, ...AXLE), rotationZ(Math.PI / 2), scaling(0.1, 0.06, 0.1)), "#2b2433");
        for (const side of [-1, 1]) {
            p.add(
                s.pill,
                chain(
                    base,
                    translation(side * 0.15, 0.2, -0.15),
                    rotationX(-Math.PI / 2 - 0.25),
                    scaling(0.03, HANDLE, 0.03),
                ),
                "#8a5a3c",
            );
            p.add(s.pill, chain(base, translation(side * 0.14, 0, -0.08), scaling(0.03, 0.18, 0.03)), "#8a5a3c");
        }
    }
}

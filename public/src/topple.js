// A domino run going over. Real blocks this chunky stop a chain after a few: the one falling
// hits the next one hard enough to bounce back, not to send it over. So the domino at the front
// of the run is pushed steadily, like a finger at its top, until it is past its balance point;
// then it falls by itself onto the next, which is the new front.

const SPEED_UP = 45; // radians per second squared the push turns the front domino faster by
const FASTEST = 2.6; // radians per second the push turns it at most, so it doesn't slam over
const PAST = 0.08; // radians past its balance point before the front moves on to the next
const BEHIND = 4; // dominoes behind the front still pushed if they lean on it short of their balance
const STUCK = 2.5; // seconds a domino may hold out before the push moves on without it
const DOWN = 1.1; // radians: lying down

const leanOf = (body) => Math.acos(Math.min(1, Math.abs(body.r[3])));

export class Topple {
    #world;
    #bodies; // in order along the run; missing ones are null
    #i;
    #since = 0; // seconds the front one has been pushed

    // `bodies` are a finished run's dominoes in order; `from` is the one that goes first.
    constructor(world, bodies, from = 0) {
        this.#world = world;
        this.#bodies = bodies;
        this.#i = from;
    }

    get done() {
        const last = this.#bodies.findLast((b) => b);
        return this.#i >= this.#bodies.length && (!last || last.asleep || leanOf(last) > DOWN);
    }

    // The first push, from a builder standing behind the first domino: a quick start.
    start() {
        this.update(0.05);
    }

    // Where the run has got to, for the crew to watch.
    get front() {
        return this.#bodies[Math.min(this.#i, this.#bodies.length - 1)] ?? null;
    }

    update(seconds) {
        const list = this.#bodies;
        while (this.#i < list.length && !list[this.#i]) this.#i++;
        const now = list[this.#i];
        if (!now) return;
        this.#since += seconds;
        // chunky dominoes touch the next before they are past their balance, so the few behind
        // the front that aren't past it yet are still pushed
        for (let k = this.#i; k >= Math.max(0, this.#i - BEHIND); k--) {
            const b = list[k];
            if (!b) continue;
            const tip = this.#face(b, this.#along(k));
            if (leanOf(b) < tip.balance + PAST) this.#turn(b, tip, seconds);
        }
        if (leanOf(now) > this.#touch(this.#i) || this.#since > STUCK) {
            this.#i++;
            this.#since = 0;
        }
    }

    // How far domino `i` leans when it touches the next one, or is past its balance anyway.
    #touch(i) {
        const a = this.#bodies[i];
        const b = this.#bodies[i + 1];
        const tip = this.#face(a, this.#along(i));
        if (!b) return tip.balance + PAST;
        const gap = Math.hypot(b.x - a.x, b.z - a.z) - tip.half - Math.min(b.hy, b.hz);
        return Math.min(tip.balance + PAST, Math.asin(Math.max(0, Math.min(1, gap / (2 * a.hx)))));
    }

    // The way the run goes at domino `i`, along the ground.
    #along(i) {
        const list = this.#bodies;
        const a = list[i];
        const b = list[i + 1] ?? a;
        const c = list[i - 1] ?? a;
        const dx = b === a ? a.x - c.x : b.x - a.x;
        const dz = b === a ? a.z - c.z : b.z - a.z;
        const l = Math.hypot(dx, dz) || 1;
        return { x: dx / l, z: dz / l };
    }

    // The face of a domino nearest `way`, which it tips over: pushing square to a face turns it
    // about a whole bottom edge, where a slanted push turns it on a corner and spins it round.
    #face(body, way) {
        const r = body.r;
        const y = r[1] * way.x + r[7] * way.z;
        const z = r[2] * way.x + r[8] * way.z;
        const across = Math.abs(y) >= Math.abs(z);
        const sign = Math.sign(across ? y : z) || 1;
        const fx = (across ? r[1] : r[2]) * sign;
        const fz = (across ? r[7] : r[8]) * sign;
        const l = Math.hypot(fx, fz) || 1;
        const half = across ? body.hy : body.hz;
        return { x: fx / l, z: fz / l, half, balance: Math.atan2(half, body.hx) };
    }

    // Turns it a little faster about the bottom edge of `tip`'s face.
    #turn(body, tip, seconds) {
        if (body.asleep) this.#world.wakeIsland(body);
        const { x: fx, z: fz, half } = tip;
        // turning about (fz, 0, -fx) tips the top towards (fx, fz)
        const now = body.wx * fz - body.wz * fx;
        const rate = Math.min(FASTEST, Math.max(0, now) + SPEED_UP * seconds);
        const wx = fz * rate;
        const wz = -fx * rate;
        // the edge stays put: the middle moves round it, from the edge out to the middle
        const ox = -fx * half;
        const oy = body.hx * Math.abs(body.r[3]);
        const oz = -fz * half;
        body.wx = wx;
        body.wy = 0;
        body.wz = wz;
        body.vx = -wz * oy;
        body.vy = wz * ox - wx * oz;
        body.vz = wx * oy;
    }
}

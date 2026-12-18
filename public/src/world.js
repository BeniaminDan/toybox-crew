import { Body } from "./body.js";
import { ContactList, boxOnBox, boxOnGround } from "./contacts.js";
import { prepare, solve, unstick, push, applyAt } from "./solver.js";
import { pull, cast } from "./finger.js";

// The physics: boxes fall, stack, slide, tip and tumble. A sequential impulse solver (the kind
// used by Box2D) with remembered pushes between steps, so stacks stand still instead of shivering.

export const GRAVITY = 13; // metres per second squared: a bit more than real, so falls feel snappy
const STEP = 1 / 120; // seconds per physics step
const ROUNDS = 10; // solver passes per step
const SLEEP_BELOW = 0.06; // body.motion below this counts as still
const SLEEP_AFTER = 0.5; // seconds still before a pile falls asleep
const HIT_FROM = 0.7; // metres per second: slower touches make no sound
const MOST_STEPS = 4; // steps per frame at most, so a slow frame can't snowball
const STEADY = 1.5; // per second: how quickly a built block's wobble dies away
const GENTLE = 0.6; // seconds a block set down settles without stirring what it lands on
const KNOCK = 1; // metres per second: a block settling this fast is knocking, not settling

export class World {
    bodies = [];
    ground = new Body({ size: [1, 1, 1], mass: 0, kind: "ground" });
    hits = []; // hard touches since last read: { a, b, speed, x, y, z }
    grab = null; // { body, lx, ly, lz, tx, ty, tz }
    edge = Infinity; // metres from the middle where the ground ends
    #contacts = new ContactList();
    #awake = [];
    #memory = new Map(); // pair -> the pushes between them last step, to start from
    #steps = 0;
    #left = 0;
    #anchor = { x: 0, y: 0, z: 0 };

    add(body) {
        this.bodies.push(body);
        return body;
    }

    remove(body) {
        const i = this.bodies.indexOf(body);
        if (i >= 0) this.bodies.splice(i, 1);
        if (this.grab?.body === body) this.grab = null;
    }

    // Runs as many fixed steps as `seconds` holds.
    advance(seconds) {
        this.#left = Math.min(this.#left + Math.max(0, seconds), STEP * MOST_STEPS);
        let steps = 0;
        while (this.#left >= STEP) {
            this.#left -= STEP;
            this.step(STEP);
            steps++;
        }
        return steps;
    }

    step(dt) {
        this.#steps++;
        const bodies = this.bodies;
        for (const b of bodies) {
            if (b.moves && !b.asleep) b.vy -= GRAVITY * dt;
            b.ux = b.uy = b.uz = b.tx = b.ty = b.tz = 0;
        }
        this.#findContacts();
        const list = this.#contacts;
        for (let i = 0; i < list.length; i++) prepare(list.get(i), dt);
        for (let i = 0; i < list.length; i++) this.#warmStart(list.get(i));
        for (let round = 0; round < ROUNDS; round++) {
            for (let i = 0; i < list.length; i++) {
                const c = list.get(i);
                solve(c);
                if (c.unstick > 0) unstick(c);
            }
            if (this.grab) this.#pull(dt);
        }
        this.#remember();
        for (const b of bodies) {
            if (b.moves && !b.asleep) {
                b.gentle = Math.max(0, b.gentle - dt);
                // blocks in a build are held a little steadier, so tall ones don't rock themselves over
                const keep = Math.exp(-(b.built ? STEADY : 0.05) * dt);
                b.vx *= keep;
                b.vy *= keep;
                b.vz *= keep;
                const spin = Math.exp(-(b.built ? STEADY * 2 : 0.4) * dt);
                b.wx *= spin;
                b.wy *= spin;
                b.wz *= spin;
                b.integrate(dt);
                if (b.ux || b.uy || b.uz || b.tx || b.ty || b.tz) b.nudge(dt);
            }
        }
        this.#sleep(dt);
    }

    #findContacts() {
        const list = this.#contacts;
        list.clear();
        const bodies = this.bodies;
        // only pairs with something awake in them can touch anew, and most of a site sleeps,
        // so a sleeping body is only tried against the awake ones after it in the list
        const awake = this.#awake;
        awake.length = 0;
        for (let i = 0; i < bodies.length; i++) {
            const a = bodies[i];
            a.order = i;
            if (a.moves && !a.asleep) awake.push(a);
        }
        for (const a of awake) boxOnGround(this.ground, a, list, this.edge);
        for (let i = 0; i < bodies.length; i++) {
            const a = bodies[i];
            if (a.held) continue; // carried things pass through, so a carry can't knock a build
            const aMoves = a.moves && !a.asleep;
            const others = aMoves ? bodies : awake;
            for (let j = aMoves ? i + 1 : 0; j < others.length; j++) {
                const b = others[j];
                if (b.order <= i) continue;
                if (b.held || ghosts(a, b)) continue;
                const before = list.length;
                boxOnBox(a, b, list);
                if (list.length === before) continue;
                // something awake touched a sleeping pile: the pile wakes up
                if (a.asleep && this.#stirs(b)) this.wakeIsland(a);
                if (b.asleep && this.#stirs(a)) this.wakeIsland(b);
            }
        }
    }

    #stirs(body) {
        if (body.gentle > 0 && !this.#grabbed(body)) return body.motion > KNOCK;
        return body.motion > SLEEP_BELOW * 2 || (body.moves && !body.asleep && body.still === 0);
    }

    // Wakes a body, everything asleep in the same pile, and anything asleep resting against them.
    wakeIsland(body) {
        const woken = [body];
        const island = body.asleep ? body.island : -1;
        body.wake();
        for (const b of this.bodies) {
            if (b.asleep && b.island === island) {
                b.wake();
                woken.push(b);
            }
        }
        for (let i = 0; i < woken.length; i++) {
            const w = woken[i];
            for (const b of this.bodies) {
                if (b.asleep && near(w, b)) {
                    b.wake();
                    woken.push(b);
                }
            }
        }
    }

    // A block set down gently, laid on a build or stacked: it wakes on its own and settles
    // where it is, without stirring the pile it rests on (waking a whole fortress for every
    // block laid on it made big builds slow).
    setDown(body) {
        body.wake();
        body.still = 1e-3;
        body.gentle = GENTLE;
    }

    // Starts from last step's pushes at the same spot, so a resting stack is held up at once.
    #warmStart(c) {
        const old = this.#memory.get(pairKey(c.a, c.b));
        if (!old) return;
        const local = this.#anchor;
        c.b.toLocal(c.px, c.py, c.pz, local);
        for (const o of old.points) {
            if (Math.abs(o.x - local.x) + Math.abs(o.y - local.y) + Math.abs(o.z - local.z) < 0.03) {
                c.pn = o.pn;
                c.p1 = o.p1;
                c.p2 = o.p2;
                const { nx, ny, nz } = c;
                push(
                    c,
                    nx * c.pn + c.t1x * c.p1 + c.t2x * c.p2,
                    ny * c.pn + c.t1y * c.p1 + c.t2y * c.p2,
                    nz * c.pn + c.t1z * c.p1 + c.t2z * c.p2,
                );
                return;
            }
        }
    }

    #remember() {
        // a sleeping pile's pushes are kept, so when it wakes it carries on holding itself up
        // instead of sagging and settling again, which crept big builds apart a little each time
        for (const [key, old] of this.#memory) if (!resting(old.a) || !resting(old.b)) this.#memory.delete(key);
        this.hits.length = Math.min(this.hits.length, 64);
        const list = this.#contacts;
        const local = this.#anchor;
        for (let i = 0; i < list.length; i++) {
            const c = list.get(i);
            const key = pairKey(c.a, c.b);
            let old = this.#memory.get(key);
            if (!old || old.step !== this.#steps)
                this.#memory.set(key, (old = { a: c.a, b: c.b, step: this.#steps, points: [] }));
            c.b.toLocal(c.px, c.py, c.pz, local);
            old.points.push({ x: local.x, y: local.y, z: local.z, pn: c.pn, p1: c.p1, p2: c.p2 });
            if (c.approach < -HIT_FROM && c.pn > 0) {
                this.hits.push({ a: c.a, b: c.b, speed: -c.approach, x: c.px, y: c.py, z: c.pz });
            }
        }
    }

    // Piles that have been still for a while stop being worked out until something touches them.
    #sleep(dt) {
        const bodies = this.bodies;
        const moving = bodies.filter((b) => b.moves && !b.asleep);
        if (!moving.length) return;
        for (const b of moving) b.still = b.motion < SLEEP_BELOW && !this.#grabbed(b) ? b.still + dt : 0;
        // group bodies that touch into piles
        const parent = new Map(moving.map((b) => [b, b]));
        const root = (b) => {
            while (parent.get(b) !== b) b = parent.get(b);
            return b;
        };
        const list = this.#contacts;
        for (let i = 0; i < list.length; i++) {
            const { a, b } = list.get(i);
            if (parent.has(a) && parent.has(b)) parent.set(root(a), root(b));
        }
        const calm = new Map();
        for (const b of moving) {
            const r = root(b);
            calm.set(r, Math.min(calm.get(r) ?? Infinity, b.still));
        }
        for (const b of moving) {
            const r = root(b);
            if (calm.get(r) >= SLEEP_AFTER) {
                b.asleep = true;
                b.island = r.id;
                b.stop();
            }
        }
    }

    #grabbed(b) {
        return this.grab?.body === b;
    }

    // A soft spring from the grabbed point on the body to where the finger is.
    #pull(dt) {
        const body = this.grab.body;
        if (!body.moves) return;
        if (body.asleep) this.wakeIsland(body);
        pull(this.grab, dt);
    }

    // The first body a ray hits: { body, t, x, y, z, nx, ny, nz } or null.
    cast(from, along, which = () => true) {
        return cast(this.bodies, from, along, which);
    }

    // Shoves a body at a world point (a poke). Impulse in kg m/s.
    poke(body, x, y, z, ix, iy, iz) {
        if (!body.moves) return;
        body.gentle = 0;
        this.wakeIsland(body);
        applyAt(body, x - body.x, y - body.y, z - body.z, ix, iy, iz, 1);
    }

    // True when nothing is moving.
    get calm() {
        return this.bodies.every((b) => !b.moves || b.asleep || b.motion < SLEEP_BELOW);
    }
}

const pairKey = (a, b) => a.id * 100000 + b.id;
const resting = (body) => body.asleep || !body.moves;

// Close enough that they might be touching.
function near(a, b) {
    const reach = Math.hypot(a.hx, a.hy, a.hz) + Math.hypot(b.hx, b.hy, b.hz) + 0.02;
    return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < reach * reach;
}

// Builders walk through blocks: only one flying at them (a throw, a crash) hits them, so a
// builder never shoves a block into a build.
const FLYING = 1; // metres per second
const ghosts = (a, b) => (a.kind === "builder" && passes(b)) || (b.kind === "builder" && passes(a));
const passes = (block) => block.built || Math.hypot(block.vx, block.vy, block.vz) < FLYING;

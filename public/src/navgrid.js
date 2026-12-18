import { Heap } from "./heap.js";

// A map of the ground in small squares, each knowing how far it is from the nearest thing a
// builder could bump: blocks, builds, props and the edge. Builders plan their walks on it, so
// they go round things instead of through them, and keep a carried block clear of builds.
// Pure, so tests can check that a walk never crosses a block.

const CELL = 0.07; // metres per square
const FAR = 0.45; // metres: clearance stops counting past this (the most any rule asks for)
const COMFY = 0.32; // metres of room he likes; closer than that costs a little more
const CAREFUL = 2; // how much more a squeeze costs than open ground
const TALL = 0.27; // metres: things whose top is higher than this hit a carried block
const TIGHT = 6; // how much more a step costs with a carried block brushing something tall

export class NavGrid {
    #dist;
    #from;
    #seen;
    #round = 0;
    #heap;
    #rules = null;
    #edge; // metres to the edge of the ground, the most any square can have
    #shortOf; // for each square, worked out once per search: how far his feet are inside something
    #tightOf; // and how tight his carried block is there
    #shortSeen; // the search each square's numbers are from

    // A square `half` metres each way from the middle, with ground out to `radius`.
    constructor(half, radius) {
        this.half = half;
        this.radius = radius;
        this.n = Math.ceil((2 * half) / CELL);
        const count = this.n * this.n;
        this.low = new Float32Array(count); // metres to anything at all
        this.tall = new Float32Array(count); // metres to anything a carried block would brush
        this.#dist = new Float64Array(count);
        this.#from = new Int32Array(count);
        this.#seen = new Uint32Array(count);
        this.#heap = new Heap(count);
        this.#edge = new Float32Array(count);
        this.#shortOf = new Float32Array(count);
        this.#tightOf = new Float32Array(count);
        this.#shortSeen = new Uint32Array(count);
        for (let k = 0; k < count; k++) {
            const p = this.centre(k);
            this.#edge[k] = Math.min(FAR, radius - Math.hypot(p.x, p.z));
        }
        this.clear();
    }

    index(x, z) {
        const i = Math.floor((x + this.half) / CELL);
        const j = Math.floor((z + this.half) / CELL);
        return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i;
    }

    centre(k) {
        return { x: ((k % this.n) + 0.5) * CELL - this.half, z: (Math.floor(k / this.n) + 0.5) * CELL - this.half };
    }

    // Only the edge left.
    clear() {
        this.low.set(this.#edge);
        this.tall.fill(FAR);
    }

    // A box `hx` by `hz` from its middle, turned (c, s = cos, sin of its turn), whose top is
    // `top` metres up.
    box(x, z, hx, hz, c, s, top) {
        const tall = top > TALL;
        this.#each(
            x,
            z,
            Math.hypot(hx, hz),
            (px, pz) => {
                const dx = px - x;
                const dz = pz - z;
                const lx = Math.abs(dx * c - dz * s) - hx;
                const lz = Math.abs(dx * s + dz * c) - hz;
                return lx > 0 || lz > 0 ? Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) : 0;
            },
            tall,
        );
    }

    // A body from the physics, by the footprint of its box seen from above.
    body(b) {
        const r = b.r; // row-major: column i is local axis i in the world
        const h = [b.hx, b.hy, b.hz];
        // the most level of its axes sets the turn of the footprint
        let u = 0;
        let most = -1;
        for (let i = 0; i < 3; i++) {
            const flat = Math.hypot(r[i], r[6 + i]) * h[i];
            if (flat > most) {
                most = flat;
                u = i;
            }
        }
        const len = Math.hypot(r[u], r[6 + u]) || 1;
        const c = r[u] / len;
        const s = -r[6 + u] / len;
        let hx = 0;
        let hz = 0;
        let up = 0;
        for (let i = 0; i < 3; i++) {
            hx += Math.abs(r[i] * c - r[6 + i] * s) * h[i];
            hz += Math.abs(r[i] * s + r[6 + i] * c) * h[i];
            up += Math.abs(r[3 + i]) * h[i];
        }
        this.box(b.x, b.z, hx, hz, c, s, b.y + up);
    }

    #each(x, z, size, distance, tall) {
        const n = this.n;
        const reach = size + FAR;
        const i0 = Math.max(0, Math.floor((x - reach + this.half) / CELL));
        const i1 = Math.min(n - 1, Math.floor((x + reach + this.half) / CELL));
        const j0 = Math.max(0, Math.floor((z - reach + this.half) / CELL));
        const j1 = Math.min(n - 1, Math.floor((z + reach + this.half) / CELL));
        for (let j = j0; j <= j1; j++) {
            const pz = (j + 0.5) * CELL - this.half;
            for (let i = i0; i <= i1; i++) {
                const k = j * n + i;
                const d = distance((i + 0.5) * CELL - this.half, pz);
                if (d < this.low[k]) this.low[k] = d;
                if (tall && d < this.tall[k]) this.tall[k] = d;
            }
        }
    }

    // Metres from (x, z) to the nearest thing; 0 off the map.
    room(x, z) {
        const k = this.index(x, z);
        return k < 0 ? 0 : this.low[k];
    }

    // The rules a walk keeps to:
    //   body: metres of room his feet need
    //   carry: metres of room his carried block would like from anything tall (0 if empty handed)
    //   near: { x, z, r }: inside this circle the carried block may come closer (to put it down)
    //   mates: circles { x, z, r } he keeps out of

    // How far his feet are inside something standing at square `k`: 0 if they fit.
    #short(k, x, z) {
        const q = this.#rules;
        let short = Math.max(0, q.body - this.low[k]);
        for (const m of q.mates) {
            const gap = Math.hypot(x - m.x, z - m.z) - m.r;
            if (gap < q.body) short += q.body - gap;
        }
        return short;
    }

    // How close his carried block comes to something tall there, as a share of the room it
    // likes: 0 if it's clear. He can squeeze past, but it costs.
    #tight(k, x, z) {
        const q = this.#rules;
        if (!q.carry) return 0;
        const near = q.near && (x - q.near.x) ** 2 + (z - q.near.z) ** 2 < q.near.r * q.near.r;
        const want = near ? q.carry * 0.45 : q.carry;
        return Math.max(0, want - this.tall[k]) / q.carry;
    }

    // Whether a builder following `rules` fits at (x, z), carried block and all.
    fits(x, z, rules) {
        const k = this.index(x, z);
        if (k < 0) return false;
        this.#rules = withDefaults(rules);
        return this.#short(k, x, z) === 0 && this.#tight(k, x, z) === 0;
    }

    // Whether he can walk the straight line from `a` to `b` without bumping anything.
    clearLine(a, b, rules) {
        this.#rules = withDefaults(rules);
        return this.#line(a, b);
    }

    // Feet clear all the way, and the carried block no tighter than at either end.
    #line(a, b) {
        const ka = this.index(a.x, a.z);
        const kb = this.index(b.x, b.z);
        if (ka < 0 || kb < 0) return false;
        const most = Math.max(this.#tight(ka, a.x, a.z), this.#tight(kb, b.x, b.z)) + 0.02;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        const steps = Math.max(1, Math.ceil(length / (CELL * 0.5)));
        for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const x = a.x + (b.x - a.x) * t;
            const z = a.z + (b.z - a.z) * t;
            const k = this.index(x, z);
            if (k < 0 || this.#short(k, x, z) > 0 || this.#tight(k, x, z) > most) return false;
        }
        return true;
    }

    // The cheapest walk from `from` to one of `goals` ({ x, z, extra }: extra metres added to
    // that goal's cost), keeping to `rules`. Goals where his feet wouldn't fit don't count. If
    // he starts somewhere they don't fit (something landed by him), he may only step to squares
    // that are no worse, until he's out. Returns { goal, path, cost } with the path as a few
    // corners, or null if no goal can be reached.
    search(from, goals, rules) {
        this.#rules = withDefaults(rules);
        const n = this.n;
        const wanted = new Map();
        for (const goal of goals) {
            const k = this.index(goal.x, goal.z);
            if (k < 0 || this.#short(k, goal.x, goal.z) > 0) continue;
            if (!wanted.has(k) || (wanted.get(k).extra ?? 0) > (goal.extra ?? 0)) wanted.set(k, goal);
        }
        const start = this.index(from.x, from.z);
        if (start < 0 || !wanted.size) return null;
        const round = ++this.#round;
        const dist = this.#dist;
        const seen = this.#seen;
        const heap = this.#heap;
        heap.clear();
        dist[start] = 0;
        seen[start] = round;
        this.#from[start] = -1;
        heap.push(start, 0);
        let best = -1;
        let bestCost = Infinity;
        while (heap.size) {
            const cost = heap.costs[0];
            const k = heap.pop();
            const d = dist[k];
            if (cost > d + 1e-5) continue; // a stale entry: found a cheaper way since
            if (d > bestCost) break;
            const goal = wanted.get(k);
            if (goal && d + (goal.extra ?? 0) < bestCost) {
                bestCost = d + (goal.extra ?? 0);
                best = k;
            }
            const i = k % n;
            const j = (k - i) / n;
            const here = this.#shortAt(k);
            for (let dj = -1; dj <= 1; dj++) {
                for (let di = -1; di <= 1; di++) {
                    if (!di && !dj) continue;
                    const ni = i + di;
                    const nj = j + dj;
                    if (ni < 0 || nj < 0 || ni >= n || nj >= n) continue;
                    const m = nj * n + ni;
                    const short = this.#shortAt(m);
                    if (short > here + 1e-4) continue;
                    // no cutting corners past something
                    if (di && dj && (this.#shortAt(j * n + ni) > here || this.#shortAt(nj * n + i) > here)) continue;
                    const squeeze =
                        (1 + (CAREFUL * Math.max(0, COMFY - this.low[m])) / COMFY) * (1 + TIGHT * this.#tightOf[m]);
                    const nd = d + (di && dj ? Math.SQRT2 : 1) * CELL * squeeze;
                    if (seen[m] === round && dist[m] <= nd) continue;
                    seen[m] = round;
                    dist[m] = nd;
                    this.#from[m] = k;
                    heap.push(m, nd);
                }
            }
        }
        if (best < 0) return null;
        const cells = [];
        for (let k = best; k !== -1; k = this.#from[k]) cells.push(k);
        cells.reverse();
        const goal = wanted.get(best);
        return { goal, path: this.#straighten(from, cells, goal), cost: bestCost };
    }

    // #short (and #tight, kept for the step's cost) for a square, worked out once per search.
    #shortAt(k) {
        if (this.#shortSeen[k] === this.#round) return this.#shortOf[k];
        const n = this.n;
        const x = ((k % n) + 0.5) * CELL - this.half;
        const z = (Math.floor(k / n) + 0.5) * CELL - this.half;
        const short = this.#short(k, x, z);
        this.#shortSeen[k] = this.#round;
        this.#shortOf[k] = short;
        this.#tightOf[k] = this.#tight(k, x, z);
        return short;
    }

    // Squares to corners: squares he doesn't fit in are walked one by one (he's getting out of
    // them), then from each corner on to the furthest square still in plain sight.
    #straighten(from, cells, goal) {
        const points = cells.map((k) => this.centre(k));
        points[points.length - 1] = { x: goal.x, z: goal.z };
        const path = [];
        let i = 0;
        let at = from;
        while (i < cells.length - 1 && this.#shortAt(cells[i]) > 0) {
            i++;
            path.push(points[i]);
            at = points[i];
        }
        while (i < points.length - 1) {
            let j = i + 1;
            while (j + 1 < points.length && this.#line(at, points[j + 1])) j++;
            path.push(points[j]);
            at = points[j];
            i = j;
        }
        if (!path.length) path.push({ x: goal.x, z: goal.z });
        return path;
    }
}

const NO_MATES = [];
const withDefaults = (rules) => ({ body: 0.15, carry: 0, near: null, mates: NO_MATES, ...rules });

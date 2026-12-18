import { ring, besides } from "./walkways.js";
import { carryPose } from "./builder-hands.js";
import { turnBetween } from "./maths.js";
import { AHEAD, HANDS, LOAD_FROM, square } from "./barrow.js";

// A run with the wheelbarrow, used the way it's meant to be. When a build goes up far from the
// blocks, a builder wheels the barrow over to a pile, sets it down, loads it by hand one block
// at a time, wheels it over to the build, unloads it into a neat stack there, and puts it back
// where it lives.

const SIDE = 0.74; // metres from the barrow's middle he stands to load or unload it
const TRIES = 3; // goes at walking round to the handles, when someone's in the way

// One barrow run, a step at a time. Each step returns spots to walk to, nothing while he's busy
// there, or "done". `build` is where the blocks are going; `pile` where they come from.
export class BarrowRun {
    #barrow;
    #build;
    #pile;
    #step = "handles";
    #after = "start"; // where he goes once he has the handles
    #t = 0;
    #block = null; // the block in hand, or being lifted
    #from = null; // where it was when he started lifting it
    #stack = null; // { x, z, yaw }: where the unloaded blocks go by the build
    #stacked = 0;
    #tries = 0;
    #skip = new Set(); // blocks at the pile he couldn't get round to

    constructor(barrow, build, pile) {
        this.#barrow = barrow;
        this.#build = build;
        this.#pile = pile;
    }

    // Where he goes first: round to the handles.
    get start() {
        return this.#handleSpots();
    }

    // He couldn't walk to the spots the last step gave him. At the pile he tries another block;
    // anywhere else the run is off (null).
    stuck(b) {
        if (this.#step !== "pick" || this.#from) return null;
        this.#skip.add(this.#block);
        this.#block = null;
        this.#step = "load";
        return this.#loadUp(b, b.site);
    }

    // At the handles, or just off them if someone's standing there.
    #handleSpots() {
        const h = this.#barrow.handles();
        return [h, ...ring(h, 0.2, h.face, 8)];
    }

    update(b, seconds) {
        const barrow = this.#barrow;
        const site = b.site;
        this.#t += seconds;
        b.mood = "busy";
        if (barrow.user && barrow.user !== b) return "done"; // a mate beat him to it
        if (this.#step !== "handles" && barrow.user !== b) return this.stop(b); // he was made to let go
        const steps = {
            handles: () => this.#takeHandles(b, site),
            setDown: () => this.#setDown(b),
            load: () => this.#loadUp(b, site),
            pick: () => this.#pick(b),
            drop: () => this.#dropIn(b),
            unload: () => this.#unload(b, site),
            lift: () => this.#liftOut(b),
            stack: () => this.#putDown(b, site),
            park: () => this.#park(b),
        };
        const step = steps[this.#step];
        return step ? step() : this.stop(b);
    }

    // At the handles: lifts them and wheels it off to the pile, the build, or home.
    #takeHandles(b, site) {
        const barrow = this.#barrow;
        const h = barrow.handles();
        if (Math.hypot(h.x - b.x, h.z - b.z) > 0.35) {
            // held up on the way: another go, then he gives up
            return this.#tries++ < TRIES ? this.#handleSpots() : this.stop(b);
        }
        this.#tries = 0;
        if (this.#after === "start") {
            barrow.user = b;
            b.chat("barrow");
            this.#after = barrow.load.length ? "build" : this.#pile ? "pile" : "home";
        }
        if (!site.builds.includes(this.#build)) this.#after = "home"; // the build's gone
        const where =
            this.#after === "pile"
                ? pileSpots(site, this.#pile)
                : this.#after === "build"
                  ? this.#buildSpots(site)
                  : [barrow.handles(barrow.home)];
        if (!where.length) return this.stop(b);
        if (this.#after === "home" && Math.hypot(barrow.x - barrow.home.x, barrow.z - barrow.home.z) < 0.2)
            return this.stop(b);
        barrow.pushing = true;
        b.pushing = true;
        b.pose = "push";
        this.#next(this.#after === "home" ? "park" : "setDown");
        return where;
    }

    // There: the legs go down and he lets go of the handles, then loads or unloads it.
    #setDown(b) {
        this.#letHandlesDown(b);
        if (this.#t < 0.35) return null;
        return this.#next(this.#after === "pile" ? "load" : "unload");
    }

    #letHandlesDown(b) {
        this.#barrow.pushing = false;
        b.pushing = false;
        b.pose = "rest";
    }

    // The next block from the pile: he walks round to it. Once it's full, or the pile's done,
    // back to the handles and off to the build.
    #loadUp(b, site) {
        const barrow = this.#barrow;
        if (barrow.full || !this.#nextBlock(b, site)) {
            this.#after = barrow.load.length ? "build" : "home";
            return this.#toHandles();
        }
        const block = this.#block;
        this.#next("pick");
        return besides(block, block.hx, block.hz).concat(ring(block, 0.45, block, 8));
    }

    #nextBlock(b, site) {
        const barrow = this.#barrow;
        const near = site.blocks
            .filter((k) => site.isLoose(k, b) && !site.isBuilt(k) && !barrow.keeps(k) && !this.#skip.has(k))
            .map((k) => ({ k, d: Math.hypot(k.x - barrow.x, k.z - barrow.z) }))
            .filter(({ d }) => d < LOAD_FROM)
            .sort((m, n) => m.d - n.d)[0];
        this.#block = near?.k ?? null;
        return this.#block;
    }

    // Crouches, lifts the block and stands up with it, then takes it to the barrow.
    #pick(b) {
        const block = this.#block;
        const site = b.site;
        const k = Math.min(1, this.#t / HANDS);
        b.gaze = block;
        b.crouch = 0.8 * Math.sin(Math.PI * k);
        if (!this.#from) {
            // gone, or someone else has it now
            if (block.held || !site.isLoose(block, b)) return this.#next("load");
            if (k < 0.5) return null;
            block.held = true;
            this.#from = { x: block.x, y: block.y, z: block.z };
            site.sound?.pick();
        }
        this.#follow(block, b, (k - 0.5) * 2);
        if (k < 1) return null;
        b.crouch = 0;
        b.holding = block;
        this.#next("drop");
        return this.#besideBarrow();
    }

    // Lifts it over the side into the barrow.
    #dropIn(b) {
        const barrow = this.#barrow;
        b.gaze = barrow;
        if (b.holding) {
            b.holding = null;
            if (barrow.full) {
                // mates filled it while he fetched this one: it goes down by the pile
                this.#block.held = false;
                b.site.world.wakeIsland(this.#block);
                this.#block = null;
                return this.#next("load");
            }
            barrow.add(this.#block);
        }
        b.crouch = 0.3 * Math.sin(Math.PI * Math.min(1, this.#t / HANDS));
        if (this.#t < HANDS) return null;
        b.crouch = 0;
        this.#block = null;
        return this.#next("load");
    }

    // Round to the handles to wheel it on.
    #toHandles() {
        this.#block = null; // a block he went for may have gone to a mate
        this.#next("handles");
        return this.#handleSpots();
    }

    // Spots out from the build, facing it, with room for the barrow.
    #buildSpots(site) {
        const build = this.#build;
        const away = build.radius + 0.95 + AHEAD;
        return ring(build, away, build, 20).filter((s) => roomFor(site, s, build));
    }

    // Spots round the barrow, facing it, to load or unload from.
    #besideBarrow() {
        const barrow = this.#barrow;
        return [Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, 2.4, -2.4].map((a) => ({
            x: barrow.x + Math.sin(barrow.yaw + a) * SIDE,
            z: barrow.z + Math.cos(barrow.yaw + a) * SIDE,
            face: barrow,
        }));
    }

    // At the build: picks where the stack goes, then takes the blocks out one at a time.
    #unload(b, site) {
        const barrow = this.#barrow;
        if (!barrow.load.length) {
            // straight back for another load while the build still wants one
            this.#pile = site.dispatch.pileFor(this.#build);
            this.#after = this.#pile && !site.tidy.on && !site.social.tea ? "pile" : "home";
            this.#stack = null;
            this.#stacked = 0;
            return this.#toHandles();
        }
        this.#stack ??= this.#stackSpot(site);
        if (!this.#stack) {
            this.#after = "home";
            return this.#toHandles();
        }
        this.#next("lift");
        return this.#besideBarrow();
    }

    // Beside the barrow, on the side nearest the build, clear ground for two blocks side by side.
    #stackSpot(site) {
        const barrow = this.#barrow;
        const build = this.#build;
        const spots = [Math.PI / 2, -Math.PI / 2, 1.1, -1.1, 2.1, -2.1].map((a) => ({
            x: barrow.x + Math.sin(barrow.yaw + a) * 0.8,
            z: barrow.z + Math.cos(barrow.yaw + a) * 0.8,
            yaw: barrow.yaw,
        }));
        const far = (s) => Math.hypot(s.x - build.x, s.z - build.z);
        const ok = spots.filter((s) => site.ground.isOpen(s.x, s.z, 0.28) && far(s) > build.radius + 0.25);
        ok.sort((m, n) => far(m) - far(n));
        return ok[0] ?? null;
    }

    // Lifts the top block out, then carries it to the stack.
    #liftOut(b) {
        const barrow = this.#barrow;
        b.gaze = barrow;
        if (!this.#from) {
            this.#block = barrow.take();
            if (!this.#block) return this.#next("unload");
            this.#from = { x: this.#block.x, y: this.#block.y, z: this.#block.z };
        }
        const k = Math.min(1, this.#t / HANDS);
        b.crouch = 0.3 * Math.sin(Math.PI * k);
        this.#follow(this.#block, b, k);
        if (k < 1) return null;
        b.holding = this.#block;
        this.#next("stack");
        const s = this.#stack;
        return ring(s, 0.5, s, 10);
    }

    // Sets it down square on the stack: two side by side, then two on top.
    #putDown(b, site) {
        const block = this.#block;
        const s = this.#stack;
        const side = this.#stacked % 2 ? 0.105 : -0.105;
        const layer = Math.floor(this.#stacked / 2);
        const to = {
            x: s.x + side * Math.cos(s.yaw),
            y: block.hy * (1 + layer * 2) + 0.002,
            z: s.z - side * Math.sin(s.yaw),
        };
        if (b.holding) {
            b.holding = null;
            this.#from = { x: block.x, y: block.y, z: block.z };
        }
        const k = Math.min(1, this.#t / HANDS);
        b.gaze = s;
        b.crouch = 0.6 * Math.sin(Math.PI * k);
        block.x = this.#from.x + (to.x - this.#from.x) * k;
        block.y = this.#from.y + (to.y - this.#from.y) * k + 0.08 * Math.sin(Math.PI * k);
        block.z = this.#from.z + (to.z - this.#from.z) * k;
        square(block, s.yaw);
        block.stop();
        if (k < 1) return null;
        b.crouch = 0;
        block.held = false;
        block.barrowedAt = site.time;
        site.world.setDown(block);
        site.sound?.pick();
        this.#stacked++;
        this.#block = null;
        if (!this.#barrow.load.length) b.chat("tipped");
        return this.#next("unload");
    }

    // Back where it lives, set down square.
    #park(b) {
        const barrow = this.#barrow;
        this.#letHandlesDown(b);
        barrow.yaw += turnBetween(barrow.home.yaw, barrow.yaw) * 0.2;
        if (this.#t < 0.35) return null;
        Object.assign(barrow, { x: barrow.home.x, z: barrow.home.z, yaw: barrow.home.yaw });
        return this.stop(b);
    }

    // Moves a block from where he started lifting it to his hands, `k` 0..1 of the way.
    #follow(block, b, k) {
        const to = carryPose(b);
        const from = this.#from;
        k = Math.max(0, Math.min(1, k));
        block.x = from.x + (to.x - from.x) * k;
        block.y = from.y + (to.y - from.y) * k;
        block.z = from.z + (to.z - from.z) * k;
        square(block, b.yaw - Math.PI / 2);
        block.stop();
    }

    #next(step) {
        this.#step = step;
        this.#barrow.loading = step === "load" || step === "pick" || step === "drop";
        this.#t = 0;
        this.#from = null;
        return null;
    }

    // Lets go of everything. What's still in the barrow stays in it, for the next run.
    stop(b) {
        if (this.#barrow.user === b) this.#barrow.letGo();
        b.pose = "rest";
        b.crouch = 0;
        return "done";
    }
}

// Spots facing a pile, so the barrow stops just short of it, on open ground with room to walk
// round it. None if it's too hemmed in to get the barrow to.
export function pileSpots(site, pile) {
    const near = ring(pile, AHEAD + 0.75, pile, 16).filter((s) => roomFor(site, s, pile));
    return near.length ? near : ring(pile, AHEAD + 1.3, pile, 16).filter((s) => roomFor(site, s, pile));
}

// Whether the barrow, wheeled to `s` facing `to`, stands in the open with room round it.
function roomFor(site, s, to) {
    const l = Math.hypot(to.x - s.x, to.z - s.z) || 1;
    const x = s.x + ((to.x - s.x) / l) * AHEAD;
    const z = s.z + ((to.z - s.z) / l) * AHEAD;
    const ways = site.walkways;
    return Math.hypot(x, z) < site.reach - 0.9 && ways.room(x, z) > 0.28 && ways.room(s.x, s.z) > 0.22;
}

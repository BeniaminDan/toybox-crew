import { World } from "./world.js";
import { Body } from "./body.js";
import { Builder, REACH } from "./builder.js";
import { CREW, MOST_CREW } from "./crew.js";
import { PLACES, BLOCKS } from "./places.js";
import { makeProps, palletSpots } from "./props.js";
import { Social } from "./social.js";
import { Walkways } from "./walkways.js";
import { Tidy } from "./tidy.js";
import { Renewal } from "./renewal.js";
import { Yard } from "./yard.js";
import { misfit, jobCost } from "./trades.js";
import { Barrow } from "./barrow.js";
import { Ladder } from "./ladder.js";
import { vehicleDrawer } from "./vehicle-art.js";
import { Projects } from "./projects.js";
import { Wrecks } from "./wrecks.js";
import { Temper } from "./temper.js";
import { Snaps } from "./snaps.js";
import { Ground } from "./ground.js";
import { Dispatch } from "./dispatch.js";
import { apart } from "./maths.js";
import { ladderOnly } from "./builder-ladder.js";

// The whole building site: the physics, the blocks, what's being built and the crew building
// it. It hands out jobs so two builders never fetch for the same slot and tells the crew what
// happened. The rest of the site's work is in the parts it keeps, each in its own file.
// No drawing or page here, so tests can run a site on its own.

const RESPOT_EVERY = 0.5; // seconds between the slower looks round the site
const BARROW_EVERY = 2; // seconds between looks for a build that wants a barrow run
const CHAT_GAP = 6; // seconds between idle lines across the whole crew
const PRESTACKED = 3; // blocks already on the first build

export class Site {
    time = 0;
    viewer = { x: 0, y: 1, z: 4 }; // where you watch from
    sound = null;
    onSay = null; // (builder, words)
    onEvent = null; // (what, build): "done", "toppled", for the page's confetti
    recent = []; // lines said lately, so nobody repeats them
    what = ""; // the project being talked about, for lines that name it
    blocks = [];
    builds = [];
    crew = [];
    crewSize = 3;
    wrecks = new Wrecks(this);
    temper = new Temper(this);
    snaps = new Snaps(this);
    ground = new Ground(this);
    dispatch = new Dispatch(this);
    #placed = new Set();
    #later = [];
    #chatAt = 0;
    #respotIn = 0;
    #barrowIn = BARROW_EVERY;
    #workAt = null; // the build a block last went on

    constructor(placeName = "site", crew = 3, viewer = null) {
        const place = PLACES[placeName] ?? PLACES.site;
        this.place = place;
        if (viewer) this.viewer = viewer;
        this.world = new World();
        this.world.edge = place.edge;
        this.props = makeProps(place, this.world);
        this.social = new Social(this);
        // the yard's pallets full, the others with their bottom layer only
        palletSpots(place.pallets, this.size).forEach((spot, i) => {
            const pallet = Math.floor(i / 12);
            if (pallet < place.yard || i % 12 < 6) this.addBlock(...spot);
        });
        this.yard = new Yard(this);
        this.props.push(vehicleDrawer(this.yard));
        this.projects = new Projects(this);
        this.ladders = place.ladders.map((at) => new Ladder(at));
        for (const ladder of this.ladders) this.props.push((p, s) => ladder.draw(p, s));
        this.barrow = new Barrow(this, place.barrow);
        this.props.push((p, s) => this.barrow.draw(p, s));
        this.walkways = new Walkways(this, this.reach);
        this.tidy = new Tidy(this);
        this.renewal = new Renewal(this);
        this.crewSize = Math.max(1, Math.min(MOST_CREW, crew));
        const first = this.projects.start("tower");
        for (let i = 0; i < PRESTACKED && first; i++) {
            const slot = first.next(this.size);
            first.add(
                this.addBlock(slot.x, slot.y + 0.001, slot.z, slot.turn + (Math.random() - 0.5) * 0.06),
                slot.index,
            );
        }
        for (let i = 0; i < this.crewSize; i++) this.#hire();
        this.#refresh();
    }

    get size() {
        return BLOCKS[this.place.blocks].size;
    }

    // Metres from the middle the crew can walk.
    get reach() {
        return this.place.walk;
    }

    get grabbed() {
        return this.world.grab?.body ?? null;
    }

    // ---- the crew ----

    // Changes the crew size. Returns the builders who joined and left, for the page.
    setCrew(size) {
        size = Math.max(1, Math.min(MOST_CREW, size));
        this.crewSize = size;
        const joined = [];
        const left = [];
        while (this.crew.length < size) {
            const b = this.#hire();
            b.chat("hello");
            joined.push(b);
        }
        while (this.crew.length > size) {
            const b = this.crew.pop();
            b.leave();
            left.push(b);
        }
        return { joined, left };
    }

    #hire() {
        const style = CREW.find((s) => !this.crew.some((b) => b.style === s));
        const [x, z] = this.place.pallets[this.crew.length % this.place.pallets.length];
        const towards = Math.atan2(-x, -z); // from the pallet towards the middle
        const b = new Builder(this, style, x + Math.sin(towards) * 0.65, z + Math.cos(towards) * 0.65);
        this.crew.push(b);
        return b;
    }

    // ---- what the crew asks the site ----

    // The best slot for `me` to fetch a block for: one nobody else is fetching for, near him,
    // on a build with fewer hands on it.
    findJob(me) {
        if (this.social.tea && !me.carrying) return null;
        let best = null;
        let bestCost = Infinity;
        const canBoost = this.crew.some((b) => b !== me && b.state !== "held" && b.state !== "fall");
        for (const build of this.builds) {
            if (build.done || build.wrecked) continue;
            const slot = build.next(this.size, this.takenFor(build, me), true);
            if (!slot || (slot.y > REACH && !canBoost)) continue;
            if (ladderOnly(slot) && !this.ladders.some((l) => l.free)) continue; // he'd only stand waiting for it
            const hands = this.crew.filter((b) => b !== me && b.job?.build === build).length;
            if (hands >= build.room) continue; // full up: he finds other work
            const cost =
                Math.hypot(slot.x - me.x, slot.z - me.z) +
                hands * 0.8 +
                (slot.ready ? 0 : 3.5) +
                jobCost(me.style, me.skill, slot.y > REACH) -
                (build.height ? 0.3 : 0);
            if (cost < bestCost) {
                bestCost = cost;
                best = { build, slot };
            }
        }
        return best;
    }

    // Slots of `build` that mates other than `me` are fetching blocks for.
    takenFor(build, me) {
        const taken = new Set();
        for (const b of this.crew) if (b !== me && b.job?.build === build) taken.add(b.job.index);
        return taken;
    }

    // A block lying about, still, low enough to reach, with nothing on top of it, and not
    // anyone else's. `mine` is for a block he's already after, which may roll a little more.
    // Blocks of a build being taken apart count once they're free to lift off.
    isLoose(block, me, mine = false) {
        if (block.held || block === this.grabbed) return false;
        if (this.#placed.has(block) && !this.renewal.takeable(block)) return false;
        if (block.motion > (mine ? 0.4 : 0.25) || block.y > REACH - 0.05) return false;
        if (this.walkways.covered.has(block)) return false;
        return !this.crew.some((b) => b !== me && b.target === block);
    }

    // Someone already asking for a boost, other than `me`, that nobody is helping yet.
    askerFor(me) {
        return this.crew.find((b) => b !== me && b.state === "ask" && !b.helper) ?? null;
    }

    // Where the work is, for the camera to drift towards: between the build a block last went
    // on and the middle of whoever's busy.
    busiest() {
        const busy = this.crew.filter((b) => b.state !== "rest");
        if (!busy.length) return this.#workAt;
        const x = busy.reduce((n, b) => n + b.x, 0) / busy.length;
        const z = busy.reduce((n, b) => n + b.z, 0) / busy.length;
        return this.#workAt ? { x: (x + this.#workAt.x) / 2, z: (z + this.#workAt.z) / 2 } : { x, z };
    }

    nearestMate(me, ok = () => true) {
        return this.bestFor(null, me, ok);
    }

    // Whoever's best to do `task` at `me`: near, and of the right trade for it.
    bestFor(task, me, ok = () => true) {
        let best = null;
        let least = Infinity;
        for (const b of this.crew) {
            if (b === me || !ok(b)) continue;
            const cost = apart(b, me) + (task ? misfit(b.style, task) : 0);
            if (cost < least) [best, least] = [b, cost];
        }
        return best;
    }

    nearestBuild(me, ok = (build) => build.height > 0) {
        let best = null;
        for (const build of this.builds) {
            if (!ok(build)) continue;
            if (!best || apart(build, me) < apart(best, me)) best = build;
        }
        return best;
    }

    say(builder, words) {
        this.#chatAt = Math.max(this.#chatAt, this.time);
        this.onSay?.(builder, words);
    }

    // Whether an idle builder may pipe up now: one line now and then for the whole crew.
    mayChat() {
        if (this.time < this.#chatAt + CHAT_GAP || Math.random() > 0.01) return false;
        this.#chatAt = this.time + Math.random() * 6;
        return true;
    }

    // ---- what the crew tells the site ----

    // A block went on `build`: by `builder`, or slid in by you if there's no builder.
    placed(build, builder) {
        this.#placed.add(build.blocks.at(-1));
        this.#workAt = { x: build.x, z: build.z };
        const total = build.plan.blocks.length;
        builder ??= this.nearestMate(build, (b) => !b.busy);
        if (!build.done) {
            if (build.plan.big && build.height === Math.ceil(total / 2)) {
                this.what = build.label;
                builder?.chat("halfway");
            } else if (Math.random() < 0.12) builder?.chat("placing");
            return;
        }
        build.finished = true;
        build.doneAt = this.time;
        build.flag = builder?.style.vest ?? "#f78154";
        // a domino run's blocks in the order they go over
        build.order = build.plan.blocks
            .map((b, i) => ({ run: b.run ?? i, body: build.placed.get(i)?.body ?? null }))
            .sort((a, b) => a.run - b.run)
            .map((b) => b.body);
        this.onEvent?.("done", build);
        if (build.plan.big) this.sound?.cheer();
        if (build.plan.topple) this.later(1.8, () => this.wrecks.countdown(build));
        this.temper.finished(build, builder);
        if (builder) this.projects.holdOff();
    }

    // A build is gone: its blocks are loose again.
    remove(build) {
        for (const b of build.blocks) b.built = false;
        this.builds = this.builds.filter((b) => b !== build);
        this.projects.holdOff(1);
        this.#refresh();
    }

    isBuilt(block) {
        return this.#placed.has(block);
    }

    // ---- every frame ----

    update(seconds) {
        this.time += seconds;
        this.snaps.update(seconds);
        this.world.advance(seconds);
        this.#refresh();
        this.walkways.update(seconds);
        this.#listen();
        this.social.update();
        for (const b of this.crew) b.update(seconds);
        this.dispatch.sendHelp();
        this.dispatch.keepApart();
        this.#checkBuilds();
        this.wrecks.update(seconds);
        this.yard.update(seconds);
        for (const ladder of this.ladders) ladder.update(seconds);
        this.barrow.update(seconds);
        this.temper.update(seconds);
        this.#runLater();
        this.#respotIn -= seconds;
        if (this.#respotIn <= 0) {
            this.#respotIn = RESPOT_EVERY;
            this.projects.respot();
            this.wrecks.forget();
            this.wrecks.unstick();
            this.projects.update(RESPOT_EVERY);
            this.temper.maybeToss();
            this.tidy.update();
        }
        this.#barrowIn -= seconds;
        if (this.#barrowIn <= 0) {
            this.#barrowIn = BARROW_EVERY;
            this.dispatch.sendBarrow();
            this.dispatch.stowLadder();
        }
        this.ground.returnLost();
    }

    later(seconds, run) {
        this.#later.push({ at: this.time + seconds, run });
    }

    #runLater() {
        const due = this.#later.filter((l) => l.at <= this.time);
        if (!due.length) return;
        this.#later = this.#later.filter((l) => l.at > this.time);
        for (const l of due) l.run();
    }

    #refresh() {
        this.#placed.clear();
        for (const build of this.builds) for (const b of build.blocks) this.#placed.add(b);
    }

    // Knock sounds, and bonks when a block lands on a builder.
    #listen() {
        const hits = this.world.hits.sort((a, b) => b.speed - a.speed);
        let played = 0;
        for (const hit of hits) {
            const block = hit.a.kind === "block" ? hit.a : hit.b.kind === "block" ? hit.b : null;
            const other = block === hit.a ? hit.b : hit.a;
            if (other.kind === "builder" && block && other.owner?.bonked(hit.speed)) this.temper.bonked(other.owner);
            if (block && played < 4) {
                played++;
                this.sound?.knock(block.style, hit.speed, other.kind === "ground");
            }
        }
        hits.length = 0;
    }

    #checkBuilds() {
        for (const build of this.builds) {
            const fell = build.check();
            if (build.salvage && fell.length) build.takenAt = this.time;
            if (build.salvage && !build.height) {
                this.remove(build);
                this.later(0.4, () => this.social.foreman?.chat("cleared"));
                continue;
            }
            if (!fell.length) continue;
            // you knocked a finished domino run before the crew could: it goes anyway
            if (build.plan.topple && build.finished && !build.wrecked) this.wrecks.stolenPush(build, fell);
            // anything that falls while a wreck is still crashing about is part of the wreck
            else this.temper.fell(build, build.wrecked || this.wrecks.crashing);
        }
    }

    addBlock(x, y, z, turn) {
        const place = this.place;
        const b = this.world.add(
            new Body({ size: this.size, mass: place.blocks === "stone" ? 1.6 : 1, x, y, z, turn }),
        );
        b.style = place.blocks;
        b.tint = this.blocks.length;
        this.blocks.push(b);
        return b;
    }
}

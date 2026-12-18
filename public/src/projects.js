import { Build } from "./build.js";
import { Deck } from "./deck.js";
import { PLANS, planRadius } from "./plans.js";
import { LENGTH as LADDER_LENGTH } from "./ladder.js";
import { apart } from "./maths.js";

// What gets built next and where. New builds start on clear ground while there's work for the
// crew, and when the site is full, or all built, an old build comes down to make room.

const MOST_BUILDS = 11; // standing at once
const WORK = 90; // blocks still to place, across every build going, before another is started
const SHARE = 50; // the most of that one build counts for, so a huge one leaves room for small ones beside it
const NEW_BUILD_AFTER = 2.5; // seconds after the last one is finished
const SEARCH_AGAIN = 3; // seconds before looking for room again, if nothing came down
const BUILD_ROOM = 0.5; // metres between two builds, so builders fit between them
const TEA_ROOM = 1.1; // metres kept clear round the tea spot
const LANE = 0.55; // metres kept clear either side of the toy truck's way in
const WRECK_AFTER = 12; // seconds of a full site, all built, before the crew knocks one down
const ROOM_WAIT = 5; // seconds before knocking one down to make room for a big project

export class Projects {
    #site;
    #deck = new Deck();
    #newAt = 3;
    #lastSearch = null; // { at, result, builds }: the last search for room that found none
    #lane; // the toy truck's way in: [from, to]
    #full = 0; // seconds the site has been all built with no room for more
    #wanted = null; // the plan there was no room for last time

    constructor(site) {
        this.#site = site;
        const { delivery } = site.place;
        if (delivery.kind === "toy") {
            const [x, z] = delivery.home;
            this.#lane = [{ x, z }, site.yard.delivery.stopFor(null)];
        }
    }

    // How many unfinished builds to keep going at once.
    get #active() {
        const crew = this.#site.crewSize;
        return crew >= 5 ? 4 : crew >= 3 ? 3 : 2;
    }

    // No new build for `seconds`.
    holdOff(seconds = NEW_BUILD_AFTER) {
        this.#newAt = this.#site.time + seconds;
    }

    // Starts a new build of plan `name` on clear ground: ground with no rubble on it if there's
    // any, else the crew clears its ground first, the way a real site is got ready. Returns it,
    // or null if there's no room.
    start(name) {
        const site = this.#site;
        const { room } = site.place;
        const a = Math.random() * Math.PI * 2;
        const r = room * Math.sqrt(Math.random());
        const build = new Build(name, Math.cos(a) * r, Math.sin(a) * r);
        build.face(site.viewer);
        const turn = Math.random() * 6;
        const fits = (clean) => build.respot(this.#freeFor(build, clean), { x: 0, z: 0 }, room, turn);
        if (!fits(true) && !fits(false)) return null;
        site.builds.push(build);
        this.#clearGround(build);
        this.#deck.take(name);
        return build;
    }

    // Every so often: a new build if the crew needs more work, or an old one down if they're
    // stuck for room or for blocks.
    update(seconds) {
        const site = this.#site;
        const going = site.builds.filter((b) => !b.done && !b.wrecked);
        const left = going.reduce((n, b) => n + Math.min(SHARE, b.plan.blocks.length - b.height), 0);
        const ready = site.time >= this.#newAt && !site.wrecks.toppling && !site.social.tea;
        // builders standing about with nothing to do start something new
        const idle = site.crew.filter((b) => b.state === "rest" && !site.findJob(b)).length;
        const more = going.length < this.#active || (idle >= 2 && going.length < this.#active + 1);
        const wanted = ready && more && left < WORK;
        const result = wanted ? (site.builds.length < MOST_BUILDS ? this.#searched(left) : "room") : null;
        if (result instanceof Build) {
            this.#full = 0;
            this.holdOff();
            return;
        }
        // stuck: no room for what's next, or no blocks left to build with
        const starved = going.length && !site.blocks.some((b) => site.isLoose(b, null)) && site.yard.full;
        const stuck = result === "room" || (ready && !going.length) || starved;
        this.#full = stuck ? this.#full + seconds : 0;
        if (this.#full < (result === "room" ? ROOM_WAIT : WRECK_AFTER)) return;
        const old = site.renewal.choose(this.#full > WRECK_AFTER * 3, result === "room" ? this.#wanted : null);
        if (!old || site.builds.some((b) => b.wrecked && !b.plan.topple)) return;
        this.#full = 0;
        site.wrecks.bringDown(old);
    }

    // Looking for room is slow on a crowded site, so a search that found none holds a while.
    #searched(left) {
        const site = this.#site;
        const last = this.#lastSearch;
        if (last && site.time - last.at < SEARCH_AGAIN && site.builds.length === last.builds) return last.result;
        const result = this.#newProject(left);
        this.#lastSearch = result instanceof Build ? null : { at: site.time, result, builds: site.builds.length };
        return result;
    }

    // The next project from the deck that fits, announced by the foreman. Returns the build,
    // or "room" when there's no room for what's next and an old build should come down for it.
    // Right after one came down, the biggest that fits goes up in its place.
    #newProject(left) {
        const site = this.#site;
        const going = site.builds.filter((b) => !b.done);
        const choices = this.#deck.choices({
            going: new Set(site.builds.map((b) => b.name)),
            crew: site.crewSize,
            bigOk: !going.some((b) => b.plan.big && !b.plan.huge),
            hugeOk: !going.some((b) => b.plan.huge),
        });
        const renewal = site.renewal;
        if (renewal.upgrade) choices.sort((a, b) => PLANS[b].blocks.length - PLANS[a].blocks.length);
        const oldOnes = site.builds.some((b) => b.done && !b.wrecked);
        let cramped = null; // the first plan there was no room for
        let tooBig = Infinity; // no room for a plan reaching this far, so none further either
        for (const name of choices) {
            if (left && left + Math.min(SHARE, PLANS[name].blocks.length) > WORK) continue;
            const reach = planRadius(PLANS[name]);
            const build = reach < tooBig ? this.start(name) : null;
            if (!build) {
                tooBig = Math.min(tooBig, reach);
                cramped ??= name;
                if (PLANS[name].big && !oldOnes) this.#deck.skip(name);
                continue;
            }
            site.what = build.label;
            const boss = site.social.foreman;
            const better = renewal.upgrade && build.plan.blocks.length > renewal.upgrade;
            boss?.chat(better ? "upgrade" : build.plan.big ? "bigProject" : "project");
            boss?.glance(build.middle, "happy", 1.5);
            renewal.upgrade = 0;
            return build;
        }
        this.#wanted = cramped;
        // everything that could go up next is already standing: one comes down to make way
        if (!choices.length && oldOnes) return "room";
        return cramped && oldOnes ? "room" : null;
    }

    // Empty builds move off any rubble onto clear ground.
    respot() {
        const site = this.#site;
        const { room } = site.place;
        for (const build of site.builds) {
            if (build.height || site.crew.some((b) => b.job?.build === build)) continue;
            build.face(site.viewer);
            if (build.respot(this.#freeFor(build, true), { x: 0, z: 0 }, room, site.time)) continue;
            build.respot(this.#freeFor(build), { x: 0, z: 0 }, room, site.time);
            this.#clearGround(build);
        }
    }

    // Loose blocks on a build's ground go first when the crew tidies.
    #clearGround(build) {
        const site = this.#site;
        for (const b of site.blocks)
            if (!site.isBuilt(b) && apart(b, build) < build.radius + 0.15) site.tidy.blocking.add(b);
    }

    // Whether a build of radius `r` could stand at x, z: inside the room, clear of other builds,
    // props, the tea spot, the truck's way in and the barrow and ladders, and with `clean`, of
    // loose blocks too.
    #freeFor(build, clean = false) {
        const site = this.#site;
        const { room, tea } = site.place;
        const { ladders, barrow } = site;
        const props = site.world.bodies.filter((b) => b.kind === "prop");
        return (x, z, r) => {
            if (Math.hypot(x, z) > room + 1e-6) return false;
            if (Math.hypot(x - tea[0], z - tea[1]) < r + TEA_ROOM) return false;
            if (this.#lane && toSegment({ x, z }, ...this.#lane) < r + LANE) return false;
            for (const l of ladders) if (l.free && Math.hypot(l.x - x, l.z - z) < r + LADDER_LENGTH) return false;
            if (Math.hypot(barrow.x - x, barrow.z - z) < r + 0.8) return false;
            if (Math.hypot(barrow.home.x - x, barrow.home.z - z) < r + 0.8) return false;
            for (const o of site.builds)
                if (o !== build && apart(o, { x, z }) < r + o.radius + BUILD_ROOM) return false;
            for (const b of props) if (Math.hypot(b.x - x, b.z - z) < r + Math.max(b.hx, b.hz) + 0.08) return false;
            return !clean || site.blocks.every((b) => Math.hypot(b.x - x, b.z - z) > r + 0.15);
        };
    }
}

// How far `p` is from the line between `a` and `b`, along the ground.
function toSegment(p, a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
}

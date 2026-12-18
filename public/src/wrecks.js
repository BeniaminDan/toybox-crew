import { Topple } from "./topple.js";

// Builds coming down on purpose: an old one knocked over or taken apart to make room, and a
// finished domino run pushed over by the foreman. Falls while a wreck is still crashing about
// are part of it, so nobody blames you for them.

const SHOVE = 1.6; // kg m/s per kg: how hard a builder pushes an old build
const WRECK_SETTLE = 5; // seconds a wreck takes to stop knocking things over
const TOPPLE_SETTLE = 2; // seconds after the last domino before the run counts as gone
const TOPPLE_MOST = 20; // seconds a run may take: one held up by something stops there
const SALVAGE_STALL = 20; // seconds without a block lifted off before a build being taken apart is pushed over
const FORGET_WRECK = 15; // seconds a build waits to be knocked down before it's anyone's again

export class Wrecks {
    #site;
    #topple = null; // { run, build, end, at }
    #wreckAt = -99;
    #marked = new Map(); // builds a builder is off to knock down, and since when

    constructor(site) {
        this.#site = site;
    }

    get toppling() {
        return !!this.#topple;
    }

    // Whether something came down lately enough that it may still be knocking things over.
    get crashing() {
        return this.#site.time - this.#wreckAt < WRECK_SETTLE;
    }

    // An old build comes down to make room: by hand, block by block, or pushed over.
    bringDown(old) {
        const site = this.#site;
        site.what = old.label.toLowerCase();
        if (site.renewal.byHand(old)) return this.#takeApart(old);
        const builder = site.bestFor("wreck", old, (m) => !m.busy);
        if (!builder?.wreck(old)) return; // he can't get to it: try again later
        old.wrecked = true;
        site.renewal.upgrade = old.plan.blocks.length;
        this.#marked.set(old, site.time);
        site.social.foreman?.chat("knockDown");
    }

    // An old build the crew takes apart block by block, putting the blocks to use again.
    #takeApart(build) {
        const site = this.#site;
        build.wrecked = true;
        build.salvage = true;
        build.takenAt = site.time;
        site.renewal.upgrade = build.plan.blocks.length;
        const boss = site.social.foreman;
        boss?.chat("takeApart");
        boss?.glance(build.top(), "busy", 1.5);
    }

    // A builder pushes `build` over: a shove near the top, away from him. Once it's down, its
    // blocks are loose again and the build is gone.
    shove(build, builder) {
        const site = this.#site;
        this.#wreckAt = site.time;
        this.#marked.delete(build);
        site.later(0.5, () => site.crew.filter((b) => !b.busy).forEach((b, i) => b.cheer(i === 0 ? "wheee" : null)));
        const blocks = build.blocks.sort((a, b) => b.y - a.y);
        const dx = build.x - builder.x;
        const dz = build.z - builder.z;
        const l = Math.hypot(dx, dz) || 1;
        // a hard push at the top and a lighter one lower down, so it all comes down
        blocks.forEach((b, i) => {
            const k = (i < 2 ? SHOVE : b.y > 0.3 ? SHOVE * 0.35 : 0) * b.mass;
            if (k) site.world.poke(b, b.x, b.y + b.hy * 0.8, b.z, (dx / l) * k, 0, (dz / l) * k);
        });
        site.later(2.5, () => site.remove(build));
    }

    // Taking a build apart that's got stuck (nobody can get at what's left): it's pushed over
    // instead, and tidied up after.
    unstick() {
        const site = this.#site;
        for (const build of site.builds) {
            if (site.social.tea) build.takenAt = site.time; // nobody works over tea
            if (!build.salvage || site.time - build.takenAt < SALVAGE_STALL) continue;
            const builder = site.bestFor("wreck", build, (m) => !m.busy && !m.carrying);
            build.takenAt = site.time;
            if (!builder?.wreck(build)) continue;
            build.salvage = false;
            this.#marked.set(build, site.time);
        }
    }

    // A build someone set off to knock down, but never did (he was poked, or thrown): it's
    // anyone's again.
    forget() {
        const site = this.#site;
        for (const [build, at] of this.#marked) {
            if (site.time - at < FORGET_WRECK) continue;
            this.#marked.delete(build);
            // half taken apart already: back to taking it apart
            if (build.done) build.wrecked = false;
            else build.salvage = true;
            build.takenAt = site.time;
        }
    }

    // ---- domino runs ----

    // The foreman, or whoever's free, counts down and pushes a finished domino run.
    countdown(build) {
        const site = this.#site;
        if (!site.builds.includes(build) || build.wrecked || !build.done) return;
        const boss = site.social.foreman;
        const pusher = !boss.busy ? boss : site.nearestMate(build, (b) => !b.busy);
        if (!pusher?.countdown(build)) return site.later(2, () => this.countdown(build));
        this.#marked.set(build, site.time);
        build.wrecked = true;
        for (const b of site.crew) if (b !== pusher) b.glance(build.middle, "happy", 5);
    }

    // Starts a domino run going over, from domino `from`.
    topple(build, builder, from = 0) {
        const site = this.#site;
        build.wrecked = true;
        this.#marked.delete(build);
        this.#wreckAt = site.time;
        // let go of them: blocks in a build are held steady, which stopped the run after one or two
        for (const b of build.order ?? []) if (b) b.built = false;
        const run = new Topple(site.world, build.order ?? [], from);
        if (builder) run.start();
        this.#topple = { run, build, end: null, at: site.time };
        const fan = site.nearestMate(build, (b) => b !== builder && !b.busy);
        site.later(0.9, () => fan?.chat("watchIt"));
    }

    // You knocked a finished domino run before the crew could: it goes anyway.
    stolenPush(build, fell) {
        const from = Math.max(0, Math.min(...fell.map((b) => build.order.indexOf(b)).filter((i) => i >= 0)));
        this.topple(build, null, from);
        const lead = this.#site.nearestMate(build, (b) => !b.busy);
        lead?.chat("stolePush");
    }

    update(seconds) {
        const t = this.#topple;
        if (!t) return;
        const site = this.#site;
        this.#wreckAt = site.time;
        t.run.update(seconds);
        for (const b of site.crew) if (!b.busy && t.run.front) b.glance(t.run.front, "happy", 0.5);
        if (!t.run.done && site.time - t.at < TOPPLE_MOST) return;
        t.end ??= site.time + TOPPLE_SETTLE;
        if (site.time < t.end) return;
        this.#topple = null;
        site.remove(t.build);
        site.onEvent?.("toppled", t.build);
        const free = site.crew.filter((b) => !b.busy);
        free.forEach((b, i) => b.cheer(i === 0 ? "wheee" : null));
    }
}

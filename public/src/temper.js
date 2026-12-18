import { apart } from "./maths.js";

// How the crew takes what happens: crossness that builds with every crash you cause and fades
// with time, who speaks up after a fall, a block thrown back at you when they're cross enough,
// thanks when you help, and cheering when something gets finished.

const BLAME = 3; // seconds after you touch something that a fall is still your fault
const SAME_FALL = 1.5; // seconds: falls closer together than this are the same crash
const CALM_AFTER = 20; // seconds without a knock before the crew forgets one
const HAPPY_FOR = 25; // seconds the crew stays happy after finishing something
const TOSS_GAP = 30; // seconds between blocks thrown at you, at least
const THANKS_GAP = 6; // seconds between thank yous

export class Temper {
    cross = 0; // how cross the crew is: 0 calm .. 4+ furious
    #site;
    #touched = -99;
    #lastFall = -99;
    #calm = 0;
    #doneAt = -99;
    #tossAt = -99;
    #tossDue = null; // when someone means to throw a block back at you
    #helpedAt = -99;
    #helpedTimes = 0;

    constructor(site) {
        this.#site = site;
    }

    // Just finished something, so in a good mood.
    get happy() {
        return this.#site.time - this.#doneAt < HAPPY_FOR && this.cross === 0;
    }

    update(seconds) {
        this.#calm += seconds;
        if (this.#calm > CALM_AFTER && this.cross > 0) {
            this.cross--;
            this.#calm = 0;
        }
    }

    // ---- what you do ----

    touch() {
        this.#touched = this.#site.time;
    }

    // You picked a builder up.
    lifted(builder) {
        const site = this.#site;
        this.touch();
        builder.grabbed();
        for (const b of site.crew) if (b !== builder) b.glance(builder, "worried", 2.2);
        const mate = site.nearestMate(builder);
        if (mate) site.later(0.5, () => mate.chat("mateLifted", builder));
    }

    // You took a block out of a builder's hands.
    snatched(block) {
        this.touch();
        const b = this.#site.crew.find((c) => c.carrying === block);
        if (!b) return;
        b.robbed();
        block.held = false;
        b.buildFell(true, this.#crossUp(), "lead");
    }

    // You helped: the crew softens a little.
    thanks(build) {
        const site = this.#site;
        this.cross = Math.max(0, this.cross - 1);
        this.#calm = 0;
        if (site.time - this.#helpedAt < THANKS_GAP) return;
        this.#helpedAt = site.time;
        const mate = site.nearestMate(build, (b) => !b.busy) ?? site.nearestMate(build);
        mate?.glance(site.viewer, "happy", 1.5);
        mate?.chat(this.#helpedTimes++ ? "snapped" : "helped");
    }

    #crossUp() {
        const level = Math.min(this.cross, 4);
        this.cross++;
        this.#calm = 0;
        return level;
    }

    // ---- what happens ----

    // Blocks fell off `build`. Falls during a `wreck` are meant, and falls close together are
    // one crash.
    fell(build, wreck) {
        const site = this.#site;
        if (site.time - this.#lastFall > SAME_FALL && !wreck) this.#crash(build, site.time - this.#touched < BLAME);
        this.#lastFall = site.time;
    }

    // One crash: the nearest builder speaks first, the next joins in, the rest react quietly.
    #crash(build, byYou) {
        const site = this.#site;
        const order = site.crew
            .filter((b) => b.state !== "held" && b.state !== "fall")
            .sort((a, b) => apart(a, build) - apart(b, build));
        if (!byYou) {
            order[0]?.buildFell(false, 0, "lead");
            for (const b of order.slice(1)) b.glance(build.top(), "sad", 1.5);
            return;
        }
        const level = this.#crossUp();
        const lead = order[0];
        order.forEach((b, i) => {
            const voice = i === 0 ? "lead" : i === 1 ? "echo" : null;
            site.later(i * 0.3, () => site.crew.includes(b) && b.buildFell(true, level, voice, lead));
        });
        // cross enough, someone throws one back at you
        if (level >= 3 && site.time - this.#tossAt > TOSS_GAP && Math.random() < 0.7) {
            this.#tossAt = site.time;
            this.#tossDue = site.time + 3;
        }
    }

    // Once the crew has calmed from its reaction, the first free one with a block in reach throws
    // it back at you. If nobody can for a while, they think better of it.
    maybeToss() {
        const site = this.#site;
        if (this.#tossDue === null || site.time < this.#tossDue) return;
        const free = site.crew.filter((b) => !b.busy).sort(() => Math.random() - 0.5);
        if (free.some((b) => b.toss()) || site.time > this.#tossDue + 10) this.#tossDue = null;
    }

    // A builder threw a block at you.
    tossed(builder) {
        const site = this.#site;
        const mate = site.nearestMate(builder);
        if (mate) site.later(0.5, () => mate.chat("gasp", builder));
    }

    // A builder tripped and dropped his block.
    tripped(builder) {
        const site = this.#site;
        const mate = site.nearestMate(builder);
        mate?.glance(builder, "worried", 1.5);
        if (mate && Math.random() < 0.7) site.later(0.8, () => mate.chat("mateTrip", builder));
    }

    // A block landed on a builder.
    bonked(builder) {
        const site = this.#site;
        const mate = site.nearestMate(builder);
        mate?.glance(builder, "worried", 1.5);
        if (mate && Math.random() < 0.5) site.later(0.6, () => mate.chat("mateBonked", builder));
    }

    // A builder landed after being thrown: a mate goes to see he's all right.
    landed(builder) {
        const site = this.#site;
        site.later(0.9, () => {
            const mate = site.nearestMate(builder, (b) => !b.busy && b.state !== "brace");
            if (mate && site.crew.includes(builder)) mate.visit(builder);
        });
    }

    // `build` is finished, by `builder` if anyone.
    finished(build, builder) {
        const site = this.#site;
        this.#doneAt = site.time;
        if (!builder) return;
        builder.cheer("done");
        if (build.plan.big) {
            // the one who likes taking pictures comes to take one
            const fan = [...site.crew].sort((a, b) => (b.style.likes.photo ?? 0) - (a.style.likes.photo ?? 0))[0];
            site.later(2.6, () => fan?.doNow("photo", build));
        }
        for (const b of site.crew) if (b !== builder && apart(b, build) < 3) b.glance(build.top(), "happy", 2);
        const mate = site.nearestMate(builder, (b) => !b.busy);
        if (mate) site.later(0.8, () => mate.chat("mateDone", builder));
        if (site.builds.every((b) => b.done)) {
            site.later(1.6, () => {
                const free = site.crew.filter((b) => !b.busy);
                free.forEach((b, i) => b.cheer(i === 0 ? "allDone" : null));
            });
        }
    }
}

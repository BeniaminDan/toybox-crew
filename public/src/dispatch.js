import { BarrowRun, pileSpots } from "./barrow-run.js";
import { BODY } from "./walkways.js";
import { ROOM, REACH } from "./builder.js";
import { misfit } from "./trades.js";
import { apart } from "./maths.js";

// Sending the right builder where he's needed: a mate to give someone a boost, a barrow run to
// a build far from any blocks, the ladder back home. Also keeps builders off each other's toes.

const HELP_RETRY = 0.6; // seconds between looks for a mate to give a boost
const BARROW_FAR = 1; // metres past a build's edge: blocks further off are worth wheeling over
const BARROW_LEFT = 4; // blocks a build still needs, at least, to be worth a run
const PILE = 1; // metres: loose blocks this close together make a pile worth loading from

export class Dispatch {
    #site;
    #helpTried = new Map(); // builder asking for a boost -> when help was last looked for

    constructor(site) {
        this.#site = site;
    }

    // Anyone asking for a boost gets the nearest mate who's free and can get there, one with
    // empty hands first. If nobody can, whoever's standing in the way steps back.
    sendHelp() {
        const site = this.#site;
        for (const asker of site.crew) {
            if (asker.state !== "ask" || asker.helper) continue;
            if (site.time < (this.#helpTried.get(asker) ?? -99) + HELP_RETRY) continue;
            this.#helpTried.set(asker, site.time);
            const cost = (b) => apart(b, asker) + (b.carrying ? 1.5 : 0) + misfit(b.style, "boost");
            const mates = site.crew
                .filter((b) => b !== asker && !b.busy && !["react", "brace", "chat"].includes(b.state))
                .sort((a, b) => cost(a) - cost(b));
            if (mates.some((m) => m.help(asker))) continue;
            for (const m of site.crew) if (m !== asker) m.makeWay(asker.boostSpot);
        }
    }

    // Builders standing on each other's toes step apart. Walkers just pass by: shoving them
    // could leave two pushing against each other for ever.
    keepApart() {
        const crew = this.#site.crew;
        for (let i = 0; i < crew.length; i++) {
            for (let j = i + 1; j < crew.length; j++) {
                const a = crew[i];
                const b = crew[j];
                if (a.teamedWith(b) || a.state === "walk" || b.state === "walk") continue;
                const dx = b.x - a.x;
                const dz = b.z - a.z;
                const d = Math.hypot(dx, dz);
                if (d >= ROOM || d < 1e-4) continue;
                const push = (ROOM - d) * 0.2;
                if (a.planted && b.planted) continue;
                const share = a.planted ? 1 : b.planted ? 0 : 0.5;
                this.#step(a, (-dx / d) * push * (1 - share), (-dz / d) * push * (1 - share));
                this.#step(b, (dx / d) * push * share, (dz / d) * push * share);
            }
        }
    }

    // A small step aside, unless it would take him into something.
    #step(b, dx, dz) {
        const { walkways } = this.#site;
        const room = walkways.room(b.x + dx, b.z + dz);
        if (room < BODY && room < walkways.room(b.x, b.z)) return;
        b.x += dx;
        b.z += dz;
    }

    // A build going up away from the piles: whoever's free and nearest the barrow wheels a load
    // over from the nearest pile, of three blocks or more. A barrow left loaded gets its load taken on, and one
    // left out empty gets put away.
    sendBarrow() {
        const site = this.#site;
        const barrow = site.barrow;
        if (!barrow.free || site.tidy.on || site.social.tea || site.wrecks.toppling) return;
        const going = site.builds.filter((b) => !b.done && !b.wrecked);
        const send = (build, pile) => {
            const builder = site.bestFor("barrow", barrow, (m) => !m.busy && m.lift === 0 && m.life.kind !== "tea");
            builder?.doNow("barrow", new BarrowRun(barrow, build, pile));
        };
        if (barrow.load.length) {
            const build = going.sort((a, b) => apart(a, barrow) - apart(b, barrow))[0];
            return build && send(build, null);
        }
        for (const build of going) {
            const pile = this.pileFor(build);
            if (pile) return send(build, pile);
        }
        if (apart(barrow, barrow.home) > 0.3) send(null, null);
    }

    // A pile worth wheeling a load to `build` from: the nearest of three blocks or more with
    // room to get the barrow to, if piles are far enough off to be worth it and the build still
    // needs that many. Null if not.
    pileFor(build) {
        const site = this.#site;
        if (build.done || build.wrecked || build.plan.blocks.length - build.height < BARROW_LEFT) return null;
        const loose = site.blocks.filter((b) => site.isLoose(b, null) && !site.isBuilt(b) && !site.barrow.keeps(b));
        const piles = loose
            .map((b) => ({ b, d: apart(b, build) }))
            .sort((m, n) => m.d - n.d)
            .filter(({ b }) => loose.filter((o) => apart(o, b) < PILE).length >= 3);
        if (!piles.length || piles[0].d < BARROW_FAR + build.radius) return null; // handier by hand
        return piles.find(({ b }) => pileSpots(site, b).length)?.b ?? null;
    }

    // Whether a build near `p` still has blocks to go on too high to reach from the ground.
    needsLadder(p) {
        const site = this.#site;
        return site.builds.some(
            (b) => !b.done && !b.wrecked && apart(b, p) < b.radius + 1.2 && b.highLeft(REACH, site.size[1]),
        );
    }

    // A ladder left lying about, or leaning on a build that's done with it, goes back home.
    stowLadder() {
        const site = this.#site;
        if (site.social.tea) return;
        const ladder = site.ladders.find((l) => l.free && !l.atHome && !this.needsLadder(l));
        if (ladder) site.bestFor("ladder", ladder, (m) => !m.busy && m.lift === 0 && !m.life.busy)?.stowLadder(ladder);
    }
}

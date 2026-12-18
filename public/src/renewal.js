import { REACH } from "./builder.js";
import { PLANS } from "./plans.js";

// Making room for something better, the way a real site does. When there's no room for the
// next project, or nothing left to build with, the foreman picks the build that's had its day:
// old and small, and admired for a while first. Low builds are taken apart by hand and their
// blocks used again; tall ones are pushed over and tidied up after.

const ADMIRE = 60; // seconds a finished build stands before it may come down
const AGEING = 0.15; // blocks of worth a build loses for every second it has stood
const IN_REACH = REACH - 0.05; // the highest block middle he can lift off a build

export class Renewal {
    upgrade = 0; // blocks in the build that came down to make room: the next one should be bigger
    #site;

    constructor(site) {
        this.#site = site;
    }

    // The finished build to take down next, or null: one smaller than `wanted`, the plan
    // there's no room for, so what goes up is better than what came down. `urgent` when the
    // crew can't go on without one coming down, so even a new one, or a bigger one, will do.
    choose(urgent, wanted = null) {
        const site = this.#site;
        const size = wanted ? PLANS[wanted].blocks.length : Infinity;
        const old = site.builds.filter(
            (b) =>
                b.done &&
                !b.wrecked &&
                !b.plan.topple &&
                b.name !== wanted &&
                (urgent || (site.time - b.doneAt > ADMIRE && b.plan.blocks.length < size)),
        );
        const worth = (b) => b.plan.blocks.length - (site.time - b.doneAt) * AGEING;
        return old.sort((a, b) => worth(a) - worth(b))[0] ?? null;
    }

    // Whether the crew can take `build` apart by hand: every block of it within reach.
    byHand(build) {
        return build.blocks.every((b) => b.y <= IN_REACH);
    }

    get salvaging() {
        return this.#site.builds.some((b) => b.salvage);
    }

    // Blocks of builds being taken apart.
    parts() {
        return this.#site.builds.filter((b) => b.salvage).flatMap((b) => b.blocks);
    }

    // Whether `block` belongs to a build being taken apart and can be lifted off now: in
    // reach, with nothing of the build resting on it.
    takeable(block) {
        if (block.y > IN_REACH) return false;
        for (const build of this.#site.builds) {
            if (!build.salvage) continue;
            const index = build.indexOf(block);
            if (index < 0) continue;
            for (const i of build.placed.keys()) if (build.supports[i].includes(index)) return false;
            return true;
        }
        return false;
    }
}

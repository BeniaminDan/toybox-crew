import { slotTurn } from "./build.js";
import { poseOf, blend } from "./builder-hands.js";
import { EASE } from "./maths.js";

// Helping out: a block you let go of close to an open slot slides into it, and counts as
// placed, as if a builder had laid it.

const SNAP_NEAR = 0.3; // metres a slot may be off the line under your finger for a block to go in it
const SNAP_TIME = 0.3; // seconds it takes to slide in

export class Snaps {
    #site;
    #sliding = []; // { block, build, slot, from, t }

    constructor(site) {
        this.#site = site;
    }

    // The open slot nearest a line from your eye through your finger, if one is close: where a
    // block you're holding would go if you let it go now. Slots a builder is fetching for don't
    // count.
    slotNear(ray) {
        const site = this.#site;
        let best = null;
        let bestMiss = SNAP_NEAR;
        for (const build of site.builds) {
            if (build.done || build.wrecked) continue;
            for (const slot of build.open(site.size, site.takenFor(build, null))) {
                const miss = missBy(ray, slot);
                if (miss < bestMiss) {
                    bestMiss = miss;
                    best = { build, slot };
                }
            }
        }
        return best;
    }

    // You let go of a block over a slot that wants it (from slotNear): it slides into place.
    offer(block, { build, slot }) {
        const site = this.#site;
        if (block.held || site.isBuilt(block) || !build.open(site.size).some((s) => s.index === slot.index))
            return false;
        block.held = true;
        block.stop();
        this.#sliding.push({ block, build, slot, from: poseOf(block), t: 0 });
        return true;
    }

    update(seconds) {
        const site = this.#site;
        for (const snap of this.#sliding) {
            snap.t += seconds;
            const { block, build, slot } = snap;
            const to = { x: slot.x, y: slot.y + 0.002, z: slot.z, ...slotTurn(slot) };
            const pose = blend(snap.from, to, EASE.inOut(Math.min(1, snap.t / SNAP_TIME)));
            block.x = pose.x;
            block.y = pose.y;
            block.z = pose.z;
            block.setTurn(pose.qw, pose.qx, pose.qy, pose.qz);
            if (snap.t < SNAP_TIME) continue;
            block.held = false;
            site.world.setDown(block);
            if (!site.builds.includes(build) || build.placed.has(slot.index)) continue;
            build.add(block, slot.index);
            site.sound?.place(build.height);
            site.temper.thanks(build);
            site.placed(build, null);
        }
        this.#sliding = this.#sliding.filter((s) => s.t < SNAP_TIME);
    }
}

// How far point `p` is from the line `ray` ({ from, along }, along of length 1).
function missBy(ray, p) {
    const dx = p.x - ray.from.x;
    const dy = p.y - ray.from.y;
    const dz = p.z - ray.from.z;
    const t = dx * ray.along.x + dy * ray.along.y + dz * ray.along.z;
    return Math.hypot(dx - ray.along.x * t, dy - ray.along.y * t, dz - ray.along.z * t);
}

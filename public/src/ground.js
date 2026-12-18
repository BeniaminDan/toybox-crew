import { pick } from "./random.js";

// The ground and what lies on it: rubble in the way of a slot, clear spots for a tea break,
// and blocks lost off the edge, which come back on a pallet.

const SWEEP = 1.2; // kg m/s per kg: how hard a builder shoves rubble out of a slot's way
const LOST_TALK = 6; // seconds between remarks about lost blocks

export class Ground {
    #site;
    #lostTalk = -99;

    constructor(site) {
        this.#site = site;
    }

    // Loose blocks lying where a slot's block has to go.
    #blocking(slot) {
        const site = this.#site;
        return site.blocks.filter(
            (b) =>
                !b.held &&
                !site.isBuilt(b) &&
                Math.hypot(b.x - slot.x, b.z - slot.z) < 0.26 &&
                Math.abs(b.y - slot.y) < 0.15,
        );
    }

    // Whether rubble lies where `slot` goes. If so, the crew is asked to tidy it away first.
    inTheWay(slot) {
        const blocks = this.#blocking(slot);
        this.#site.tidy.inTheWay(blocks);
        return blocks.length > 0;
    }

    // A builder shoves the blocks in a slot's way aside, out away from the build.
    sweep(slot, build) {
        for (const b of this.#blocking(slot)) {
            let dx = b.x - build.x;
            let dz = b.z - build.z;
            const l = Math.hypot(dx, dz);
            if (l < 0.02) [dx, dz] = [Math.random() - 0.5, Math.random() - 0.5];
            const k = (SWEEP * b.mass) / (Math.hypot(dx, dz) || 1);
            this.#site.world.poke(b, b.x, b.y, b.z, dx * k, 0.5 * b.mass, dz * k);
        }
    }

    // Whether the ground `r` round x, z is clear of builds, blocks and props.
    isOpen(x, z, r) {
        const site = this.#site;
        return (
            site.builds.every((o) => Math.hypot(o.x - x, o.z - z) > r + o.radius) &&
            site.blocks.every((b) => Math.hypot(b.x - x, b.z - z) > r) &&
            site.world.bodies.every((b) => b.kind !== "prop" || Math.hypot(b.x - x, b.z - z) > r + Math.max(b.hx, b.hz))
        );
    }

    // Clear ground `r` round a spot as near the middle as there is, for a tea break.
    openGround(r) {
        const { plot } = this.#site.place;
        const turn = Math.random() * Math.PI * 2;
        for (let d = 0; d <= plot - r - 0.3; d += 0.2) {
            const steps = d ? Math.round(d * 12) : 1;
            for (let i = 0; i < steps; i++) {
                const a = turn + (i / steps) * Math.PI * 2;
                const x = Math.cos(a) * d;
                const z = Math.sin(a) * d;
                if (this.isOpen(x, z, r)) return { x, z };
            }
        }
        return null;
    }

    // Blocks that fell off the edge or flew too far are delivered again on a pallet.
    returnLost() {
        const site = this.#site;
        for (const b of site.blocks) {
            if (b.held || site.grabbed === b) continue;
            if (b.y > -2.5 && Math.hypot(b.x, b.z) < site.place.lost) continue;
            // into an empty pallet space if there is one, else onto a pallet's pile
            const space = site.tidy.emptiest(Infinity)[0]?.spaces[0];
            const [x, z, turn] = space ? [space.x, space.z, space.turn] : pick(site.place.pallets);
            b.x = x;
            b.z = z;
            b.y = (space?.y ?? 0.6) + 1;
            b.setTurn(Math.cos(turn / 2), 0, Math.sin(turn / 2), 0);
            b.stop();
            b.vy = -1;
            site.world.wakeIsland(b);
            site.sound?.pop();
            if (site.time - this.#lostTalk > LOST_TALK) {
                this.#lostTalk = site.time;
                pick(site.crew)?.chat(Math.random() < 0.5 ? "lost" : "delivery");
            }
        }
    }
}

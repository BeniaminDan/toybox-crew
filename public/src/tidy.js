import { PALLET, palletSpots } from "./props.js";

// Keeping the site tidy, the way a real crew does: blocks lying about off the pallets are
// rubble, and once there's too much of it the foreman calls a clean-up and everyone puts it
// back on the pallets before building on. Blocks lying where a build wants to go are moved first.

const MESS = 12; // pieces of rubble before the foreman calls a clean-up
const TIDY = 2; // pieces left when it counts as done
const NEAR = 0.1; // metres a block may be off a pallet space and still fill it
const SPACES = 12; // on each pallet: two layers of two by three
const STALLED = 20; // seconds a clean-up goes on with the mess getting no smaller before it stops
const BETWEEN = 45; // seconds after a clean-up before the foreman calls another

export class Tidy {
    on = false;
    blocking = new Set(); // rubble lying in a build's way
    #site;
    #spaces;
    #least = Infinity; // the smallest the mess has been in this clean-up
    #lessAt = 0; // when it got that small
    #endedAt = -99;

    constructor(site) {
        this.#site = site;
        const [, h] = site.size;
        this.#spaces = palletSpots(site.place.pallets, site.size).map(([x, y, z, turn], i) => ({
            x,
            y,
            z,
            turn,
            below: y > PALLET.height + h ? i - SPACES / 2 : -1, // the space under it, which must be filled first
        }));
    }

    // Loose blocks lying about off the pallets that `me` could pick up.
    rubble(me) {
        const site = this.#site;
        return site.blocks.filter(
            (b) => site.isLoose(b, me) && !site.isBuilt(b) && !this.#onPallet(b) && !site.barrow.keeps(b),
        );
    }

    // Empty pallet spaces a block could go in, no one else's, nearest `me` first and bottom
    // layer before top.
    spaces(me) {
        const spaces = this.#spaces.filter((s) => this.free(s, me));
        return spaces
            .map((s) => ({ s, cost: Math.hypot(s.x - me.x, s.z - me.z) + (s.below >= 0 ? 0.4 : 0) }))
            .sort((a, b) => a.cost - b.cost)
            .map((p) => p.s);
    }

    // Whether `space` is empty, sits on a full one, and nobody but `me` is bringing it a block.
    free(space, me) {
        const site = this.#site;
        if (this.#filled(space) || (space.below >= 0 && !this.#filled(this.#spaces[space.below]))) return false;
        return !site.yard.expects(space) && !site.crew.some((b) => b !== me && b.store === space);
    }

    // The emptiest of the first `pallets`, up to `count` of them, most empty first, each as
    // { pallet, spaces }: its index and its empty spaces, for a delivery.
    emptiest(pallets, count = 1) {
        const list = [];
        for (let i = 0; i < Math.min(this.#spaces.length, pallets * SPACES); i += SPACES) {
            const spaces = this.#spaces.slice(i, i + SPACES).filter((s) => !this.#filled(s));
            if (spaces.length) list.push({ pallet: i / SPACES, spaces });
        }
        return list.sort((a, b) => b.spaces.length - a.spaces.length).slice(0, count);
    }

    // Blocks in the way of `slot`, so the crew tidies them first.
    inTheWay(blocks) {
        for (const b of blocks) this.blocking.add(b);
    }

    // You asked for a clean-up.
    call() {
        if (this.on) return;
        const site = this.#site;
        if (this.rubble(null).length > TIDY && this.#spaces.some((s) => this.free(s, null))) this.#start();
        else site.social.foreman?.chat(this.rubble(null).length ? "palletsFull" : "alreadyTidy");
    }

    #start() {
        this.on = true;
        this.#least = Infinity;
        this.#site.social.foreman?.chat("cleanUp");
    }

    // Every half second: calls a clean-up when it's a mess, and ends it once it's tidy.
    update() {
        const site = this.#site;
        for (const b of this.blocking)
            if (b.held || !site.blocks.includes(b) || site.isBuilt(b) || this.#onPallet(b)) this.blocking.delete(b);
        const mess = this.rubble(null).length;
        const room = this.#spaces.some((s) => this.free(s, null));
        if (mess < this.#least) {
            this.#least = mess;
            this.#lessAt = site.time;
        }
        const due = site.time - this.#endedAt > BETWEEN;
        if (!this.on && due && mess >= MESS && room && !site.wrecks.toppling && !site.social.tea) {
            this.#start();
        } else if (this.on && (mess <= TIDY || !room || site.time - this.#lessAt > STALLED)) {
            this.on = false;
            this.#endedAt = site.time;
            site.social.foreman?.chat(mess <= TIDY ? "allTidy" : room ? "goodEnough" : "palletsFull");
        }
    }

    #filled(space) {
        return this.#site.blocks.some(
            (b) =>
                !b.held &&
                Math.abs(b.x - space.x) < NEAR &&
                Math.abs(b.z - space.z) < NEAR &&
                Math.abs(b.y - space.y) < NEAR,
        );
    }

    #onPallet(b) {
        if (b.y < PALLET.height + 0.03) return false;
        return this.#site.place.pallets.some(([x, z, turn]) => {
            const c = Math.cos(turn);
            const s = Math.sin(turn);
            const dx = b.x - x;
            const dz = b.z - z;
            return (
                Math.abs(dx * c - dz * s) < PALLET.width / 2 + 0.03 &&
                Math.abs(dx * s + dz * c) < PALLET.depth / 2 + 0.03
            );
        });
    }
}

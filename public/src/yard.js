import { Delivery } from "./delivery.js";
import { PALLET } from "./props.js";
import { turnBetween } from "./maths.js";

// The yard where deliveries land. It orders the lorry (or toy truck, or balloon) when blocks run
// low or you ask, and sends someone to wave it in. The blocks ride on the back in packs laid out
// the way they'll sit on the pallets, and a small crane lifts each pack off, swings it over and
// lowers it onto its pallet. The balloon lowers its net straight down.

const MOST_BLOCKS = 400; // on the whole site, so a phone keeps up
const LOW = 10; // blocks free to pick up before a delivery is ordered
const GAP = 12; // seconds between deliveries at least
const CLEAR = 0.55; // metres a pack is lifted above the higher of the bed and the pallet
// Seconds for each part of unloading: hook over the pack, up, swing, down, let go, then the
// crane folded away and a moment before it leaves.
const STEPS = { reach: 0.7, up: 0.6, swing: 1.1, down: 0.8, free: 0.4, fold: 0.7, settle: 0.8 };
const KEEP_OUT = 0.2; // metres round a pack's landing spot nobody walks while it's lifted
const NAMES = { lorry: "lorry", toy: "toy truck", balloon: "balloon" };

const ease = (t) => t * t * (3 - 2 * t);

// `t` of the way round from angle `a` to angle `b`, the short way.
const slew = (a, b, t) => a + turnBetween(b, a) * t;

export class Yard {
    delivery;
    hook = null; // where the crane's hook is, { x, y, z }, null when folded
    pack = null; // the pack on the hook, for the straps: { x, y, z, yaw, high }
    #site;
    #orderedAt = -99;
    #packs = []; // { blocks: [{ block, x, y, z, turn }], pallet: { x, z, turn }, high }
    #coming = new Set(); // pallet spaces a pack is on its way to
    #lifting = 0; // which pack the crane is on
    #step = "wait";
    #t = 0;
    #from = null; // where the pack or hook was when this step began

    constructor(site) {
        this.#site = site;
        this.delivery = new Delivery(site.place);
    }

    get full() {
        return this.#site.blocks.length >= MOST_BLOCKS;
    }

    // Where the next pack lands while the crane is lifting it: everyone keeps out from under it.
    get footprint() {
        const pack = this.#packs[this.#lifting];
        if (!pack || this.delivery.state !== "stopped" || this.#step === "free") return null;
        const { x, z, turn } = pack.pallet;
        return { x, z, across: pack.half[0] + KEEP_OUT, long: pack.half[1] + KEEP_OUT, high: 2, yaw: turn };
    }

    // Whether a pack is on its way to `space`, so nobody else fills it.
    expects(space) {
        return this.#coming.has(space);
    }

    // Orders a delivery. `asked` when you pressed for one, so the crew answers either way.
    order(asked = false) {
        const site = this.#site;
        const boss = site.social.foreman;
        if (this.delivery.busy) return asked && boss?.chat("onItsWay");
        const groups = this.full ? [] : site.tidy.emptiest(site.place.yard, this.delivery.capacity);
        if (!groups.length) return asked && boss?.chat("fullUp");
        let room = MOST_BLOCKS - site.blocks.length;
        this.#packs = groups.map(({ pallet, spaces }) => {
            const [x, z, turn] = site.place.pallets[pallet];
            const pack = { pallet: { x, z, turn }, blocks: [], high: 0, half: [0, 0] };
            const c = Math.cos(turn);
            const s = Math.sin(turn);
            for (const space of spaces.slice(0, Math.max(0, room))) {
                // the space in the pallet's own frame, so the pack keeps its layout on the bed
                const dx = space.x - x;
                const dz = space.z - z;
                const up = space.y - PALLET.height;
                const block = site.addBlock(space.x, -5, space.z, space.turn);
                block.held = true;
                pack.blocks.push({
                    block,
                    space,
                    x: dx * c - dz * s,
                    y: up,
                    z: dx * s + dz * c,
                    turn: space.turn - turn,
                });
                const [w, h, d] = site.size;
                pack.high = Math.max(pack.high, up + h / 2);
                const last = pack.blocks.at(-1);
                pack.half = [
                    Math.max(pack.half[0], Math.abs(last.x) + w / 2),
                    Math.max(pack.half[1], Math.abs(last.z) + d / 2),
                ];
                this.#coming.add(space);
                room--;
            }
            return pack;
        });
        this.#packs = this.#packs.filter((p) => p.blocks.length);
        if (!this.#packs.length) return asked && boss?.chat("fullUp");
        const middle = {
            x: this.#packs.reduce((n, p) => n + p.pallet.x, 0) / this.#packs.length,
            z: this.#packs.reduce((n, p) => n + p.pallet.z, 0) / this.#packs.length,
        };
        if (this.delivery.kind === "balloon") Object.assign(middle, this.#packs[0].pallet);
        this.delivery.order(middle);
        this.#ride();
        this.#orderedAt = site.time;
        this.#lifting = 0;
        this.#step = "wait";
        site.what = NAMES[this.delivery.kind];
        boss?.chat("deliveryComing");
        // whoever's free and nearest goes to wave it in
        const stop = this.delivery.stopFor(middle);
        const guide = site.bestFor("guide", stop, (b) => !b.busy && !b.carrying);
        guide?.doNow("guide", stop);
    }

    update(seconds) {
        const site = this.#site;
        const event = this.delivery.update(seconds);
        if (event === "stopped") {
            site.sound?.land();
            this.#begin(this.#packs.length ? "reach" : "fold");
        }
        if (this.delivery.state === "coming") this.#ride();
        if (this.delivery.state === "stopped") this.#unload(seconds);
        const free = site.blocks.filter((b) => site.isLoose(b, null)).length;
        if (free < LOW && site.time - this.#orderedAt > GAP) this.order();
    }

    // The packs still on board ride along with the vehicle.
    #ride() {
        this.#packs.forEach((pack, i) => {
            if (i < this.#lifting || (i === this.#lifting && this.#step !== "wait" && this.#step !== "reach")) return;
            const at = this.delivery.loadAt(i);
            this.#place(pack, at.x, at.y, at.z, at.yaw);
        });
        // the balloon's pack hangs in its net all the way down
        if (this.delivery.kind === "balloon" && this.#lifting === 0) this.pack = this.#strapped(this.#packs[0]);
    }

    #begin(step) {
        this.#step = step;
        this.#t = 0;
        const pack = this.#packs[this.#lifting];
        this.#from = step === "reach" || step === "fold" ? this.#hookNow() : pack && { ...pack.at };
    }

    #unload(seconds) {
        this.#t += seconds;
        const pack = this.#packs[this.#lifting];
        const step = this.#step;
        const t = Math.min(1, this.#t / STEPS[step]);
        const balloon = this.delivery.kind === "balloon";
        if (step === "reach") {
            this.#ride();
            const top = this.#top(pack);
            this.hook = this.#between(this.#from, top, ease(t));
            this.pack = null;
            if (t === 1) this.#begin(balloon ? "down" : "up");
        } else if (step === "up" || step === "swing" || step === "down") {
            const { x, z, turn } = pack.pallet;
            const high = Math.max(this.#from.y, PALLET.height) + (balloon ? 0 : CLEAR);
            const f = this.#from;
            let to;
            if (step === "up") to = { x: f.x, y: high, z: f.z, yaw: f.yaw };
            else if (step === "swing") to = { x, y: f.y, z, yaw: turn };
            else to = { x, y: PALLET.height, z, yaw: turn };
            const e = ease(t);
            const at = this.#between(f, to, e);
            this.#place(pack, at.x, at.y, at.z, slew(f.yaw, to.yaw, e));
            this.hook = this.#top(pack);
            this.pack = this.#strapped(pack);
            if (t < 1) return;
            if (step === "down") this.#letGo(pack);
            this.#begin(step === "up" ? "swing" : step === "swing" ? "down" : "free");
        } else if (step === "free") {
            // the hook comes up off the pack
            this.pack = null;
            this.hook = { ...this.#from, y: this.#from.y + pack.high + 0.1 + ease(t) * 0.4 };
            if (t < 1) return;
            this.#lifting++;
            this.#begin(this.#lifting < this.#packs.length ? "reach" : "fold");
        } else if (step === "fold") {
            const rest = this.#rest();
            this.hook = t < 1 ? this.#between(this.#from, rest, ease(t)) : null;
            if (t === 1) this.#begin("settle");
        } else if (t === 1) {
            this.#packs = [];
            this.delivery.depart();
            this.#site.nearestMate(this.delivery, (b) => !b.busy)?.chat("delivery");
        }
    }

    // Sets the pack down for good: each block exactly on its space, still, and back to the world.
    #letGo(pack) {
        const site = this.#site;
        for (const { block, space } of pack.blocks) {
            this.#coming.delete(space);
            block.x = space.x;
            block.y = space.y;
            block.z = space.z;
            block.setTurn(Math.cos(space.turn / 2), 0, Math.sin(space.turn / 2), 0);
            block.stop();
            block.held = false;
            site.world.setDown(block);
        }
        site.sound?.place(0.2);
    }

    // Puts a pack's middle (at floor level) at x, y, z turned `yaw`, and its blocks round it.
    #place(pack, x, y, z, yaw) {
        pack.at = { x, y, z, yaw };
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        for (const p of pack.blocks) {
            const b = p.block;
            b.x = x + p.x * c + p.z * s;
            b.y = y + p.y;
            b.z = z - p.x * s + p.z * c;
            const turn = yaw + p.turn;
            b.setTurn(Math.cos(turn / 2), 0, Math.sin(turn / 2), 0);
            b.stop();
        }
    }

    #strapped(pack) {
        return pack && { ...pack.at, high: pack.high, half: pack.half };
    }

    // Where the hook goes to pick a pack up: just over the middle of its top.
    #top(pack) {
        const { x, y, z } = pack.at;
        return { x, y: y + pack.high + 0.1, z };
    }

    #hookNow() {
        return this.hook ?? this.#rest();
    }

    #rest() {
        const r = this.delivery.craneRest;
        return { x: r.x, y: r.y, z: r.z };
    }

    // From `a` to `b`, slewing round the crane's post the way a crane does, so nothing swings
    // through the post. The balloon's net just goes straight.
    #between(a, b, t) {
        const y = a.y + (b.y - a.y) * t;
        if (this.delivery.kind === "balloon") return { x: a.x + (b.x - a.x) * t, y, z: a.z + (b.z - a.z) * t };
        const c = this.delivery.crane;
        const ra = Math.hypot(a.x - c.x, a.z - c.z);
        const rb = Math.hypot(b.x - c.x, b.z - c.z);
        const r = ra + (rb - ra) * t;
        const turn = slew(Math.atan2(a.x - c.x, a.z - c.z), Math.atan2(b.x - c.x, b.z - c.z), t);
        return { x: c.x + Math.sin(turn) * r, y, z: c.z + Math.cos(turn) * r };
    }
}

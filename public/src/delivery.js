// Deliveries: a lorry along the road, a toy truck across the table, or a balloon down from the
// sky, bringing pallets' worth of blocks to the yard. The site orders one; this moves the
// vehicle, says when it has stopped, and waits there until the yard has unloaded it. Pure, so
// tests can run it.

const LORRY = { from: -16, to: 16, speed: 4.5, brake: 2.5 }; // along the road; metres, m/s, metres
const TOY = { speed: 1.3, beside: 1.9 }; // m/s, and metres from the yard's middle it stops
const BALLOON = { high: 9, low: 2.3, speed: 1.6 }; // metres up, m/s
// Where each pallet's worth rides: metres along the vehicle (from its middle) and up, for one
// load after another. The balloon's hangs in a net under the basket.
const LOADS = { lorry: [-1.7, -1.0, -0.3], toy: [-0.22], balloon: [0] };
const FLOOR = { lorry: 0.34, toy: 0.24, balloon: -0.72 };
// The crane's post on the lorry and the toy truck: across, up, along.
const POST = { lorry: [0.36, 1.25, 0.42], toy: [0.2, 0.75, 0.2] };

export class Delivery {
    state = "away"; // "coming", "stopped", "going"
    x = 0;
    y = 0;
    z = 0;
    yaw = 0;
    bump = 0; // how much it rocks as it stops, for the drawing
    #home; // where it starts and ends: [x, z]
    #yard; // the middle of the yard's pallets
    #stop = null;

    // `place.delivery` says which kind; `home` is the toy truck's parking spot.
    constructor(place) {
        const { kind, road = 0, home = [0, 0] } = place.delivery;
        this.kind = kind;
        this.road = road;
        this.#home = home;
        const yard = place.pallets.slice(0, place.yard);
        this.#yard = {
            x: yard.reduce((n, p) => n + p[0], 0) / yard.length,
            z: yard.reduce((n, p) => n + p[1], 0) / yard.length,
        };
        this.#park();
    }

    get busy() {
        return this.state !== "away";
    }

    // How many pallets' worth it carries.
    get capacity() {
        return LOADS[this.kind].length;
    }

    // Where load `i` rides: the middle of its floor, and which way it faces.
    loadAt(i) {
        return this.#local(0, FLOOR[this.kind], LOADS[this.kind][i] ?? 0);
    }

    // The top of the crane's post, or for the balloon the bottom of the basket.
    get crane() {
        if (this.kind === "balloon") return { x: this.x, y: this.y, z: this.z };
        const [across, up, along] = POST[this.kind];
        return this.#local(across, up, along);
    }

    // Where the folded crane's tip rests, over the back.
    get craneRest() {
        return this.#local(POST[this.kind]?.[0] ?? 0, FLOOR[this.kind] + 0.62, LOADS[this.kind].at(-1) - 0.4);
    }

    // A point in its own frame, out into the world.
    #local(across, up, along) {
        const c = Math.cos(this.yaw);
        const s = Math.sin(this.yaw);
        return {
            x: this.x + across * c + along * s,
            y: this.y + up,
            z: this.z - across * s + along * c,
            yaw: this.yaw,
        };
    }

    // Its outline while it's out on the ground, so the crew walks round it.
    get footprint() {
        if (!this.busy || this.kind === "balloon") return null;
        const [across, long, back] = this.kind === "lorry" ? [0.55, 1.68, -0.37] : [0.34, 0.65, 0];
        const { x, z } = this.#local(0, 0, back);
        return { x, z, across, long, high: 0.6, yaw: this.yaw };
    }

    // Unloaded: off it goes.
    depart() {
        if (this.state !== "stopped") return;
        this.state = "going";
    }

    // Where it stops to unload onto `to`, so the crew knows where to go and wave it in.
    stopFor(to) {
        if (this.kind === "lorry") return { x: to.x, y: 0, z: this.road };
        if (this.kind === "balloon") return { x: to.x, y: BALLOON.low, z: to.z };
        // the truck backs up to the side of the yard nearest its parking spot
        const [hx, hz] = this.#home;
        const { x, z } = this.#yard;
        const l = Math.hypot(hx - x, hz - z) || 1;
        return { x: x + ((hx - x) / l) * TOY.beside, y: 0, z: z + ((hz - z) / l) * TOY.beside };
    }

    // Sends it to the pallet at `to`. False if it's already out.
    order(to) {
        if (this.busy) return false;
        this.#stop = this.stopFor(to);
        if (this.kind === "balloon") [this.x, this.z] = [to.x, to.z]; // down from straight above
        this.state = "coming";
        return true;
    }

    // Moves it on. Returns "stopped" on the step it arrives, "gone" on the step it's back.
    update(seconds) {
        if (this.state === "away") return null;
        this.bump = Math.max(0, this.bump - seconds * 2);
        if (this.state === "stopped") return null;
        const goal = this.state === "coming" ? this.#stop : this.#away();
        if (!this.#towards(goal, seconds)) return null;
        if (this.state === "coming") {
            this.state = "stopped";
            this.bump = 1;
            return "stopped";
        }
        this.#park();
        return "gone";
    }

    // Steps towards `goal`, slowing near it. True once there.
    #towards(goal, seconds) {
        const dx = goal.x - this.x;
        const dy = goal.y - this.y;
        const dz = goal.z - this.z;
        const left = Math.hypot(dx, dy, dz);
        const top = this.kind === "lorry" ? LORRY.speed : this.kind === "toy" ? TOY.speed : BALLOON.speed;
        const speed = Math.max(0.35, top * Math.min(1, left / (this.kind === "lorry" ? LORRY.brake : 1)));
        const step = Math.min(left, speed * seconds);
        if (left < 0.01) return true;
        this.x += (dx / left) * step;
        this.y += (dy / left) * step;
        this.z += (dz / left) * step;
        const backing = this.kind === "toy" && this.state === "coming"; // its back to the pallets
        if (Math.hypot(dx, dz) > 0.05) this.yaw = backing ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
        return false;
    }

    // Where it drives off to.
    #away() {
        if (this.kind === "lorry") return { x: LORRY.to, y: 0, z: this.road };
        if (this.kind === "balloon") return { x: this.x, y: BALLOON.high, z: this.z };
        return { x: this.#home[0], y: 0, z: this.#home[1] };
    }

    #park() {
        this.state = "away";
        if (this.kind === "lorry") [this.x, this.y, this.z] = [LORRY.from, 0, this.road];
        else if (this.kind === "balloon") this.y = BALLOON.high;
        else [this.x, this.y, this.z] = [this.#home[0], 0, this.#home[1]];
    }
}

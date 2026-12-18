import { chain, translation, scaling, rotationX, rotationY } from "./matrix.js";

// The site's ladder, one that slides out longer. It lies on the ground until a builder carries
// it to a mate who needs to get up high, stands it against the build, slid out to rest against
// the top, and holds the foot of it while the mate climbs. It's left leaning there while that
// build still needs it, and carried back home after.

export const LENGTH = 1.6; // metres, slid in
const WIDE = 0.34;
const RUNG_GAP = 0.27; // metres between rungs
const SHOULDER = [0.25, 0.5]; // metres out to his right and up where its lower rail rides when carried
const RAISE = 3; // per second: from carried to stood up

export class Ladder {
    x;
    z;
    yaw;
    home;
    holder = null; // whoever is carrying or footing it
    climb = 0; // metres up it the climber's feet go, set when it's stood up for him
    lean = 0.3; // radians off upright, standing
    length = LENGTH;
    #up = 0; // 0 lying or carried, 1 stood up

    // `at` is [x, z, turn] from the place: where it lives.
    constructor([x, z, turn]) {
        this.x = x;
        this.z = z;
        this.yaw = turn;
        this.home = { x, z, yaw: turn };
    }

    // Leaning against something, nobody holding it.
    get standing() {
        return !this.holder && this.#up > 0;
    }

    get atHome() {
        return !this.holder && Math.hypot(this.x - this.home.x, this.z - this.home.z) < 0.3;
    }

    // The ground its foot takes up while it stands, for the walking map.
    get footprint() {
        if (!this.standing) return null;
        return { x: this.x, z: this.z, across: WIDE / 2 + 0.03, long: 0.1, high: 1.4, yaw: this.yaw };
    }

    get free() {
        return !this.holder;
    }

    // Picked up by `builder`, to carry.
    carry(builder) {
        this.holder = builder;
        this.#up = 0;
        this.length = LENGTH;
    }

    // Stood at `foot`, leaning `lean` towards `yaw`, slid out to `length`, for a climb `climb`
    // metres up.
    stand(foot, yaw, { climb, lean, length }) {
        Object.assign(this, { climb, lean, length });
        this.x = foot.x;
        this.z = foot.z;
        this.yaw = yaw;
        this.#up = 0.01;
    }

    // Put down flat where it is, slid back in.
    lay() {
        this.holder = null;
        this.#up = 0;
        this.length = LENGTH;
    }

    // Let go of, left leaning where it stands.
    leave() {
        this.holder = null;
    }

    // Laid down back where it lives.
    stow() {
        Object.assign(this, this.home);
        this.lay();
    }

    update(seconds) {
        const b = this.holder;
        if (!b) return;
        if (this.#up > 0) {
            this.#up = Math.min(1, this.#up + seconds * RAISE);
            return;
        }
        this.x = b.x;
        this.z = b.z;
        this.yaw = b.yaw;
    }

    // The ladder's frame: along +y from its foot, rungs across x.
    #frame() {
        const b = this.holder;
        if (b && this.#up === 0) {
            // on its side on his right shoulder, clear of his head, pointing the way he walks
            const [out, up] = SHOULDER;
            return chain(
                translation(
                    this.x + Math.cos(this.yaw) * out,
                    b.lift + up + WIDE / 2,
                    this.z - Math.sin(this.yaw) * out,
                ),
                rotationY(this.yaw),
                rotationX(Math.PI / 2),
                rotationY(Math.PI / 2),
                translation(0, -LENGTH * 0.45, 0),
            );
        }
        const tilt = this.#up > 0 ? (Math.PI / 2 - this.lean) * (1 - this.#up) + this.lean : Math.PI / 2;
        return chain(translation(this.x, 0.03, this.z), rotationY(this.yaw), rotationX(tilt));
    }

    draw(p, s) {
        const frame = this.#frame();
        const wood = "#e0a458";
        // slid out, the top part rides in front of the bottom one
        const out = this.length - LENGTH;
        for (const side of [-1, 1]) {
            const x = (side * WIDE) / 2;
            p.add(s.cube, chain(frame, translation(x, LENGTH / 2, 0), scaling(0.05, LENGTH, 0.05)), wood);
            if (out > 0)
                p.add(
                    s.cube,
                    chain(frame, translation(x, out + LENGTH / 2, 0.045), scaling(0.045, LENGTH, 0.04)),
                    wood,
                );
        }
        for (let y = RUNG_GAP; y < this.length - 0.1; y += RUNG_GAP) {
            const z = y > LENGTH - 0.1 ? 0.045 : 0;
            p.add(s.cube, chain(frame, translation(0, y, z), scaling(WIDE, 0.035, 0.035)), "#c98b3e", false);
        }
    }
}

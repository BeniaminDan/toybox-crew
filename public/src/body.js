// A solid box that the world moves: where it is, how it's turned and how fast it goes.
// Numbers are kept as plain fields (no small objects) because the world steps them 120 times a
// second and phones dislike garbage.

let nextId = 1;

export class Body {
    constructor({ size, mass = 1, x = 0, y = 0, z = 0, turn = 0, kind = "block" }) {
        this.id = nextId++;
        this.kind = kind;
        // half sizes, metres
        this.hx = size[0] / 2;
        this.hy = size[1] / 2;
        this.hz = size[2] / 2;
        this.x = x;
        this.y = y;
        this.z = z;
        // turn as a quaternion (w, i, j, k), starting turned `turn` radians round the up axis
        this.qw = Math.cos(turn / 2);
        this.qx = 0;
        this.qy = Math.sin(turn / 2);
        this.qz = 0;
        this.vx = this.vy = this.vz = 0; // metres per second
        this.wx = this.wy = this.wz = 0; // radians per second
        this.ux = this.uy = this.uz = 0; // this step's unsticking speed, not kept
        this.tx = this.ty = this.tz = 0; // and unsticking spin
        this.r = new Float64Array(9); // turn as a 3x3 matrix, rows first
        this.ii = new Float64Array(9); // inverse inertia in world axes
        this.setMass(mass);
        this.asleep = false;
        this.still = 0; // seconds spent barely moving
        this.gentle = 0; // seconds left settling after being set down, too softly to stir a pile
        this.island = 0;
        this.held = false; // moved by hand (the builder's or a grab), not by the world
        this.order = 0; // its place in the world's list, for finding contacts
        this.updateTurn();
    }

    // mass 0 makes the body solid but immovable (the ground, or the builder, who moves himself)
    setMass(mass) {
        this.mass = mass;
        this.im = mass > 0 ? 1 / mass : 0;
        const w = this.hx * 2;
        const h = this.hy * 2;
        const d = this.hz * 2;
        this.iLocal =
            mass > 0
                ? [12 / (mass * (h * h + d * d)), 12 / (mass * (w * w + d * d)), 12 / (mass * (w * w + h * h))]
                : [0, 0, 0];
    }

    get moves() {
        return this.im > 0 && !this.held;
    }

    updateTurn() {
        const { qw: w, qx: x, qy: y, qz: z, r } = this;
        r[0] = 1 - 2 * (y * y + z * z);
        r[1] = 2 * (x * y - w * z);
        r[2] = 2 * (x * z + w * y);
        r[3] = 2 * (x * y + w * z);
        r[4] = 1 - 2 * (x * x + z * z);
        r[5] = 2 * (y * z - w * x);
        r[6] = 2 * (x * z - w * y);
        r[7] = 2 * (y * z + w * x);
        r[8] = 1 - 2 * (x * x + y * y);
        // world inverse inertia = R * diag(local) * R^T
        const [a, b, c] = this.iLocal;
        const ii = this.ii;
        for (let i = 0; i < 3; i++) {
            for (let j = i; j < 3; j++) {
                const v = r[i * 3] * a * r[j * 3] + r[i * 3 + 1] * b * r[j * 3 + 1] + r[i * 3 + 2] * c * r[j * 3 + 2];
                ii[i * 3 + j] = v;
                ii[j * 3 + i] = v;
            }
        }
    }

    // Sets the turn from a quaternion and keeps it unit length.
    setTurn(w, x, y, z) {
        const l = Math.hypot(w, x, y, z) || 1;
        this.qw = w / l;
        this.qx = x / l;
        this.qy = y / l;
        this.qz = z / l;
        this.updateTurn();
    }

    integrate(dt) {
        this.#move(dt, this.vx, this.vy, this.vz, this.wx, this.wy, this.wz);
    }

    // Moves by the unsticking speeds only.
    nudge(dt) {
        this.#move(dt, this.ux, this.uy, this.uz, this.tx, this.ty, this.tz);
    }

    #move(dt, vx, vy, vz, wx, wy, wz) {
        this.x += vx * dt;
        this.y += vy * dt;
        this.z += vz * dt;
        const { qw, qx, qy, qz } = this;
        const h = dt / 2;
        this.setTurn(
            qw + h * (-wx * qx - wy * qy - wz * qz),
            qx + h * (wx * qw + wy * qz - wz * qy),
            qy + h * (wy * qw + wz * qx - wx * qz),
            qz + h * (wz * qw + wx * qy - wy * qx),
        );
    }

    // Stops it dead: no speed, no spin.
    stop() {
        this.vx = this.vy = this.vz = this.wx = this.wy = this.wz = 0;
    }

    wake() {
        this.asleep = false;
        this.still = 0;
    }

    // A point given in the box's own axes, in world space.
    toWorld(lx, ly, lz, out) {
        const r = this.r;
        out.x = this.x + r[0] * lx + r[1] * ly + r[2] * lz;
        out.y = this.y + r[3] * lx + r[4] * ly + r[5] * lz;
        out.z = this.z + r[6] * lx + r[7] * ly + r[8] * lz;
        return out;
    }

    // A world point in the box's own axes.
    toLocal(px, py, pz, out) {
        const r = this.r;
        const dx = px - this.x;
        const dy = py - this.y;
        const dz = pz - this.z;
        out.x = r[0] * dx + r[3] * dy + r[6] * dz;
        out.y = r[1] * dx + r[4] * dy + r[7] * dz;
        out.z = r[2] * dx + r[5] * dy + r[8] * dz;
        return out;
    }

    // A rough measure of how much the box is moving (speed, plus spin at its corners).
    get motion() {
        const reach = Math.max(this.hx, this.hy, this.hz);
        return Math.hypot(this.vx, this.vy, this.vz) + Math.hypot(this.wx, this.wy, this.wz) * reach;
    }
}

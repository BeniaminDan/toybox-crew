import { applyAt } from "./solver.js";

// Your finger in the world: which body a ray from your eye hits, and the soft spring that
// drags a grabbed body towards where the finger is.

const FASTEST = 9; // metres per second a grabbed body is dragged at, at most
const CATCH_UP = 0.35; // of the gap to the finger closed each step
const SOFT = 0.5; // of the speed still wanted that each solver round adds, so the spring stays soft
const HELD_SPIN = 0.96; // spin kept each round: held things shouldn't spin like tops

const spot = { x: 0, y: 0, z: 0 };
const skew = new Float64Array(9);
const half = new Float64Array(9);
const felt = new Float64Array(9);
const inverse = new Float64Array(9);

// A soft spring from the grabbed point on the body to where the finger is.
export function pull(g, dt) {
    const b = g.body;
    const p = b.toWorld(g.lx, g.ly, g.lz, spot);
    const rx = p.x - b.x;
    const ry = p.y - b.y;
    const rz = p.z - b.z;
    let gx = ((g.tx - p.x) * CATCH_UP) / dt;
    let gy = ((g.ty - p.y) * CATCH_UP) / dt;
    let gz = ((g.tz - p.z) * CATCH_UP) / dt;
    const fast = Math.hypot(gx, gy, gz);
    if (fast > FASTEST) {
        gx *= FASTEST / fast;
        gy *= FASTEST / fast;
        gz *= FASTEST / fast;
    }
    const vx = b.vx + b.wy * rz - b.wz * ry;
    const vy = b.vy + b.wz * rx - b.wx * rz;
    const vz = b.vz + b.wx * ry - b.wy * rx;
    const k = pointMass(b, rx, ry, rz);
    const ex = (gx - vx) * SOFT;
    const ey = (gy - vy) * SOFT;
    const ez = (gz - vz) * SOFT;
    const ix = k[0] * ex + k[1] * ey + k[2] * ez;
    const iy = k[3] * ex + k[4] * ey + k[5] * ez;
    const iz = k[6] * ex + k[7] * ey + k[8] * ez;
    applyAt(b, rx, ry, rz, ix, iy, iz, 1);
    b.wx *= HELD_SPIN;
    b.wy *= HELD_SPIN;
    b.wz *= HELD_SPIN;
}

// The first body a ray hits: { body, t, x, y, z, nx, ny, nz } or null.
export function cast(bodies, from, along, which) {
    let best = null;
    const lo = { x: 0, y: 0, z: 0 };
    for (const b of bodies) {
        if (!which(b)) continue;
        b.toLocal(from.x, from.y, from.z, lo);
        const r = b.r;
        // the ray's direction in the box's axes
        const dx = r[0] * along.x + r[3] * along.y + r[6] * along.z;
        const dy = r[1] * along.x + r[4] * along.y + r[7] * along.z;
        const dz = r[2] * along.x + r[5] * along.y + r[8] * along.z;
        let near = 0;
        let far = Infinity;
        let face = -1;
        let sign = 1;
        const o = [lo.x, lo.y, lo.z];
        const d = [dx, dy, dz];
        const h = [b.hx, b.hy, b.hz];
        let missed = false;
        for (let k = 0; k < 3; k++) {
            if (Math.abs(d[k]) < 1e-9) {
                if (Math.abs(o[k]) > h[k]) missed = true;
                continue;
            }
            let t1 = (-h[k] - o[k]) / d[k];
            let t2 = (h[k] - o[k]) / d[k];
            let s = -1;
            if (t1 > t2) {
                [t1, t2] = [t2, t1];
                s = 1;
            }
            if (t1 > near) {
                near = t1;
                face = k;
                sign = s;
            }
            far = Math.min(far, t2);
            if (near > far) missed = true;
        }
        if (missed || face < 0 || (best && near >= best.t)) continue;
        best = {
            body: b,
            t: near,
            x: from.x + along.x * near,
            y: from.y + along.y * near,
            z: from.z + along.z * near,
            nx: r[face] * sign,
            ny: r[3 + face] * sign,
            nz: r[6 + face] * sign,
        };
    }
    return best;
}

// The inverse of the 3x3 "mass felt at point r" matrix, rows first:
// K = m^-1 I - [r]x I^-1 [r]x, where [r]x is the skew matrix of r.
function pointMass(b, rx, ry, rz) {
    const ii = b.ii;
    skew.set([0, -rz, ry, rz, 0, -rx, -ry, rx, 0]);
    half.fill(0);
    for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) half[i * 3 + j] += skew[i * 3 + k] * ii[k * 3 + j];
    for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
            let v = 0;
            for (let q = 0; q < 3; q++) v += half[i * 3 + q] * skew[q * 3 + j];
            felt[i * 3 + j] = (i === j ? b.im : 0) - v;
        }
    const [a, b1, c, d, e, f, g, h, i] = felt;
    const q = 1 / (a * (e * i - f * h) - b1 * (d * i - f * g) + c * (d * h - e * g));
    inverse.set([
        (e * i - f * h) * q,
        (c * h - b1 * i) * q,
        (b1 * f - c * e) * q,
        (f * g - d * i) * q,
        (a * i - c * g) * q,
        (c * d - a * f) * q,
        (d * h - e * g) * q,
        (b1 * g - a * h) * q,
        (a * e - b1 * d) * q,
    ]);
    return inverse;
}

// The sequential impulse solver (the kind used by Box2D): each contact is pushed apart in turn,
// many times a step, until the pushes agree. Overlaps are pushed out with a separate speed
// that isn't kept, so pushing out never adds bounce.

const PUSH = 0.25; // how much of an overlap is pushed out per step
const SLOP = 0.004; // metres of overlap left alone, so resting boxes don't jitter
const MOST_PUSH = 1.5; // metres per second: the fastest an overlap is pushed out
const BOUNCE = 0.12;
const BOUNCE_FROM = 1.2; // metres per second: slower hits don't bounce at all
const FRICTION = 0.6;

// Works out what a contact needs before solving: lever arms, friction directions, the mass
// felt along each, and how much bounce and push-out it wants.
export function prepare(c, dt) {
    const { a, b } = c;
    const am = free(a) ? a.im : 0;
    const bm = free(b) ? b.im : 0;
    c.rax = c.px - a.x;
    c.ray = c.py - a.y;
    c.raz = c.pz - a.z;
    c.rbx = c.px - b.x;
    c.rby = c.py - b.y;
    c.rbz = c.pz - b.z;
    // two directions along the touching surface, for friction
    const { nx, ny, nz } = c;
    if (Math.abs(nx) > 0.57) {
        c.t1x = ny;
        c.t1y = -nx;
        c.t1z = 0;
    } else {
        c.t1x = 0;
        c.t1y = nz;
        c.t1z = -ny;
    }
    const l = Math.hypot(c.t1x, c.t1y, c.t1z);
    c.t1x /= l;
    c.t1y /= l;
    c.t1z /= l;
    c.t2x = ny * c.t1z - nz * c.t1y;
    c.t2y = nz * c.t1x - nx * c.t1z;
    c.t2z = nx * c.t1y - ny * c.t1x;
    c.mn = 1 / (am + bm + turnMass(a, c.rax, c.ray, c.raz, nx, ny, nz) + turnMass(b, c.rbx, c.rby, c.rbz, nx, ny, nz));
    c.m1 =
        1 /
        (am +
            bm +
            turnMass(a, c.rax, c.ray, c.raz, c.t1x, c.t1y, c.t1z) +
            turnMass(b, c.rbx, c.rby, c.rbz, c.t1x, c.t1y, c.t1z));
    c.m2 =
        1 /
        (am +
            bm +
            turnMass(a, c.rax, c.ray, c.raz, c.t2x, c.t2y, c.t2z) +
            turnMass(b, c.rbx, c.rby, c.rbz, c.t2x, c.t2y, c.t2z));
    const vn = relative(c, nx, ny, nz);
    c.approach = vn;
    // speeds may close a gap but not more; overlaps are pushed out separately (see #unstick)
    c.bias = c.depth < 0 ? c.depth / dt : 0;
    if (vn < -BOUNCE_FROM) c.bias = Math.max(c.bias, -BOUNCE * vn);
    c.unstick = Math.min(MOST_PUSH, (PUSH / dt) * Math.max(0, c.depth - SLOP));
    c.pu = 0;
    c.pn = c.p1 = c.p2 = 0;
}

// One pass at a contact: stop the bodies sinking into each other, then friction, clamped to
// what the push allows.
export function solve(c) {
    const vn = relative(c, c.nx, c.ny, c.nz);
    let d = c.mn * (c.bias - vn);
    const before = c.pn;
    c.pn = Math.max(0, before + d);
    d = c.pn - before;
    push(c, c.nx * d, c.ny * d, c.nz * d);
    const limit = FRICTION * c.pn;
    const v1 = relative(c, c.t1x, c.t1y, c.t1z);
    let d1 = -c.m1 * v1;
    const b1 = c.p1;
    c.p1 = Math.max(-limit, Math.min(limit, b1 + d1));
    d1 = c.p1 - b1;
    const v2 = relative(c, c.t2x, c.t2y, c.t2z);
    let d2 = -c.m2 * v2;
    const b2 = c.p2;
    c.p2 = Math.max(-limit, Math.min(limit, b2 + d2));
    d2 = c.p2 - b2;
    push(c, c.t1x * d1 + c.t2x * d2, c.t1y * d1 + c.t2y * d2, c.t1z * d1 + c.t2z * d2);
}

// Bodies that do move this step (asleep ones stand as firm as the ground).
const free = (b) => b.moves && !b.asleep;

// Speed of b relative to a at the contact, along (x, y, z).
function relative(c, x, y, z) {
    const { a, b } = c;
    const ax = a.vx + a.wy * c.raz - a.wz * c.ray;
    const ay = a.vy + a.wz * c.rax - a.wx * c.raz;
    const az = a.vz + a.wx * c.ray - a.wy * c.rax;
    const bx = b.vx + b.wy * c.rbz - b.wz * c.rby;
    const by = b.vy + b.wz * c.rbx - b.wx * c.rbz;
    const bz = b.vz + b.wx * c.rby - b.wy * c.rbx;
    return (bx - ax) * x + (by - ay) * y + (bz - az) * z;
}

// Pushes b by the impulse and a by its opposite.
export function push(c, x, y, z) {
    applyAt(c.a, c.rax, c.ray, c.raz, x, y, z, -1);
    applyAt(c.b, c.rbx, c.rby, c.rbz, x, y, z, 1);
}

// Pushes overlapping bodies apart with a separate "unsticking" speed that moves them this step but
// isn't kept, so pushing out an overlap never adds bounce (split impulses).
export function unstick(c) {
    const { a, b, nx, ny, nz } = c;
    const ax = a.ux + a.ty * c.raz - a.tz * c.ray;
    const ay = a.uy + a.tz * c.rax - a.tx * c.raz;
    const az = a.uz + a.tx * c.ray - a.ty * c.rax;
    const bx = b.ux + b.ty * c.rbz - b.tz * c.rby;
    const by = b.uy + b.tz * c.rbx - b.tx * c.rbz;
    const bz = b.uz + b.tx * c.rby - b.ty * c.rbx;
    const vn = (bx - ax) * nx + (by - ay) * ny + (bz - az) * nz;
    let d = c.mn * (c.unstick - vn);
    const before = c.pu;
    c.pu = Math.max(0, before + d);
    d = c.pu - before;
    nudgeAt(a, c.rax, c.ray, c.raz, nx * d, ny * d, nz * d, -1);
    nudgeAt(b, c.rbx, c.rby, c.rbz, nx * d, ny * d, nz * d, 1);
}

function nudgeAt(body, rx, ry, rz, x, y, z, sign) {
    if (!free(body)) return;
    const m = body.im * sign;
    body.ux += x * m;
    body.uy += y * m;
    body.uz += z * m;
    const tx = (ry * z - rz * y) * sign;
    const ty = (rz * x - rx * z) * sign;
    const tz = (rx * y - ry * x) * sign;
    const ii = body.ii;
    body.tx += ii[0] * tx + ii[1] * ty + ii[2] * tz;
    body.ty += ii[3] * tx + ii[4] * ty + ii[5] * tz;
    body.tz += ii[6] * tx + ii[7] * ty + ii[8] * tz;
}

export function applyAt(body, rx, ry, rz, x, y, z, sign) {
    if (!free(body)) return;
    const m = body.im * sign;
    body.vx += x * m;
    body.vy += y * m;
    body.vz += z * m;
    // torque r x p, turned into spin by the inverse inertia
    const tx = (ry * z - rz * y) * sign;
    const ty = (rz * x - rx * z) * sign;
    const tz = (rx * y - ry * x) * sign;
    const ii = body.ii;
    body.wx += ii[0] * tx + ii[1] * ty + ii[2] * tz;
    body.wy += ii[3] * tx + ii[4] * ty + ii[5] * tz;
    body.wz += ii[6] * tx + ii[7] * ty + ii[8] * tz;
}

// How much turning adds to the mass felt at r along n: n . ((I^-1 (r x n)) x r).
function turnMass(body, rx, ry, rz, nx, ny, nz) {
    if (!free(body)) return 0;
    const cx = ry * nz - rz * ny;
    const cy = rz * nx - rx * nz;
    const cz = rx * ny - ry * nx;
    const ii = body.ii;
    const ix = ii[0] * cx + ii[1] * cy + ii[2] * cz;
    const iy = ii[3] * cx + ii[4] * cy + ii[5] * cz;
    const iz = ii[6] * cx + ii[7] * cy + ii[8] * cz;
    return cx * ix + cy * iy + cz * iz;
}

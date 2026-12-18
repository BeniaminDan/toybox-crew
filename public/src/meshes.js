import { TAU } from "./maths.js";

// Shapes as plain arrays: positions and normals (3 numbers per corner) and triangles.

// Spins a side outline round the y axis, like a pot on a wheel. `outline` is [radius, height]
// pairs from bottom to top; give a point twice for a sharp edge there.
export function lathe(outline, sides = 24) {
    const positions = [];
    const normals = [];
    const indices = [];
    const same = (p, q) => p && q && p[0] === q[0] && p[1] === q[1];
    outline.forEach((point, i) => {
        let before = outline[i - 1];
        let after = outline[i + 1];
        if (same(point, after) || !after) after = point;
        if (same(point, before) || !before) before = point;
        if (before === point && after === point) after = outline[i + 2] ?? point;
        const tr = after[0] - before[0];
        const ty = after[1] - before[1];
        const tl = Math.hypot(tr, ty) || 1;
        const nr = ty / tl;
        const ny = -tr / tl;
        for (let j = 0; j <= sides; j++) {
            const a = (j / sides) * TAU;
            const c = Math.cos(a);
            const s = Math.sin(a);
            positions.push(point[0] * c, point[1], point[0] * s);
            normals.push(nr * c, ny, nr * s);
        }
    });
    const ring = sides + 1;
    for (let i = 0; i < outline.length - 1; i++) {
        for (let j = 0; j < sides; j++) {
            const a = i * ring + j;
            const b = a + ring;
            indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
    }
    return { positions, normals, indices };
}

// A ball of radius 1 (or an egg, once scaled).
export function sphere(steps = 12, sides = 20) {
    const outline = [];
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI;
        outline.push([Math.sin(a), -Math.cos(a)]);
    }
    return lathe(outline, sides);
}

// A pill from y = 0 to y = 1 of radius `radius` (in the same units).
export function capsule(radius, steps = 6, sides = 16) {
    const outline = [];
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * (Math.PI / 2);
        outline.push([Math.sin(a) * radius, radius - Math.cos(a) * radius]);
    }
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * (Math.PI / 2);
        outline.push([Math.cos(a) * radius, 1 - radius + Math.sin(a) * radius]);
    }
    return lathe(outline, sides);
}

// A short round post from y = 0 to `height`, its top edge rounded by `round`.
export function puck(radius, height, round, sides = 28) {
    const outline = [
        [0, 0],
        [radius, 0],
        [radius, 0],
    ];
    for (let i = 0; i <= 4; i++) {
        const a = (i / 4) * (Math.PI / 2);
        outline.push([radius - round + Math.cos(a) * round, height - round + Math.sin(a) * round]);
    }
    outline.push([0, height]);
    return lathe(outline, sides);
}

// A box with rounded edges, centred on the middle.
export function roundedBox(width, height, depth, round, steps = 3) {
    const half = [width / 2, height / 2, depth / 2];
    const r = Math.min(round, ...half);
    const inner = half.map((h) => h - r);
    const marks = (h) => {
        const list = [];
        for (let k = 0; k <= steps; k++) list.push(-h + r * (1 - Math.cos((k / steps) * (Math.PI / 2))));
        for (let k = steps; k >= 0; k--) list.push(h - r * (1 - Math.cos((k / steps) * (Math.PI / 2))));
        return list;
    };
    const positions = [];
    const normals = [];
    const indices = [];
    for (let axis = 0; axis < 3; axis++) {
        for (const side of [-1, 1]) {
            const j = (axis + 1) % 3;
            const k = (axis + 2) % 3;
            const along = marks(half[j]);
            const across = marks(half[k]);
            const start = positions.length / 3;
            for (const a of along) {
                for (const b of across) {
                    const p = [0, 0, 0];
                    p[axis] = side * half[axis];
                    p[j] = a;
                    p[k] = b;
                    const core = p.map((value, n) => Math.max(-inner[n], Math.min(inner[n], value)));
                    let n = p.map((value, m) => value - core[m]);
                    const l = Math.hypot(...n);
                    n = l > 1e-6 ? n.map((value) => value / l) : [0, 0, 0].map((_, m) => (m === axis ? side : 0));
                    positions.push(...core.map((value, m) => value + n[m] * r));
                    normals.push(...n);
                }
            }
            const row = across.length;
            for (let a = 0; a < along.length - 1; a++) {
                for (let b = 0; b < row - 1; b++) {
                    const i = start + a * row + b;
                    indices.push(i, i + row, i + 1, i + 1, i + row, i + row + 1);
                }
            }
        }
    }
    return { positions, normals, indices };
}

// How many corners a tube of `count` rings of `sides` has, and its triangles, to size its arrays.
export function tubeSize(count, sides) {
    return { corners: count * (sides + 1), indices: tubeIndices(count, sides) };
}

function tubeIndices(count, sides) {
    const indices = [];
    const ring = sides + 1;
    for (let i = 0; i < count - 1; i++) {
        for (let j = 0; j < sides; j++) {
            const a = i * ring + j;
            indices.push(a, a + ring, a + 1, a + 1, a + ring, a + ring + 1);
        }
    }
    return indices;
}

// The corners of a tube that follows `points`, written into `positions` and `normals` (sized by
// tubeSize). Used for the arms, which bend every frame.
export function fillTube(points, radius, sides, positions, normals) {
    let side = { x: 0, y: 0, z: 1 };
    let k = 0;
    for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const q = points[Math.min(points.length - 1, i + 1)];
        const o = points[Math.max(0, i - 1)];
        let tx = q.x - o.x;
        let ty = q.y - o.y;
        let tz = q.z - o.z;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl;
        ty /= tl;
        tz /= tl;
        // keep the ring's "side" square to the tube so it never twists
        const d = side.x * tx + side.y * ty + side.z * tz;
        let sx = side.x - tx * d;
        let sy = side.y - ty * d;
        let sz = side.z - tz * d;
        let sl = Math.hypot(sx, sy, sz);
        if (sl < 1e-4) {
            sx = -ty;
            sy = tx;
            sz = 0;
            sl = Math.hypot(sx, sy, sz) || 1;
        }
        sx /= sl;
        sy /= sl;
        sz /= sl;
        side = { x: sx, y: sy, z: sz };
        const bx = ty * sz - tz * sy;
        const by = tz * sx - tx * sz;
        const bz = tx * sy - ty * sx;
        const r = typeof radius === "function" ? radius(i / (points.length - 1)) : radius;
        for (let j = 0; j <= sides; j++) {
            const a = (j / sides) * TAU;
            const c = Math.cos(a);
            const s = Math.sin(a);
            const nx = sx * c + bx * s;
            const ny = sy * c + by * s;
            const nz = sz * c + bz * s;
            positions[k] = p.x + nx * r;
            positions[k + 1] = p.y + ny * r;
            positions[k + 2] = p.z + nz * r;
            normals[k] = nx;
            normals[k + 1] = ny;
            normals[k + 2] = nz;
            k += 3;
        }
    }
}

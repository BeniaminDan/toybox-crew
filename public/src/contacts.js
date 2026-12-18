// Where two boxes (or a box and the ground) touch: up to four points per pair, each with the
// direction to push them apart and how deep they overlap. Boxes are checked along their 15
// possible separating directions; the shallowest one is where they touch.

const SKIN = 0.01; // metres: points this close count as touching, so stacks don't flicker
const EDGE_BIAS = 0.95; // an edge-to-edge touch must be clearly shallower than a face touch to win
const EDGE_MARGIN = 0.01; // metres, the "clearly"
const MOST = 4;

// Contacts are reused between steps; `list.length` is how many are in use.
export class ContactList {
    #pool = [];
    length = 0;

    clear() {
        this.length = 0;
    }

    get(i) {
        return this.#pool[i];
    }

    add(a, b, px, py, pz, nx, ny, nz, depth) {
        let c = this.#pool[this.length];
        if (!c) {
            c = {};
            this.#pool.push(c);
        }
        this.length++;
        c.a = a;
        c.b = b;
        c.px = px;
        c.py = py;
        c.pz = pz;
        c.nx = nx;
        c.ny = ny;
        c.nz = nz;
        c.depth = depth;
        return c;
    }
}

// The ground is the plane y = 0 out to `edge` metres from the middle; `ground` stands for it.
export function boxOnGround(ground, box, list, edge = Infinity) {
    const r = box.r;
    let found = 0;
    for (let i = 0; i < 8; i++) {
        const lx = i & 1 ? box.hx : -box.hx;
        const ly = i & 2 ? box.hy : -box.hy;
        const lz = i & 4 ? box.hz : -box.hz;
        const y = box.y + r[3] * lx + r[4] * ly + r[5] * lz;
        if (y >= SKIN) continue;
        const x = box.x + r[0] * lx + r[1] * ly + r[2] * lz;
        const z = box.z + r[6] * lx + r[7] * ly + r[8] * lz;
        if (x * x + z * z > edge * edge || y < -0.15) continue; // over the edge, or already fallen past it
        list.add(ground, box, x, y / 2, z, 0, 1, 0, -y);
        if (++found === MOST) return;
    }
}

// ---- box against box ----

const axesA = [0, 0, 0, 0, 0, 0, 0, 0, 0];
const axesB = [0, 0, 0, 0, 0, 0, 0, 0, 0];
const polyIn = new Float64Array(8 * 3);
const polyOut = new Float64Array(8 * 3);
const found = new Float64Array(8 * 4); // x, y, z, depth

function readAxes(body, out) {
    const r = body.r;
    for (let i = 0; i < 3; i++) {
        out[i * 3] = r[i];
        out[i * 3 + 1] = r[3 + i];
        out[i * 3 + 2] = r[6 + i];
    }
}

const halfOf = (body, i) => (i === 0 ? body.hx : i === 1 ? body.hy : body.hz);

// How far the two boxes reach along direction (lx, ly, lz), minus how far apart their middles are.
function overlap(a, b, lx, ly, lz, tx, ty, tz) {
    let ra = 0;
    let rb = 0;
    for (let k = 0; k < 3; k++) {
        ra += halfOf(a, k) * Math.abs(axesA[k * 3] * lx + axesA[k * 3 + 1] * ly + axesA[k * 3 + 2] * lz);
        rb += halfOf(b, k) * Math.abs(axesB[k * 3] * lx + axesB[k * 3 + 1] * ly + axesB[k * 3 + 2] * lz);
    }
    return ra + rb - Math.abs(tx * lx + ty * ly + tz * lz);
}

export function boxOnBox(a, b, list) {
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const tz = b.z - a.z;
    const reach = Math.hypot(a.hx, a.hy, a.hz) + Math.hypot(b.hx, b.hy, b.hz) + SKIN;
    if (tx * tx + ty * ty + tz * tz > reach * reach) return;
    readAxes(a, axesA);
    readAxes(b, axesB);

    let faceDepth = Infinity;
    let faceAxis = -1; // 0..2 a's faces, 3..5 b's faces
    for (let k = 0; k < 6; k++) {
        const axes = k < 3 ? axesA : axesB;
        const j = (k % 3) * 3;
        const d = overlap(a, b, axes[j], axes[j + 1], axes[j + 2], tx, ty, tz);
        if (d < -SKIN) return;
        if (d < faceDepth) {
            faceDepth = d;
            faceAxis = k;
        }
    }
    let edgeDepth = Infinity;
    let edgeI = -1;
    let edgeJ = -1;
    let ex = 0;
    let ey = 0;
    let ez = 0;
    for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
            const ai = i * 3;
            const bj = j * 3;
            let lx = axesA[ai + 1] * axesB[bj + 2] - axesA[ai + 2] * axesB[bj + 1];
            let ly = axesA[ai + 2] * axesB[bj] - axesA[ai] * axesB[bj + 2];
            let lz = axesA[ai] * axesB[bj + 1] - axesA[ai + 1] * axesB[bj];
            const l = Math.hypot(lx, ly, lz);
            if (l < 1e-3) continue; // nearly parallel edges: the faces cover it
            lx /= l;
            ly /= l;
            lz /= l;
            const d = overlap(a, b, lx, ly, lz, tx, ty, tz);
            if (d < -SKIN) return;
            if (d < edgeDepth) {
                edgeDepth = d;
                edgeI = i;
                edgeJ = j;
                ex = lx;
                ey = ly;
                ez = lz;
            }
        }
    }

    if (edgeI >= 0 && edgeDepth < faceDepth * EDGE_BIAS - EDGE_MARGIN) {
        if (ex * tx + ey * ty + ez * tz < 0) {
            ex = -ex;
            ey = -ey;
            ez = -ez;
        }
        edgeContact(a, b, edgeI, edgeJ, ex, ey, ez, edgeDepth, list);
        return;
    }
    const onA = faceAxis < 3;
    const axes = onA ? axesA : axesB;
    const j = (faceAxis % 3) * 3;
    let nx = axes[j];
    let ny = axes[j + 1];
    let nz = axes[j + 2];
    if (nx * tx + ny * ty + nz * tz < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
    }
    // n points from a to b. The reference face belongs to the box whose axis won.
    if (onA) faceContact(a, b, axesA, axesB, faceAxis % 3, nx, ny, nz, a, b, nx, ny, nz, list);
    else faceContact(b, a, axesB, axesA, faceAxis % 3, -nx, -ny, -nz, a, b, nx, ny, nz, list);
}

// Clips the touching face of `inc` against the sides of `ref`'s face. (fx, fy, fz) is the
// reference face's outward direction; (nx, ny, nz) the a-to-b direction stored on the contact.
function faceContact(ref, inc, refAxes, incAxes, i, fx, fy, fz, a, b, nx, ny, nz, list) {
    // the incident face is the one of `inc` that faces most against the reference face
    let best = -1;
    let most = -1;
    for (let k = 0; k < 3; k++) {
        const d = Math.abs(incAxes[k * 3] * fx + incAxes[k * 3 + 1] * fy + incAxes[k * 3 + 2] * fz);
        if (d > most) {
            most = d;
            best = k;
        }
    }
    const kb = best * 3;
    const s = incAxes[kb] * fx + incAxes[kb + 1] * fy + incAxes[kb + 2] * fz > 0 ? -1 : 1;
    const hb = halfOf(inc, best);
    const cx = inc.x + incAxes[kb] * s * hb;
    const cy = inc.y + incAxes[kb + 1] * s * hb;
    const cz = inc.z + incAxes[kb + 2] * s * hb;
    const u = ((best + 1) % 3) * 3;
    const v = ((best + 2) % 3) * 3;
    const hu = halfOf(inc, (best + 1) % 3);
    const hv = halfOf(inc, (best + 2) % 3);
    const corners = [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
    ];
    for (let k = 0; k < 4; k++) {
        const [su, sv] = corners[k];
        polyIn[k * 3] = cx + incAxes[u] * su * hu + incAxes[v] * sv * hv;
        polyIn[k * 3 + 1] = cy + incAxes[u + 1] * su * hu + incAxes[v + 1] * sv * hv;
        polyIn[k * 3 + 2] = cz + incAxes[u + 2] * su * hu + incAxes[v + 2] * sv * hv;
    }
    let count = 4;
    // the four side planes of the reference face
    const hr = halfOf(ref, i);
    const rx = ref.x + fx * hr;
    const ry = ref.y + fy * hr;
    const rz = ref.z + fz * hr;
    let from = polyIn;
    let to = polyOut;
    for (const side of [(i + 1) % 3, (i + 2) % 3]) {
        const px = refAxes[side * 3];
        const py = refAxes[side * 3 + 1];
        const pz = refAxes[side * 3 + 2];
        const limit = halfOf(ref, side);
        const middle = px * ref.x + py * ref.y + pz * ref.z;
        for (const sign of [1, -1]) {
            count = clip(from, count, to, px * sign, py * sign, pz * sign, sign * middle + limit);
            if (count === 0) return;
            const swap = from;
            from = to;
            to = swap;
        }
    }
    // keep the points that sink below the reference face
    const plane = fx * rx + fy * ry + fz * rz;
    let kept = 0;
    for (let k = 0; k < count; k++) {
        const x = from[k * 3];
        const y = from[k * 3 + 1];
        const z = from[k * 3 + 2];
        const depth = plane - (fx * x + fy * y + fz * z);
        if (depth < -SKIN) continue;
        found[kept * 4] = x + fx * depth * 0.5;
        found[kept * 4 + 1] = y + fy * depth * 0.5;
        found[kept * 4 + 2] = z + fz * depth * 0.5;
        found[kept * 4 + 3] = depth;
        kept++;
    }
    if (kept > MOST)
        kept = keepSpread(
            kept,
            refAxes[((i + 1) % 3) * 3],
            refAxes[((i + 1) % 3) * 3 + 1],
            refAxes[((i + 1) % 3) * 3 + 2],
            refAxes[((i + 2) % 3) * 3],
            refAxes[((i + 2) % 3) * 3 + 1],
            refAxes[((i + 2) % 3) * 3 + 2],
        );
    for (let k = 0; k < kept; k++) {
        list.add(a, b, found[k * 4], found[k * 4 + 1], found[k * 4 + 2], nx, ny, nz, found[k * 4 + 3]);
    }
}

// One Sutherland-Hodgman pass: keeps the part of the polygon where p . x <= limit.
function clip(from, count, to, px, py, pz, limit) {
    let out = 0;
    for (let k = 0; k < count; k++) {
        const n = (k + 1) % count;
        const ax = from[k * 3];
        const ay = from[k * 3 + 1];
        const az = from[k * 3 + 2];
        const bx = from[n * 3];
        const by = from[n * 3 + 1];
        const bz = from[n * 3 + 2];
        const da = px * ax + py * ay + pz * az - limit;
        const db = px * bx + py * by + pz * bz - limit;
        if (da <= 0) {
            to[out * 3] = ax;
            to[out * 3 + 1] = ay;
            to[out * 3 + 2] = az;
            out++;
        }
        if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
            const t = da / (da - db);
            to[out * 3] = ax + (bx - ax) * t;
            to[out * 3 + 1] = ay + (by - ay) * t;
            to[out * 3 + 2] = az + (bz - az) * t;
            out++;
        }
        if (out >= 8) break;
    }
    return out;
}

// Keeps four points that span the patch: the furthest each way along the face's two sides.
function keepSpread(count, ux, uy, uz, vx, vy, vz) {
    const pick = [-1, -1, -1, -1];
    const best = [-Infinity, -Infinity, -Infinity, -Infinity];
    for (let k = 0; k < count; k++) {
        const x = found[k * 4];
        const y = found[k * 4 + 1];
        const z = found[k * 4 + 2];
        const u = ux * x + uy * y + uz * z;
        const v = vx * x + vy * y + vz * z;
        const score = [u + v, u - v, -u - v, -u + v];
        for (let q = 0; q < 4; q++) {
            if (score[q] > best[q]) {
                best[q] = score[q];
                pick[q] = k;
            }
        }
    }
    const unique = [...new Set(pick)];
    const copy = unique.map((k) => [found[k * 4], found[k * 4 + 1], found[k * 4 + 2], found[k * 4 + 3]]);
    copy.forEach((p, k) => found.set(p, k * 4));
    return copy.length;
}

function edgeContact(a, b, i, j, nx, ny, nz, depth, list) {
    // the edge of a that sticks out furthest towards b, and the edge of b furthest towards a
    let pax = a.x;
    let pay = a.y;
    let paz = a.z;
    let pbx = b.x;
    let pby = b.y;
    let pbz = b.z;
    for (let k = 0; k < 3; k++) {
        if (k !== i) {
            const s = axesA[k * 3] * nx + axesA[k * 3 + 1] * ny + axesA[k * 3 + 2] * nz < 0 ? -1 : 1;
            const h = halfOf(a, k) * s;
            pax += axesA[k * 3] * h;
            pay += axesA[k * 3 + 1] * h;
            paz += axesA[k * 3 + 2] * h;
        }
        if (k !== j) {
            const s = axesB[k * 3] * nx + axesB[k * 3 + 1] * ny + axesB[k * 3 + 2] * nz > 0 ? -1 : 1;
            const h = halfOf(b, k) * s;
            pbx += axesB[k * 3] * h;
            pby += axesB[k * 3 + 1] * h;
            pbz += axesB[k * 3 + 2] * h;
        }
    }
    const dax = axesA[i * 3];
    const day = axesA[i * 3 + 1];
    const daz = axesA[i * 3 + 2];
    const dbx = axesB[j * 3];
    const dby = axesB[j * 3 + 1];
    const dbz = axesB[j * 3 + 2];
    // closest points between the two edge lines, kept on the edges
    const rx = pax - pbx;
    const ry = pay - pby;
    const rz = paz - pbz;
    const e = dax * dbx + day * dby + daz * dbz;
    const f = dbx * rx + dby * ry + dbz * rz;
    const c = dax * rx + day * ry + daz * rz;
    const den = 1 - e * e;
    const ha = halfOf(a, i);
    const hb = halfOf(b, j);
    let s = den > 1e-6 ? (e * f - c) / den : 0;
    s = Math.max(-ha, Math.min(ha, s));
    let t = Math.max(-hb, Math.min(hb, e * s + f));
    s = Math.max(-ha, Math.min(ha, e * t - c));
    t = Math.max(-hb, Math.min(hb, e * s + f));
    const x = (pax + dax * s + pbx + dbx * t) / 2;
    const y = (pay + day * s + pby + dby * t) / 2;
    const z = (paz + daz * s + pbz + dbz * t) / 2;
    list.add(a, b, x, y, z, nx, ny, nz, depth);
}

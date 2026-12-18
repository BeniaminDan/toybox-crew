// 4x4 matrices for WebGL, stored column by column in a Float32Array.

function identity() {
    const m = new Float32Array(16);
    m[0] = m[5] = m[10] = m[15] = 1;
    return m;
}

export const IDENTITY = identity(); // shared: never change it

export function multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
        for (let row = 0; row < 4; row++) {
            let sum = 0;
            for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
            out[col * 4 + row] = sum;
        }
    }
    return out;
}

// Multiplies left to right, so the last one is applied to a shape first.
export const chain = (...matrices) => matrices.reduce((a, b) => multiply(a, b));

export function translation(x, y, z) {
    const m = identity();
    m[12] = x;
    m[13] = y;
    m[14] = z;
    return m;
}

export function scaling(x, y = x, z = x) {
    const m = identity();
    m[0] = x;
    m[5] = y;
    m[10] = z;
    return m;
}

export function rotationX(angle) {
    const m = identity();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    m[5] = c;
    m[6] = s;
    m[9] = -s;
    m[10] = c;
    return m;
}

export function rotationY(angle) {
    const m = identity();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    m[0] = c;
    m[2] = -s;
    m[8] = s;
    m[10] = c;
    return m;
}

export function rotationZ(angle) {
    const m = identity();
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    m[0] = c;
    m[1] = s;
    m[4] = -s;
    m[5] = c;
    return m;
}

// Puts a shape's x, y and z axes along `right`, `up` and `out`, with its middle at `origin`.
export function basis(right, up, out, origin) {
    return new Float32Array([
        right.x, right.y, right.z, 0,
        up.x, up.y, up.z, 0,
        out.x, out.y, out.z, 0,
        origin.x, origin.y, origin.z, 1,
    ]); // prettier-ignore
}

export function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2);
    const m = new Float32Array(16);
    m[0] = f / aspect;
    m[5] = f;
    m[10] = (far + near) / (near - far);
    m[11] = -1;
    m[14] = (2 * far * near) / (near - far);
    return m;
}

export function lookAt(eye, target, up) {
    let zx = eye.x - target.x;
    let zy = eye.y - target.y;
    let zz = eye.z - target.z;
    const zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl;
    zy /= zl;
    zz /= zl;
    let xx = up.y * zz - up.z * zy;
    let xy = up.z * zx - up.x * zz;
    let xz = up.x * zy - up.y * zx;
    const xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl;
    xy /= xl;
    xz /= xl;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
        xx, yx, zx, 0,
        xy, yy, zy, 0,
        xz, yz, zz, 0,
        -(xx * eye.x + xy * eye.y + xz * eye.z),
        -(yx * eye.x + yy * eye.y + yz * eye.z),
        -(zx * eye.x + zy * eye.y + zz * eye.z),
        1,
    ]); // prettier-ignore
}

// Where a point lands: x, y and z in -1..1 once divided by w.
export function apply(m, p) {
    return {
        x: m[0] * p.x + m[4] * p.y + m[8] * p.z + m[12],
        y: m[1] * p.x + m[5] * p.y + m[9] * p.z + m[13],
        z: m[2] * p.x + m[6] * p.y + m[10] * p.z + m[14],
        w: m[3] * p.x + m[7] * p.y + m[11] * p.z + m[15],
    };
}

// The 3x3 that turns a shape's normals, so squashed shapes still light correctly.
export function normalMatrix(m) {
    const [a, b, c, , d, e, f, , g, h, i] = m;
    const det = a * (e * i - f * h) - d * (b * i - c * h) + g * (b * f - c * e) || 1;
    // inverse, then transposed
    return new Float32Array([
        (e * i - f * h) / det, (g * f - d * i) / det, (d * h - g * e) / det,
        (h * c - b * i) / det, (a * i - g * c) / det, (g * b - a * h) / det,
        (b * f - e * c) / det, (d * c - a * f) / det, (a * e - d * b) / det,
    ]); // prettier-ignore
}

export function invert(m) {
    const out = new Float32Array(16);
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06 || 1;
    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) / det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) / det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) / det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) / det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) / det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) / det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) / det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) / det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) / det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) / det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) / det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) / det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) / det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) / det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) / det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) / det;
    return out;
}

export const TAU = Math.PI * 2;

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const lerp = (from, to, amount) => from + (to - from) * amount;

// How far apart two things are along the ground, ignoring height.
export const apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Ways to get from 0 to 1. Every move in the toy picks one, so nothing moves at a steady speed.
export const EASE = {
    linear: (t) => t,
    in: (t) => t * t * t,
    out: (t) => 1 - (1 - t) ** 3,
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
    // Goes a little past the end and settles back, like something with weight.
    back: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
    // Runs out and comes straight back, for knocks and bumps.
    there: (t) => Math.sin(t * Math.PI),
};

// The shortest turn from angle `from` to angle `to`, between -PI and PI.
export function turnBetween(to, from) {
    let d = (to - from) % TAU;
    if (d > Math.PI) d -= TAU;
    if (d < -Math.PI) d += TAU;
    return d;
}

import { clamp, lerp, EASE } from "./maths.js";
import { slotTurn } from "./build.js";

// Where a builder's hands go, and where a block he carries goes, each frame.

const CARRY = { up: 0.4, out: 0.24 }; // where a carried block sits, from his feet
const OVERHEAD = 0.45; // metres a block is lifted over his head to climb with it
const HANDS_KEEP = { holding: 30, free: 14 }; // how fast hands catch up, per second

export const forward = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

// A carried block in his hands; `overhead` 0..1 lifts it over his hat.
export function carryPose(b, overhead = 0) {
    const f = forward(b.yaw);
    return {
        x: b.x + f.x * CARRY.out * (1 - overhead * 0.6),
        y:
            b.lift +
            CARRY.up * (1 - b.crouch * 0.45) +
            OVERHEAD * overhead +
            Math.abs(Math.sin(b.stride)) * 0.015 * b.walking,
        z: b.z + f.z * CARRY.out * (1 - overhead * 0.6),
        ...turnOf(b.yaw),
    };
}

// Putting a block on: up out of his hands to just above the top, across, then down onto the
// slot. Going up first means a block never sweeps through the build on its way.
export function placePose(from, slot, t, time) {
    const above = slot.y + 0.06;
    const top = {
        x: from.x,
        y: Math.max(from.y, above),
        z: from.z,
        qw: from.qw,
        qx: from.qx,
        qy: from.qy,
        qz: from.qz,
    };
    const over = { x: slot.x, y: above, z: slot.z, ...slotTurn(slot) };
    const rise = time * 0.35;
    const across = time * 0.75;
    if (t < rise) return blend(from, top, EASE.inOut(t / rise));
    if (t < across) return blend(top, over, EASE.inOut((t - rise) / (across - rise)));
    return { ...over, y: lerp(above, slot.y + 0.002, EASE.inOut(clamp((t - across) / (time - across), 0, 1))) };
}

export const turnOf = (yaw) => ({ qw: Math.cos(yaw / 2), qx: 0, qy: Math.sin(yaw / 2), qz: 0 });

export const poseOf = (body) => ({
    x: body.x,
    y: body.y,
    z: body.z,
    qw: body.qw,
    qx: body.qx,
    qy: body.qy,
    qz: body.qz,
});

export function blend(a, b, t) {
    // nlerp between two turns, taking the short way round
    const sign = a.qw * b.qw + a.qx * b.qx + a.qy * b.qy + a.qz * b.qz < 0 ? -1 : 1;
    return {
        x: lerp(a.x, b.x, t),
        y: lerp(a.y, b.y, t),
        z: lerp(a.z, b.z, t),
        qw: lerp(a.qw * sign, b.qw, t),
        qx: lerp(a.qx * sign, b.qx, t),
        qy: lerp(a.qy * sign, b.qy, t),
        qz: lerp(a.qz * sign, b.qz, t),
    };
}

// Moves his hands towards the sides of `block`, or into the pose he's in.
export function placeHands(b, block, seconds, time) {
    const f = forward(b.yaw);
    const right = { x: f.z, z: -f.x };
    const shoulder = 0.46 - b.crouch * 0.16 - b.sit * 0.15;
    // lying down turns his whole body about his feet: on his back (lie 1) or face down (-1)
    const tip = (-b.lie * Math.PI) / 2;
    const raise = Math.abs(b.lie) * 0.13;
    let goals;
    if (block) {
        const half = Math.max(block.hx, block.hz) + 0.03;
        goals = [
            { x: block.x - right.x * half, y: block.y, z: block.z - right.z * half },
            { x: block.x + right.x * half, y: block.y, z: block.z + right.z * half },
        ];
    } else {
        const at = (side, out, up, across = 0.2) => {
            const y = shoulder + up;
            const ahead = out * Math.cos(tip) + y * Math.sin(tip);
            return {
                x: b.x + f.x * ahead + right.x * side * across,
                y: b.lift + raise + y * Math.cos(tip) - out * Math.sin(tip),
                z: b.z + f.z * ahead + right.z * side * across,
            };
        };
        const wave = Math.sin(time * 14);
        const swing = Math.sin(b.stride) * 0.08 * b.walking;
        const poses = {
            rest: () => [at(-1, -swing, -0.2, 0.2), at(1, swing, -0.2, 0.2)],
            slump: () => [at(-1, 0.02, -0.26, 0.15), at(1, 0.02, -0.26, 0.15)],
            hips: () => [at(-1, -0.02, -0.12, 0.27), at(1, -0.02, -0.12, 0.27)],
            stomp: () => [at(-1, 0.05, -0.1, 0.26), at(1, 0.05, -0.1 + wave * 0.03, 0.26)],
            point: () => [at(-1, -0.02, -0.12, 0.26), at(1, 0.3, 0.06, 0.1)],
            wave: () => [at(-1, -0.02, -0.2, 0.2), at(1, 0.05, 0.3 + wave * 0.04, 0.3 + wave * 0.06)],
            jump: () => [at(-1, 0, 0.3 + wave * 0.05, 0.22), at(1, 0, 0.3 - wave * 0.05, 0.22)],
            cheer: () => [at(-1, 0.02, 0.34, 0.2), at(1, 0.02, 0.34, 0.2)],
            guard: () => [at(-1, 0.1, 0.02 + wave * 0.01, 0.42), at(1, 0.1, 0.02 - wave * 0.01, 0.42)],
            flail: () => [at(-1, 0.05, 0.18 + wave * 0.12, 0.3), at(1, 0.05, 0.18 - wave * 0.12, 0.3)],
            // steadying the boots of a mate standing on his hat
            brace: () => [at(-1, 0.02, 0.36, 0.12), at(1, 0.02, 0.36, 0.12)],
            // a ladder on his right shoulder: steadied from below and in front
            shoulder: () => [at(-1, 0.12, 0.02, 0.05), at(1, 0.06, 0.03, 0.25)],
            // on a barrow's handles
            push: () => [at(-1, 0.34, -0.07, 0.2), at(1, 0.34, -0.07, 0.2)], // the handle ends, with them up
            foot: () => [at(-1, 0.22, 0.02, 0.16), at(1, 0.22, 0.1, 0.16)],
            // something in his right hand: a mug, a sandwich; and up to his mouth for a sip
            hold: () => [at(-1, 0.06, -0.18, 0.2), at(1, 0.17, -0.07, 0.13)],
            sip: () => [at(-1, 0.06, -0.18, 0.2), at(1, 0.15, 0.1, 0.05)],
            // a clipboard held in front, both hands
            read: () => [at(-1, 0.2, -0.06, 0.09), at(1, 0.2, -0.06, 0.09)],
            // a camera up to his eyes
            photo: () => [at(-1, 0.16, 0.13, 0.07), at(1, 0.16, 0.13, 0.07)],
            // hand on chin, thinking
            chin: () => [at(-1, -0.02, -0.12, 0.27), at(1, 0.12, 0.08, 0.04)],
            // folded on his tummy for a nap
            belly: () => [at(-1, 0.14, -0.14, 0.06), at(1, 0.14, -0.1, 0.06)],
        };
        goals = (poses[b.pose] ?? poses.rest)();
    }
    const k = seconds ? Math.min(1, seconds * (block ? HANDS_KEEP.holding : HANDS_KEEP.free)) : 1;
    for (const [hand, goal] of [
        [b.hands.left, goals[0]],
        [b.hands.right, goals[1]],
    ]) {
        hand.x += (goal.x - hand.x) * k;
        hand.y += (goal.y - hand.y) * k;
        hand.z += (goal.z - hand.z) * k;
    }
}

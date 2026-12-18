import { clamp } from "./maths.js";
import { turnOf } from "./builder-hands.js";

// His body between moves: dizzy stars, steam and a camera flash wearing off, blinking, the
// springy wobble after a knock, easing out of a sit, a glance at something, and the box that
// stands for him in the physics.

export const SIZE = [0.34, 0.74, 0.26]; // metres: the box that stands for him in the physics
const SPRING = 60; // per second squared: how stiffly a wobble springs back
const DAMP = 6; // per second: how quickly it dies away
const BLINK = 0.14; // seconds a blink lasts
const BLINK_GAP = [2, 5.5]; // seconds between blinks, shortest and longest
const STAND_UP = 3; // per second: out of a sit or off the ground

export function wearOff(b, seconds) {
    b.stars = Math.max(0, b.stars - seconds);
    b.steam = Math.max(0, b.steam - seconds);
    b.flash = Math.max(0, b.flash - seconds);
    b.blinkIn -= seconds;
    if (b.blinkIn <= 0) {
        b.blink = BLINK;
        b.blinkIn = BLINK_GAP[0] + Math.random() * (BLINK_GAP[1] - BLINK_GAP[0]);
    }
    b.blink = Math.max(0, b.blink - seconds);
    b.wobbleSpeed += (-SPRING * b.wobble - DAMP * b.wobbleSpeed) * seconds;
    b.wobble += b.wobbleSpeed * seconds;
}

// Eases out of sitting or lying once he's doing something else.
export function standUp(b, seconds) {
    const k = seconds * STAND_UP;
    b.sit = Math.max(0, b.sit - k);
    b.lie -= clamp(b.lie, -k, k);
    b.item = null;
}

// A glance overrides where he looks and how he feels for a moment.
export function look(b, seconds) {
    const g = b.glancing;
    if (!g) return;
    g.left -= seconds;
    if (g.left <= 0 || ["react", "held", "fall"].includes(b.state)) {
        b.glancing = null;
        return;
    }
    b.gaze = g.at;
    b.mood = g.mood;
}

// Moves the box that stands for him in the physics, with his speed so pushes feel right.
export function syncBody(b, seconds, before) {
    const body = b.body;
    body.x = b.x;
    body.y = b.lift + SIZE[1] / 2 - b.crouch * 0.12;
    body.z = b.z;
    const turn = turnOf(b.yaw);
    body.setTurn(turn.qw, turn.qx, turn.qy, turn.qz);
    const s = Math.max(1 / 240, seconds);
    body.vx = (b.x - before.x) / s;
    body.vz = (b.z - before.z) / s;
    body.vy = 0;
}

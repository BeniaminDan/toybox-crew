import { clamp, turnBetween } from "./maths.js";
import { vec, add, sub, unit, dot, cross } from "./vec.js";
import { perspective, lookAt, multiply, apply, invert } from "./matrix.js";

const FOV = 0.6; // radians, top to bottom
const LOWEST = 0.3; // radians: any lower and the ground flattens to a line, worst on phones
const HIGHEST = 1.48; // radians: nearly straight down
const TURN = 0.0085; // radians per pixel dragged sideways
const TILT = 0.006; // radians per pixel dragged up or down
const EASE_RATE = 7; // how quickly the camera glides to a chosen view
const FLING_FADE = 3; // how quickly a flung spin slows down
const ZOOM = [0.65, 1.9]; // closest and furthest, the furthest set by the place's size
const FOLLOW_AFTER = 12; // seconds after you last moved the camera before it follows the work
const FOLLOW_RATE = 0.35; // per second: how gently it drifts after the work
const SIDES_CHECKED = 8; // directions round the plot the fit is worked out for
const SNUG = 0.86; // the box's far corners are mostly empty air, so they may go a little past the edge

// A camera that circles a point on the site. Drags turn it, pinches zoom it, two fingers (or
// the right mouse button, or the arrow keys) move it about; left alone, it drifts after the work.
export class Camera {
    yaw = 0;
    pitch = 0.4;
    zoom = 1;
    goal = { yaw: 0, pitch: 0.4, zoom: 1, x: 0, z: 0 };
    furthest = ZOOM[0];
    bounds = 3; // metres from the middle the point it circles may go
    #movedAt = -99; // when you last moved it yourself
    #time = 0;
    eye = vec();
    matrix = null;
    #inverse = null;
    #spin = { yaw: 0, pitch: 0 };
    #held = false;
    #size = { width: 1, height: 1, top: 0, bottom: 0 };

    // `target` is the point it circles; `half` how far round it must stay in view, whichever
    // way the camera turns.
    constructor(target, half) {
        this.target = target;
        this.half = half;
    }

    // `top` and `bottom` are screen pixels kept clear for the bar and hint.
    resize(width, height, top, bottom) {
        this.#size = { width, height, top, bottom };
    }

    // Jumps to a place's own view, looking at `at`.
    start(view, at) {
        this.yaw = this.goal.yaw = view.yaw;
        this.pitch = this.goal.pitch = view.pitch;
        this.zoom = this.goal.zoom = 1;
        this.target.x = this.goal.x = at.x;
        this.target.z = this.goal.z = at.z;
        this.#spin.yaw = this.#spin.pitch = 0;
        this.#movedAt = this.#time;
    }

    // Moved about by a drag of dx, dy pixels: the ground follows the finger.
    pan(dx, dy) {
        const { height } = this.#size;
        const metres = (2 * Math.tan(FOV / 2) * Math.hypot(...this.#offset())) / height;
        const right = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
        const back = { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
        // dragging up moves further in, so a tilted view needs more ground per pixel
        const deep = metres / Math.max(0.35, Math.sin(this.pitch));
        this.#moveTo(
            this.goal.x - right.x * dx * metres - back.x * dy * deep,
            this.goal.z - right.z * dx * metres - back.z * dy * deep,
        );
        this.#movedAt = this.#time;
    }

    // Left alone for a while, it drifts towards `point`, where the work is.
    follow(point, seconds) {
        if (this.#held || this.#time - this.#movedAt < FOLLOW_AFTER || !point) return;
        const k = 1 - Math.exp(-FOLLOW_RATE * seconds);
        this.#moveTo(this.goal.x + (point.x - this.goal.x) * k, this.goal.z + (point.z - this.goal.z) * k);
    }

    #moveTo(x, z) {
        const r = Math.hypot(x, z);
        const k = r > this.bounds ? this.bounds / r : 1;
        this.goal.x = x * k;
        this.goal.z = z * k;
    }

    // From the point it circles to the eye.
    #offset() {
        return [this.eye.x - this.target.x, this.eye.y - this.target.y, this.eye.z - this.target.z];
    }

    hold() {
        this.#held = true;
        this.#movedAt = this.#time;
        this.#spin.yaw = this.#spin.pitch = 0;
        this.goal.yaw = this.yaw;
        this.goal.pitch = this.pitch;
    }

    // Moved by a drag of dx, dy pixels over `seconds`.
    drag(dx, dy, seconds) {
        const yaw = -dx * TURN;
        const pitch = dy * TILT;
        this.yaw += yaw;
        this.pitch = clamp(this.pitch + pitch, LOWEST, HIGHEST);
        this.goal.yaw = this.yaw;
        this.goal.pitch = this.pitch;
        const s = Math.max(1 / 120, seconds);
        this.#spin.yaw = yaw / s;
        this.#spin.pitch = pitch / s;
    }

    // Let go: keeps spinning if it was flung, stops if the finger rested first.
    release(still) {
        this.#held = false;
        if (still) this.#spin.yaw = this.#spin.pitch = 0;
        this.#spin.yaw = clamp(this.#spin.yaw, -7, 7);
        this.#spin.pitch = clamp(this.#spin.pitch, -3, 3);
    }

    zoomBy(factor) {
        this.goal.zoom = clamp(this.goal.zoom * factor, this.furthest, ZOOM[1]);
        this.#movedAt = this.#time;
    }

    update(seconds) {
        this.#time += seconds;
        if (!this.#held) {
            this.goal.yaw += this.#spin.yaw * seconds;
            this.goal.pitch = clamp(this.goal.pitch + this.#spin.pitch * seconds, LOWEST, HIGHEST);
            const fade = Math.exp(-FLING_FADE * seconds);
            this.#spin.yaw *= fade;
            this.#spin.pitch *= fade;
        }
        const k = this.#held ? 1 : 1 - Math.exp(-EASE_RATE * seconds);
        this.yaw += turnBetween(this.goal.yaw, this.yaw) * k;
        this.pitch += (this.goal.pitch - this.pitch) * k;
        const ease = 1 - Math.exp(-EASE_RATE * seconds);
        this.zoom += (this.goal.zoom - this.zoom) * ease;
        this.target.x += (this.goal.x - this.target.x) * ease;
        this.target.z += (this.goal.z - this.target.z) * ease;
        this.#place();
    }

    get forward() {
        return unit(sub(this.target, this.eye));
    }

    #place() {
        const { width, height, top, bottom } = this.#size;
        const aspect = width / height;
        const room = Math.max(0.3, (height - top - bottom) / height);
        const tall = Math.tan(FOV / 2) * room;
        const wide = Math.tan(FOV / 2) * aspect * 0.96;
        const distance = this.#fit(tall, wide) / this.zoom;
        const flat = Math.cos(this.pitch);
        this.eye = add(
            this.target,
            vec(
                Math.sin(this.yaw) * flat * distance,
                Math.sin(this.pitch) * distance,
                Math.cos(this.yaw) * flat * distance,
            ),
        );
        const lens = perspective(FOV, aspect, distance * 0.15, distance * 8);
        // shift the picture so the tower sits in the middle of the free space, not the screen
        const centre = top + (height - top - bottom) / 2;
        lens[9] = -(1 - (2 * centre) / height);
        this.matrix = multiply(lens, lookAt(this.eye, this.target, vec(0, 1, 0)));
        this.#inverse = invert(this.matrix);
    }

    // How far back the camera must sit, at this tilt, for every corner of a box round the point
    // it circles to show from any side. Checking every side keeps the camera from moving in and
    // out as it circles.
    #fit(tall, wide) {
        const h = this.half;
        const low = vec(-h, -this.target.y, -h);
        const high = vec(h, 1.6 - this.target.y, h);
        const up = Math.sin(this.pitch);
        const flat = Math.cos(this.pitch);
        let most = 0;
        for (let i = 0; i < SIDES_CHECKED; i++) {
            const yaw = (i / SIDES_CHECKED) * Math.PI * 2;
            const out = vec(Math.sin(yaw) * flat, up, Math.cos(yaw) * flat); // towards the camera
            const right = vec(Math.cos(yaw), 0, -Math.sin(yaw));
            const above = cross(out, right);
            for (const x of [low.x, high.x])
                for (const y of [low.y, high.y])
                    for (const z of [low.z, high.z]) {
                        const p = vec(x, y, z);
                        const near = dot(p, out);
                        most = Math.max(
                            most,
                            near + Math.abs(dot(p, right)) / wide,
                            near + Math.abs(dot(p, above)) / tall,
                        );
                    }
        }
        return most * SNUG;
    }

    // Where a point shows on screen, in pixels, or null if it's behind the camera.
    project(p) {
        const c = apply(this.matrix, p);
        if (c.w <= 0) return null;
        const { width, height } = this.#size;
        return { x: (c.x / c.w + 1) * 0.5 * width, y: (1 - c.y / c.w) * 0.5 * height, depth: c.w };
    }

    // The line from the camera through a screen point.
    ray(x, y) {
        const { width, height } = this.#size;
        const nx = (x / width) * 2 - 1;
        const ny = 1 - (y / height) * 2;
        const near = apply(this.#inverse, vec(nx, ny, -1));
        const far = apply(this.#inverse, vec(nx, ny, 1));
        const a = vec(near.x / near.w, near.y / near.w, near.z / near.w);
        const b = vec(far.x / far.w, far.y / far.w, far.z / far.w);
        return { from: a, along: unit(sub(b, a)) };
    }
}

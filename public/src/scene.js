import { vec, unit } from "./vec.js";
import { chain, translation, scaling, multiply, rotationX, rotationY, rotationZ } from "./matrix.js";
import { addBuilder } from "./builder-art.js";
import { BLOCKS } from "./places.js";
import { slotTurn } from "./build.js";

const LIGHT = unit(vec(-0.45, 0.85, 0.5)); // where the light comes from, for the shading
const SHADOW_FROM = unit(vec(-0.3, 1, -0.22)); // and for the flat shadows on the ground

// Squashes anything flat onto the ground, along the shadow light.
function shadowMatrix(height) {
    const kx = SHADOW_FROM.x / SHADOW_FROM.y;
    const kz = SHADOW_FROM.z / SHADOW_FROM.y;
    return new Float32Array([1, 0, 0, 0, -kx, 0, -kz, 0, 0, 0, 1, 0, kx * height, height, kz * height, 1]);
}
const ON_GROUND = shadowMatrix(0.004);

// A body's place and turn as a 4x4 matrix (columns first).
function bodyMatrix(b) {
    const r = b.r;
    return new Float32Array([r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, b.x, b.y, b.z, 1]);
}

// Collects every part, and the flat shadows of the ones that cast them, then draws them.
class Painter {
    shadows = [];
    parts = [];

    constructor(renderer, edge) {
        this.renderer = renderer;
        this.edge = edge;
    }

    add(shape, model, colour, shadow = true) {
        this.parts.push([shape, model, colour]);
        // no shadow for things past the edge of the ground, or fallen below it
        const x = model[12];
        const y = model[13];
        const z = model[14];
        if (shadow && y > -0.05 && x * x + z * z < this.edge * this.edge) this.shadows.push([shape, model]);
    }

    paint(shadowColour) {
        const renderer = this.renderer;
        renderer.flat(true);
        for (const [shape, model] of this.shadows) renderer.draw(shape, multiply(ON_GROUND, model), shadowColour);
        renderer.flat(false);
        for (const [shape, model, colour] of this.parts) renderer.draw(shape, model, colour);
    }
}

function drawGround(renderer, shapes, place) {
    const flat = (radius, height, y, colour, round = 0.02) =>
        renderer.draw(shapes.slab(radius, height, round), translation(0, y, 0), colour);
    if (place.edge === Infinity) {
        flat(60, 0.01, -0.04, place.ring, 0);
        flat(place.plot, 0.04, -0.04, place.ground);
        return;
    }
    if (place.blocks === "toy") {
        // a round table over a floor
        flat(60, 0.01, -1.62, "#ddd2e3", 0);
        flat(place.edge, 0.09, -0.09, place.ground, 0.03);
        flat(place.edge * 0.97, 0.02, -0.1, place.ring, 0);
        for (let i = 0; i < 4; i++) {
            const a = Math.PI / 4 + (i * Math.PI) / 2;
            const m = chain(
                translation(Math.cos(a) * place.edge * 0.62, -1.62, Math.sin(a) * place.edge * 0.62),
                scaling(0.16, 1.55, 0.16),
            );
            renderer.draw(shapes.pill, m, place.ring);
        }
        return;
    }
    // a floating island: grass on a rock
    renderer.draw(shapes.rock(place.edge * 1.01, 1.7), translation(0, -0.05, 0), "#b59a7d");
    flat(place.edge, 0.07, -0.07, place.ground, 0.04);
}

// One block: its body, and lighter panels on its faces so it reads as a crate, a toy or a stone.
function addBlock(p, shapes, block) {
    const style = BLOCKS[block.style];
    const [w, h, d] = style.size;
    const m = bodyMatrix(block);
    const colour = style.colours[block.tint % style.colours.length];
    p.add(shapes.block(w, h, d), m, colour);
    if (block.style === "crate") {
        p.add(shapes.block(w * 0.8, h * 0.66, d * 1.04), m, style.trim, false);
        p.add(shapes.block(w * 1.04, h * 0.66, d * 0.7), m, style.trim, false);
        p.add(shapes.block(w * 0.8, h * 1.04, d * 0.7), m, style.trim, false);
    } else if (block.style === "toy") {
        p.add(shapes.block(h * 0.72, h * 0.72, d * 1.04), m, style.trim, false);
        p.add(shapes.block(w * 1.04, h * 0.66, d * 0.66), m, style.trim, false);
    } else {
        p.add(shapes.block(w * 0.5, h * 1.03, d * 1.03), m, style.trim, false);
    }
}

// A little flag on top of a finished big build, in the colours of the one who finished it.
function addFlag(p, shapes, build, time) {
    const top = build.top();
    const pole = 0.34;
    p.add(shapes.pill, chain(translation(top.x, top.y - 0.01, top.z), scaling(0.022, pole, 0.022)), "#4a4157");
    const wave = Math.sin(time * 4 + build.x) * 0.25;
    const cloth = chain(
        translation(top.x, top.y + pole - 0.07, top.z),
        rotationY(build.yaw + wave),
        translation(0.09, 0, 0),
    );
    p.add(shapes.cube, chain(cloth, rotationZ(wave * 0.2), scaling(0.17, 0.11, 0.012)), build.flag);
    p.add(shapes.cube, chain(cloth, translation(0, 0, 0.002), scaling(0.17, 0.025, 0.014)), "#fff7ea", false);
}

function addConfetti(p, shapes, bits) {
    for (const c of bits) {
        const m = chain(
            translation(c.x, c.y, c.z),
            rotationY(c.spin),
            rotationX(c.spin * 1.7),
            scaling(0.035, 0.006, 0.024),
        );
        p.add(shapes.sharpCube, m, c.colour, false);
    }
}

// A quaternion as a 3x3 turn, rows first, like a body's.
function turnMatrix({ qw: w, qx: x, qy: y, qz: z }) {
    return [
        1 - 2 * (y * y + z * z),
        2 * (x * y - w * z),
        2 * (x * z + w * y),
        2 * (x * y + w * z),
        1 - 2 * (x * x + z * z),
        2 * (y * z - w * x),
        2 * (x * z - w * y),
        2 * (y * z + w * x),
        1 - 2 * (x * x + y * y),
    ];
}

// Where a block you're holding would go: its outline, in white.
function addGhost(p, shapes, slot, size, time) {
    const m = bodyMatrix({ x: slot.x, y: slot.y, z: slot.z, r: turnMatrix(slotTurn(slot)) });
    const [w, h, d] = size;
    const pulse = 1 + Math.sin(time * 8) * 0.03;
    const t = 0.014;
    for (const [sx, sy] of [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
    ]) {
        p.add(
            shapes.sharpCube,
            chain(m, translation((sx * w) / 2, (sy * h) / 2, 0), scaling(t, t, d * pulse)),
            "#ffffff",
            false,
        );
        p.add(
            shapes.sharpCube,
            chain(m, translation((sx * w) / 2, 0, (sy * d) / 2), scaling(t, h * pulse, t)),
            "#ffffff",
            false,
        );
        p.add(
            shapes.sharpCube,
            chain(m, translation(0, (sx * h) / 2, (sy * d) / 2), scaling(w * pulse, t, t)),
            "#ffffff",
            false,
        );
    }
}

export function drawScene(renderer, shapes, view, state) {
    const { place, blocks, crew, props, time, builds, confetti, ghost } = state;
    renderer.begin(view.width, view.height, place.sky, view.matrix, LIGHT);
    drawGround(renderer, shapes, place);
    const p = new Painter(renderer, place.edge);
    for (const block of blocks) addBlock(p, shapes, block);
    for (const build of builds)
        if (build.finished && build.plan.big && !build.wrecked && build.height) addFlag(p, shapes, build, time);
    addConfetti(p, shapes, confetti);
    if (ghost) addGhost(p, shapes, ghost, BLOCKS[place.blocks].size, time);
    for (const prop of props) prop(p, shapes, time);
    for (const builder of crew) addBuilder(p, shapes, builder, time);
    p.paint(place.shadow);
}

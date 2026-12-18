import { chain, translation, scaling, rotationX, rotationY, rotationZ, IDENTITY } from "./matrix.js";
import { fillTube } from "./meshes.js";
import { ARM_POINTS, ARM_SIDES } from "./shapes.js";
import { clamp, turnBetween } from "./maths.js";

// How a builder looks: round head, hard hat, vest with a stripe, overalls, white gloves. Hat,
// vest and overalls colours are his own (crew.js). Everything is placed in his own frame (feet
// at the origin, facing +z) then turned to his yaw.

const COLOURS = {
    skin: "#f2c6a0",
    cheek: "#f59a8b",
    nose: "#eaa987",
    boot: "#6b4632",
    glove: "#fbf8f2",
    ink: "#2b2433",
    star: "#ffd166",
    steam: "#ffffff",
};

const HEAD = { y: 0.62, r: 0.145 };

// Faces for each mood: how open the eyes are, brow tilt (+ is cross), mouth width/height and
// how far it curves (+ smile).
const FACES = {
    calm: { eyes: 1, brow: 0, mouth: [0.034, 0.012], smile: 0.5 },
    busy: { eyes: 0.85, brow: 0.25, mouth: [0.026, 0.01], smile: 0 },
    happy: { eyes: 0.35, brow: -0.2, mouth: [0.045, 0.03], smile: 1, cheeks: true },
    sad: { eyes: 0.7, brow: -0.6, mouth: [0.03, 0.012], smile: -1 },
    cross: { eyes: 0.75, brow: 0.7, mouth: [0.03, 0.01], smile: -0.5 },
    watch: { eyes: 0.4, brow: 0.6, mouth: [0.024, 0.008], smile: 0 },
    shout: { eyes: 1, brow: 0.9, mouth: [0.045, 0.05], smile: 0 },
    worried: { eyes: 1.2, brow: -0.5, mouth: [0.03, 0.035], smile: -0.3 },
    dizzy: { eyes: 0.6, brow: -0.3, mouth: [0.03, 0.02], smile: -0.2 },
    strain: { eyes: 0.15, brow: 0.5, mouth: [0.045, 0.014], smile: -0.4 },
    sleep: { eyes: 0.06, brow: -0.1, mouth: [0.016, 0.016], smile: 0 },
};

export function addBuilder(p, shapes, b, time) {
    // lying down turns him about his feet: on his back, or flat on his face after a trip
    const lie = b.lie;
    const frame = chain(translation(b.x, Math.abs(lie) * 0.13, b.z), rotationY(b.yaw), rotationX((-lie * Math.PI) / 2));
    const at = (x, y, z) => chain(frame, translation(x, y, z));
    const crouch = b.crouch;
    const sit = b.sit;
    const hip = b.lift + 0.2 - crouch * 0.12 - sit * 0.15;
    const sway = b.wobble * 0.5;
    // the upper body leans with the wobble, tips forward when squatting and back when sat
    const upper = chain(at(0, hip, 0), rotationZ(sway), rotationX(crouch * 0.35 - sit * 0.2));

    // boots and legs; sitting, the legs stick out in front with the toes up
    for (const side of [-1, 1]) {
        const step = Math.sin(b.stride + (side > 0 ? 0 : Math.PI)) * b.walking;
        const kick = b.pose === "flail" ? Math.sin(time * 18 + side) * 0.05 : 0;
        const fz = step * 0.06 + kick + sit * 0.27;
        const fy = b.lift + Math.max(0, step) * 0.03 + (b.lift > 0 ? 0.02 : 0);
        p.add(
            shapes.cube,
            // sat, the boot tips up on its heel, so it rises by as much as the heel would sink
            chain(
                at(side * 0.066, fy + 0.03 + sit * 0.05, fz + 0.02),
                rotationX(-sit * 1.2),
                scaling(0.09, 0.065, 0.14),
            ),
            COLOURS.boot,
        );
        const foot = { y: fy + 0.05, z: fz * (1 - sit) * 0.6 + fz * sit + crouch * 0.04 };
        const top = { y: hip + 0.02, z: crouch * 0.05 };
        const dy = top.y - foot.y;
        const dz = top.z - foot.z;
        p.add(
            shapes.pill,
            chain(
                at(side * 0.066, foot.y, foot.z),
                rotationX(Math.atan2(dz, dy)),
                scaling(0.085, Math.max(0.04, Math.hypot(dy, dz)), 0.085),
            ),
            b.style.overalls,
        );
    }

    // body: overalls below, vest above, a bright stripe round the middle
    p.add(shapes.disc, chain(upper, translation(0, -0.03, 0), scaling(0.14, 0.11, 0.12)), b.style.overalls);
    p.add(shapes.pill, chain(upper, translation(0, -0.04, 0), scaling(0.29, 0.34, 0.25)), b.style.vest);
    p.add(shapes.disc, chain(upper, translation(0, 0.12, 0), scaling(0.147, 0.03, 0.127)), b.style.stripe, false);

    // head turns towards what he's looking at, within reason
    let turn = 0;
    let nod = 0;
    if (b.gaze) {
        const want = Math.atan2(b.gaze.x - b.x, b.gaze.z - b.z);
        turn = clamp(turnBetween(want, b.yaw), -1, 1);
        const up = (b.gaze.y ?? 0.6) - (b.lift + HEAD.y);
        nod = clamp(-Math.atan2(up, Math.hypot(b.gaze.x - b.x, b.gaze.z - b.z)) * 0.6, -0.4, 0.35);
    }
    // lying down, the hard hat would dig into the ground: chin up on his face, down on his back
    nod += Math.max(0, lie) * 0.4 - Math.max(0, -lie) * 0.7;
    const head = chain(upper, translation(0, HEAD.y - 0.2, 0), rotationY(turn), rotationX(nod), rotationZ(sway * 0.6));
    p.add(shapes.ball, chain(head, scaling(HEAD.r)), COLOURS.skin);
    for (const side of [-1, 1]) {
        p.add(shapes.ball, chain(head, translation(side * 0.14, -0.01, 0), scaling(0.03)), COLOURS.skin, false);
    }
    p.add(shapes.ball, chain(head, translation(0, -0.025, 0.145), scaling(0.028, 0.024, 0.024)), COLOURS.nose, false);
    addFace(p, shapes, head, b);

    // hard hat
    p.add(shapes.dome, chain(head, translation(0, 0.065, -0.005), scaling(0.158, 0.12, 0.158)), b.style.hat);
    p.add(shapes.disc, chain(head, translation(0, 0.06, 0.025), scaling(0.2, 0.018, 0.21)), b.style.hat);
    p.add(
        shapes.pill,
        chain(head, translation(0, 0.18, -0.1), rotationX(Math.PI / 2), scaling(0.035, 0.18, 0.03)),
        b.style.hat,
        false,
    );

    addArms(p, shapes, b, upper);
    if (b.item) addItem(p, shapes, b);

    // dizzy stars round his head, steam when he's furious
    if (b.stars > 0) {
        const centre = chain(head, translation(0, 0.2, 0));
        for (let i = 0; i < 3; i++) {
            const a = time * 5 + (i * Math.PI * 2) / 3;
            p.add(
                shapes.ball,
                chain(
                    centre,
                    translation(Math.cos(a) * 0.17, Math.sin(a * 2) * 0.02, Math.sin(a) * 0.17),
                    scaling(0.03),
                ),
                COLOURS.star,
                false,
            );
        }
    }
    if (b.steam > 0) {
        for (let i = 0; i < 4; i++) {
            const k = (time * 1.6 + i / 4) % 1;
            const side = i % 2 ? 1 : -1;
            const size = 0.03 + k * 0.05;
            p.add(
                shapes.ball,
                chain(head, translation(side * (0.1 + k * 0.08), 0.2 + k * 0.3, 0), scaling(size)),
                COLOURS.steam,
                false,
            );
        }
    }
}

function addFace(p, shapes, head, b) {
    const face = FACES[b.mood] ?? FACES.calm;
    const open = b.blink > 0 ? 0.1 : face.eyes;
    for (const side of [-1, 1]) {
        const eye = chain(head, translation(side * 0.052, 0.008, 0.135));
        p.add(shapes.ball, chain(eye, scaling(0.02, 0.028 * open + 0.003, 0.012)), COLOURS.ink, false);
        // brows tilt down in the middle when cross, up when sad
        const brow = chain(
            head,
            translation(side * 0.056, 0.047, 0.132),
            rotationZ(-side * face.brow * 0.5),
            rotationZ(Math.PI / 2),
            translation(0, -0.022, 0),
        );
        p.add(shapes.pill, chain(brow, scaling(0.014, 0.044, 0.012)), COLOURS.ink, false);
        if (face.cheeks)
            p.add(
                shapes.ball,
                chain(head, translation(side * 0.085, -0.03, 0.112), scaling(0.026, 0.016, 0.01)),
                COLOURS.cheek,
                false,
            );
    }
    const [w, h] = face.mouth;
    const mouth = chain(head, translation(0, -0.068 + face.smile * 0.004, 0.125), rotationX(-0.35));
    p.add(shapes.ball, chain(mouth, scaling(w, h, 0.012)), COLOURS.ink, false);
    if (face.smile > 0.3 && h < 0.02) {
        // corners turned up
        for (const side of [-1, 1])
            p.add(shapes.ball, chain(mouth, translation(side * w, 0.008, 0), scaling(0.01)), COLOURS.ink, false);
    }
}

// What he holds while he rests, in his right hand (a clipboard in both).
function addItem(p, shapes, b) {
    const hand = b.item === "clipboard" || b.item === "camera" ? middle(b.hands.left, b.hands.right) : b.hands.right;
    const m = chain(translation(hand.x, hand.y, hand.z), rotationY(b.yaw));
    if (b.item === "mug") {
        p.add(shapes.disc, chain(m, translation(0, -0.02, 0.035), scaling(0.04, 0.085, 0.04)), "#f4efe6");
        p.add(shapes.disc, chain(m, translation(0, 0.035, 0.035), scaling(0.041, 0.022, 0.041)), b.style.vest, false);
    } else if (b.item === "sandwich") {
        p.add(shapes.cube, chain(m, translation(0, 0.01, 0.04), rotationZ(0.3), scaling(0.11, 0.05, 0.09)), "#f1d9a6");
        p.add(
            shapes.cube,
            chain(m, translation(0, 0.01, 0.04), rotationZ(0.3), scaling(0.115, 0.018, 0.095)),
            "#7cb85f",
            false,
        );
    } else if (b.item === "clipboard") {
        const board = chain(m, translation(0, 0.04, 0.03), rotationX(-0.9));
        p.add(shapes.cube, chain(board, scaling(0.17, 0.014, 0.22)), "#a8703f");
        p.add(shapes.cube, chain(board, translation(0, 0.01, -0.01), scaling(0.14, 0.012, 0.17)), "#fbf8f2", false);
    } else if (b.item === "camera") {
        p.add(shapes.cube, chain(m, translation(0, 0.02, 0.04), scaling(0.13, 0.08, 0.06)), "#4a4157");
        p.add(
            shapes.disc,
            chain(m, translation(0, 0.02, 0.07), rotationX(Math.PI / 2), scaling(0.03, 0.03, 0.03)),
            "#2b2433",
            false,
        );
        if (b.flash > 0)
            p.add(
                shapes.ball,
                chain(m, translation(0.04, 0.08, 0.06), scaling(0.04 + b.flash * 0.5)),
                "#fffbe6",
                false,
            );
    }
}

const middle = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

// Bendy arms from the shoulders to the hands, which the builder already placed in the world.
function addArms(p, shapes, b, upper) {
    for (const [i, side] of [
        [0, -1],
        [1, 1],
    ]) {
        const hand = i === 0 ? b.hands.left : b.hands.right;
        const s = point(upper, side * 0.13, 0.2, 0);
        const points = [];
        // a soft curve that sags outwards, like a rubber hose
        const mid = {
            x: (s.x + hand.x) / 2 + (hand.x - b.x) * 0.15,
            y: Math.min(s.y, hand.y) - 0.04,
            z: (s.z + hand.z) / 2 + (hand.z - b.z) * 0.15,
        };
        for (let k = 0; k < ARM_POINTS; k++) {
            const t = k / (ARM_POINTS - 1);
            const u = 1 - t;
            points.push({
                x: u * u * s.x + 2 * u * t * mid.x + t * t * hand.x,
                y: u * u * s.y + 2 * u * t * mid.y + t * t * hand.y,
                z: u * u * s.z + 2 * u * t * mid.z + t * t * hand.z,
            });
        }
        const arm = shapes.arms(b.name)[i];
        fillTube(points, 0.034, ARM_SIDES, arm.positions, arm.normals);
        p.renderer.update(arm.shape, arm.positions, arm.normals);
        p.add(arm.shape, IDENTITY, b.style.overalls);
        p.add(shapes.ball, chain(translation(hand.x, hand.y, hand.z), scaling(0.048)), COLOURS.glove);
    }
}

// A point given in a frame's own axes, in the world.
function point(m, x, y, z) {
    return {
        x: m[0] * x + m[4] * y + m[8] * z + m[12],
        y: m[1] * x + m[5] * y + m[9] * z + m[13],
        z: m[2] * x + m[6] * y + m[10] * z + m[14],
    };
}

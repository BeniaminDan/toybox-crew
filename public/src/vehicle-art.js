import { basis, chain, translation, scaling, rotationX, rotationY, rotationZ } from "./matrix.js";

// The delivery vehicles: a lorry, a wind-up toy truck and a hot-air balloon, in flat colours.

const INK = "#2b2433";
const BOOM = "#f2c14e";

// A round rod `r` thick from `a` to `b`.
function beam(p, s, a, b, r, colour) {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    // any direction square to the rod, then the third one square to both
    const flat = Math.abs(uy) < 0.9 * Math.hypot(ux, uy, uz);
    let [rx, ry, rz] = flat ? [-uz, 0, ux] : [1, 0, 0];
    const rl = Math.hypot(rx, ry, rz) || 1;
    [rx, ry, rz] = [(rx / rl) * 2 * r, (ry / rl) * 2 * r, (rz / rl) * 2 * r];
    let [ox, oy, oz] = [ry * uz - rz * uy, rz * ux - rx * uz, rx * uy - ry * ux];
    const ol = Math.hypot(ox, oy, oz) || 1;
    [ox, oy, oz] = [(ox / ol) * 2 * r, (oy / ol) * 2 * r, (oz / ol) * 2 * r];
    const m = basis({ x: rx, y: ry, z: rz }, { x: ux, y: uy, z: uz }, { x: ox, y: oy, z: oz }, a);
    p.add(s.pill, m, colour, false);
}

// The top corners of the pack on the hook.
function corners(pack) {
    const c = Math.cos(pack.yaw);
    const n = Math.sin(pack.yaw);
    const [a, d] = pack.half;
    return [
        [-a, -d],
        [a, -d],
        [a, d],
        [-a, d],
    ].map(([x, z]) => ({ x: pack.x + x * c + z * n, y: pack.y + pack.high, z: pack.z - x * n + z * c }));
}

// The crane behind the cab: a post, a boom out to over the hook, the cable, the hook and the
// straps round the pack it's lifting. Folded over the back while driving.
function crane(p, s, yard) {
    const v = yard.delivery;
    const top = v.crane;
    const floor = v.loadAt(0).y;
    beam(p, s, { x: top.x, y: floor, z: top.z }, top, 0.05, "#5f5868");
    p.add(s.ball, chain(translation(top.x, top.y, top.z), scaling(0.08)), BOOM);
    const hook = yard.hook;
    const rest = v.craneRest;
    const tip = hook ? { x: hook.x, y: Math.max(top.y + 0.12, hook.y + 0.35), z: hook.z } : rest;
    beam(p, s, top, tip, 0.035, BOOM);
    const hangs = hook ?? { x: rest.x, y: rest.y - 0.1, z: rest.z };
    beam(p, s, hangs, tip, 0.006, INK);
    p.add(s.cube, chain(translation(hangs.x, hangs.y, hangs.z), rotationY(v.yaw), scaling(0.06, 0.05, 0.03)), INK);
    if (yard.pack && hook) for (const c of corners(yard.pack)) beam(p, s, c, hangs, 0.006, "#f78154");
}

// The balloon's net: ropes from the basket to the pack, down its sides and under it.
function net(p, s, v, pack) {
    const top = corners(pack);
    top.forEach((c, i) => {
        const x = i === 0 || i === 3 ? -0.24 : 0.24;
        const z = i < 2 ? -0.24 : 0.24;
        beam(p, s, c, { x: v.x + x, y: v.y, z: v.z + z }, 0.006, INK);
        beam(p, s, { ...c, y: pack.y }, c, 0.006, INK);
    });
    p.add(
        s.cube,
        chain(
            translation(pack.x, pack.y - 0.006, pack.z),
            rotationY(pack.yaw),
            scaling(pack.half[0] * 2, 0.012, pack.half[1] * 2),
        ),
        "#8a7f6e",
    );
}

function wheels(p, s, base, places, r) {
    for (const [x, z] of places)
        p.add(s.disc, chain(base, translation(x, r, z), rotationZ(Math.PI / 2), scaling(r, 0.1, r)), INK);
}

function lorry(p, s, v) {
    const rock = Math.sin(v.bump * 9) * v.bump * 0.03;
    // it drives along +z in its own frame, turned to face where it's going; the body rocks on
    // its springs when it stops, the wheels stay on the road
    const ground = chain(translation(v.x, 0, v.z), rotationY(v.yaw));
    const base = chain(ground, translation(0, 0.2, 0), rotationX(rock), translation(0, -0.2, 0));
    p.add(s.cube, chain(base, translation(0, 0.42, 0.95), scaling(1.05, 0.62, 0.7)), "#f78154");
    p.add(s.cube, chain(base, translation(0, 0.56, 1.31), scaling(0.86, 0.26, 0.04)), "#cfe8f3", false);
    // a long flatbed: three packs end to end
    p.add(s.cube, chain(base, translation(0, 0.27, -0.8), scaling(1.1, 0.14, 2.5)), "#5f5868");
    for (const side of [-1, 1])
        p.add(s.cube, chain(base, translation(side * 0.53, 0.42, -0.8), scaling(0.05, 0.18, 2.5)), "#f2c14e");
    p.add(s.cube, chain(base, translation(0, 0.42, -2.03), scaling(1.1, 0.18, 0.05)), "#f2c14e");
    wheels(
        p,
        s,
        ground,
        [
            [-0.55, 0.95],
            [0.55, 0.95],
            [-0.55, -1.25],
            [0.55, -1.25],
            [-0.55, -1.7],
            [0.55, -1.7],
        ],
        0.2,
    );
}

function toy(p, s, v, time) {
    const base = chain(translation(v.x, 0, v.z), rotationY(v.yaw));
    p.add(s.cube, chain(base, translation(0, 0.26, 0.42), scaling(0.62, 0.36, 0.42)), "#5d9cec");
    p.add(s.cube, chain(base, translation(0, 0.16, -0.22), scaling(0.66, 0.16, 0.86)), "#f2c14e");
    p.add(s.ball, chain(base, translation(0, 0.5, 0.42), scaling(0.09)), "#f78154");
    // the wind-up key, turning while it goes
    const turn = v.state === "away" || v.state === "stopped" ? 0 : time * 8;
    p.add(s.cube, chain(base, translation(0, 0.4, -0.6), rotationZ(turn), scaling(0.28, 0.06, 0.04)), "#b4436c");
    wheels(
        p,
        s,
        base,
        [
            [-0.34, 0.42],
            [0.34, 0.42],
            [-0.34, -0.4],
            [0.34, -0.4],
        ],
        0.12,
    );
}

function balloon(p, s, v, time) {
    const sway = Math.sin(time * 1.1) * 0.05;
    const base = chain(translation(v.x, v.y, v.z), rotationZ(sway));
    p.add(s.cube, chain(base, translation(0, 0.18, 0), scaling(0.6, 0.36, 0.6)), "#b98a58");
    for (const [x, z] of [
        [-0.25, -0.25],
        [0.25, -0.25],
        [-0.25, 0.25],
        [0.25, 0.25],
    ])
        p.add(s.pill, chain(base, translation(x, 0.36, z), scaling(0.02, 0.85, 0.02)), INK, false);
    p.add(s.ball, chain(base, translation(0, 1.9, 0), scaling(0.95, 1.05, 0.95)), "#f78154");
    for (const a of [0, 1, 2])
        p.add(
            s.ball,
            chain(base, translation(0, 1.9, 0), rotationY((a * Math.PI) / 3), scaling(0.97, 1.0, 0.25)),
            "#f2c14e",
            false,
        );
}

// The yard's delivery as a prop. Only the toy truck shows while parked.
export function vehicleDrawer(yard) {
    const v = yard.delivery;
    return (p, s, time) => {
        if (v.kind === "toy") toy(p, s, v, time);
        else if (v.busy) (v.kind === "lorry" ? lorry : balloon)(p, s, v, time);
        if (v.kind === "balloon") {
            if (v.busy && yard.pack) net(p, s, v, yard.pack);
        } else if (v.busy || v.kind === "toy") crane(p, s, yard);
    };
}

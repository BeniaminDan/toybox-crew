import { chain, translation, scaling, rotationY } from "./matrix.js";
import { solid } from "./solid.js";

// The sky island's things: a tree with a bench under it for tea, rocks, and clouds below.

export const ISLAND_PROPS = {
    tree(world) {
        const x = 3.9;
        const z = 2.6;
        solid(world, [0.16, 0.9, 0.16], x, 0.45, z);
        return (p, s) => {
            p.add(s.pill, chain(translation(x, 0, z), scaling(0.1, 0.7, 0.1)), "#8a5a3c");
            for (const [dx, dy, dz, r] of [
                [0, 0.8, 0, 0.25],
                [0.14, 0.68, 0.08, 0.17],
                [-0.13, 0.7, -0.04, 0.19],
                [0.02, 0.98, 0.04, 0.16],
            ])
                p.add(s.ball, chain(translation(x + dx, dy, z + dz), scaling(r)), "#6fae5a");
        };
    },
    bench(world) {
        const x = 3.35;
        const z = 1.65;
        const turn = 2.3;
        solid(world, [1.0, 0.2, 0.26], x, 0.1, z, turn);
        return (p, s) => {
            const base = chain(translation(x, 0, z), rotationY(turn));
            p.add(s.cube, chain(base, translation(0, 0.17, 0), scaling(1.0, 0.05, 0.24)), "#b98a58");
            for (const leg of [-0.42, 0.42])
                p.add(s.cube, chain(base, translation(leg, 0.08, 0), scaling(0.06, 0.16, 0.2)), "#8a5a3c");
        };
    },
    rocks(world) {
        const list = [
            [-4.2, -1.6, 0.32],
            [-3.8, -2.1, 0.2],
            [1.2, -4.6, 0.26],
            [4.6, 0.6, 0.22],
        ];
        for (const [x, z, r] of list) solid(world, [r * 1.6, r, r * 1.4], x, r / 2, z);
        return (p, s) => {
            for (const [x, z, r] of list)
                p.add(s.ball, chain(translation(x, r * 0.35, z), scaling(r * 0.9, r * 0.75, r * 0.8)), "#b8b2a6");
        };
    },
    clouds() {
        const puffs = [];
        for (let i = 0; i < 9; i++) {
            const a = i * 0.71 * Math.PI;
            const r = 6.4 + (i % 3) * 1.3;
            puffs.push([Math.cos(a) * r, -1.1 - (i % 4) * 0.4, Math.sin(a) * r, 0.35 + (i % 3) * 0.12]);
        }
        return (p, s, time) => {
            for (const [x, y, z, r] of puffs) {
                const drift = Math.sin(time * 0.2 + x) * 0.15;
                for (const [dx, dy, k] of [
                    [0, 0, 1],
                    [r * 0.9, -r * 0.2, 0.7],
                    [-r * 0.85, -r * 0.25, 0.65],
                ])
                    p.add(s.ball, chain(translation(x + dx + drift, y + dy, z), scaling(r * k)), "#ffffff", false);
            }
        };
    },
};

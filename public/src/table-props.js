import { chain, translation, scaling, rotationY, rotationZ } from "./matrix.js";
import { solid } from "./solid.js";

// The toy table's things: the giant's mug the crew has tea by, pencils and a rubber.

export const TABLE_PROPS = {
    mug(world) {
        const x = 3.35;
        const z = 2.75;
        solid(world, [0.5, 0.55, 0.5], x, 0.275, z);
        return (p, s) => {
            p.add(s.disc, chain(translation(x, 0, z), scaling(0.26, 0.55, 0.26)), "#f4efe6");
            p.add(s.disc, chain(translation(x, 0.5, z), scaling(0.22, 0.055, 0.22)), "#7a4a2e", false);
            p.add(
                s.disc,
                chain(translation(x + 0.27, 0.28, z), rotationZ(Math.PI / 2), scaling(0.13, 0.05, 0.13)),
                "#f4efe6",
            );
            p.add(s.disc, chain(translation(x, 0.2, z), scaling(0.262, 0.06, 0.262)), "#5d9cec", false);
        };
    },
    pencils(world) {
        const list = [
            { x: -1.3, z: -4.5, turn: 0.3, colour: "#f2c14e" },
            { x: 4.6, z: -0.4, turn: 1.4, colour: "#4d9078" },
            { x: -4.7, z: -1.9, turn: 0.9, colour: "#b4436c" },
        ];
        for (const q of list) solid(world, [1.1, 0.12, 0.12], q.x, 0.06, q.z, q.turn);
        return (p, s) => {
            for (const q of list) {
                const base = chain(translation(q.x, 0.06, q.z), rotationY(q.turn), rotationZ(Math.PI / 2));
                p.add(s.disc, chain(base, translation(0, -0.45, 0), scaling(0.06, 0.9, 0.06)), q.colour);
                p.add(s.cone, chain(base, translation(0, 0.45, 0), scaling(0.06, 0.12, 0.06)), "#f3d9b1");
                p.add(s.disc, chain(base, translation(0, -0.55, 0), scaling(0.062, 0.1, 0.062)), "#f59a8b");
            }
        };
    },
    // A rubber, big as a shed to them.
    rubber(world) {
        const x = -0.4;
        const z = 4.6;
        const turn = 0.4;
        solid(world, [0.75, 0.24, 0.42], x, 0.12, z, turn);
        return (p, s) => {
            const base = chain(translation(x, 0, z), rotationY(turn));
            p.add(s.cube, chain(base, translation(-0.12, 0.12, 0), scaling(0.5, 0.24, 0.42)), "#f59a8b");
            p.add(s.cube, chain(base, translation(0.25, 0.12, 0), scaling(0.25, 0.24, 0.42)), "#5d9cec");
        };
    },
};

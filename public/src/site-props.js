import { chain, translation, scaling, rotationY } from "./matrix.js";
import { solid } from "./solid.js";

// The building site's things: the site hut the crew has tea at, the road deliveries come
// along, and cones.

const ROAD_WIDTH = 1.5; // metres
const ROAD_LONG = 60;

export const SITE_PROPS = {
    // A portable cabin with a door, windows and a bench out front, facing the middle.
    hut(world) {
        const x = -5.35;
        const z = 2.55;
        const turn = 2.02; // its front looks towards the middle
        const c = Math.cos(turn);
        const sn = Math.sin(turn);
        solid(world, [1.7, 1.05, 0.95], x, 0.525, z, turn);
        solid(world, [1.0, 0.2, 0.26], x + 0.3 * c + 0.73 * sn, 0.1, z - 0.3 * sn + 0.73 * c, turn);
        return (p, s) => {
            const base = chain(translation(x, 0, z), rotationY(turn));
            p.add(s.cube, chain(base, translation(0, 0.53, 0), scaling(1.7, 0.95, 0.95)), "#5d9cec");
            p.add(s.cube, chain(base, translation(0, 1.04, 0), scaling(1.8, 0.08, 1.05)), "#3d6fb0");
            p.add(s.cube, chain(base, translation(-0.5, 0.46, 0.47), scaling(0.34, 0.68, 0.04)), "#f2c14e", false);
            for (const wx of [0.12, 0.55])
                p.add(s.cube, chain(base, translation(wx, 0.62, 0.47), scaling(0.3, 0.24, 0.04)), "#fff7ea", false);
            p.add(s.cube, chain(base, translation(0.2, 0.92, 0.48), scaling(0.6, 0.1, 0.03)), "#fff7ea", false);
            for (const leg of [-0.7, 0.7])
                p.add(s.cube, chain(base, translation(leg, 0.03, 0), scaling(0.12, 0.06, 0.9)), "#2b2433");
            // the bench
            const bench = chain(base, translation(0.3, 0, 0.73));
            p.add(s.cube, chain(bench, translation(0, 0.17, 0), scaling(1.0, 0.05, 0.24)), "#b98a58");
            for (const leg of [-0.42, 0.42])
                p.add(s.cube, chain(bench, translation(leg, 0.08, 0), scaling(0.06, 0.16, 0.2)), "#8a5a3c");
        };
    },
    // The road past the site, where the lorry comes. It's flat: nothing stands on it.
    road() {
        const z = 7.7;
        return (p, s) => {
            p.add(s.cube, chain(translation(0, -0.03, z), scaling(ROAD_LONG, 0.04, ROAD_WIDTH)), "#a39d91", false);
            for (let x = -ROAD_LONG / 2; x < ROAD_LONG / 2; x += 1.2)
                p.add(s.cube, chain(translation(x, -0.005, z), scaling(0.6, 0.01, 0.08)), "#fff7ea", false);
            p.add(s.cube, chain(translation(0.4, -0.02, 6.95), scaling(2.6, 0.03, 0.5)), "#d6c29a", false);
        };
    },
    cones(world) {
        const spots = [
            [5.9, 1.9],
            [-2.3, -5.9],
            [4.1, 4.8],
            [-6.1, -0.9],
            [2.4, -6.0],
        ];
        for (const [x, z] of spots) solid(world, [0.2, 0.34, 0.2], x, 0.17, z);
        return (p, s) => {
            for (const [x, z] of spots) {
                p.add(s.cube, chain(translation(x, 0.012, z), scaling(0.26, 0.025, 0.26)), "#e2683c");
                p.add(s.cone, chain(translation(x, 0.02, z), scaling(0.12, 0.34, 0.12)), "#f78154");
                p.add(s.disc, chain(translation(x, 0.15, z), scaling(0.088, 0.06, 0.088)), "#fff7ea", false);
            }
        };
    },
};

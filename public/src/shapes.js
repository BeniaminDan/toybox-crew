import { lathe, sphere, capsule, puck, roundedBox, tubeSize } from "./meshes.js";

export const ARM_POINTS = 14; // points along each arm tube
export const ARM_SIDES = 8;

// Every shape, sent to the graphics card once. Sized shapes are made on demand and kept.
export function makeShapes(renderer) {
    const make = (geometry) => renderer.shape(geometry);
    const cache = new Map();
    const sized = (key, build) => {
        if (!cache.has(key)) cache.set(key, make(build()));
        return cache.get(key);
    };
    const tube = () => {
        const size = tubeSize(ARM_POINTS, ARM_SIDES);
        const positions = new Float32Array(size.corners * 3);
        const normals = new Float32Array(size.corners * 3);
        return { shape: renderer.shape({ positions, normals, indices: size.indices }, true), positions, normals };
    };
    // a dome of radius 1 sitting on y = 0, for the hard hat
    const dome = [];
    for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * (Math.PI / 2);
        dome.push([Math.cos(a), Math.sin(a)]);
    }
    dome.unshift([0.0, 0], [1, 0]);
    const cone = [
        [0, 0],
        [1, 0],
        [1, 0],
        [0.32, 1],
        [0.32, 1],
        [0, 1],
    ];
    return {
        ball: make(sphere()),
        cube: make(roundedBox(1, 1, 1, 0.1, 2)),
        sharpCube: make(roundedBox(1, 1, 1, 0.02, 1)),
        pill: make(capsule(0.5)),
        disc: make(puck(1, 1, 0.02, 48)),
        dome: make(lathe(dome, 28)),
        cone: make(lathe(cone, 20)),
        // two bendy arm tubes for each builder, reshaped every frame
        arms: (who) => {
            if (!cache.has(who)) cache.set(who, [tube(), tube()]);
            return cache.get(who);
        },
        // a block of a given size, its edges rounded a little
        block: (w, h, d) => sized(`block ${w} ${h} ${d}`, () => roundedBox(w, h, d, 0.022, 2)),
        // a round slab: a plot of ground, a tabletop, an island
        slab: (radius, height, round) =>
            sized(`slab ${radius} ${height} ${round}`, () => puck(radius, height, round, 72)),
        // a rock under a floating island: wide at the top, narrowing to a point
        rock: (radius, depth) =>
            sized(`rock ${radius} ${depth}`, () =>
                lathe(
                    [
                        [0, -depth],
                        [radius * 0.25, -depth * 0.8],
                        [radius * 0.65, -depth * 0.45],
                        [radius * 0.92, -depth * 0.15],
                        [radius, 0],
                        [0, 0],
                    ],
                    24,
                ),
            ),
    };
}

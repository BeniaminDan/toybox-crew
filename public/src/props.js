import { solid } from "./solid.js";
import { chain, translation, scaling, rotationY } from "./matrix.js";
import { SITE_PROPS } from "./site-props.js";
import { TABLE_PROPS } from "./table-props.js";
import { ISLAND_PROPS } from "./island-props.js";

// The things standing round each place. Each prop is drawn from simple shapes and, if blocks
// can reach it, stands in the physics as a box they bump into.

export const PALLET = { width: 0.82, height: 0.09, depth: 0.68 }; // metres

const MAKERS = { ...SITE_PROPS, ...TABLE_PROPS, ...ISLAND_PROPS };

// A pallet: slats on runners, solid so blocks rest on it.
function pallet(world, [x, z, turn]) {
    solid(world, [PALLET.width, PALLET.height, PALLET.depth], x, PALLET.height / 2, z, turn);
    return (p, s) => {
        const base = chain(translation(x, 0, z), rotationY(turn));
        for (const k of [-1, 0, 1]) {
            p.add(
                s.cube,
                chain(base, translation(0, PALLET.height - 0.02, k * 0.28), scaling(PALLET.width, 0.04, 0.1)),
                "#cf9f69",
            );
            p.add(s.cube, chain(base, translation(k * 0.33, 0.035, 0), scaling(0.13, 0.07, PALLET.depth)), "#b98a58");
        }
    };
}

// Where the blocks on each of `pallets` sit: two layers of two by three, as [x, y, z, turn].
export function palletSpots(pallets, size) {
    const [w, h, d] = size;
    const spots = [];
    for (const [x, z, turn] of pallets) {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        for (let layer = 0; layer < 2; layer++)
            for (const across of [-1, 1])
                for (const deep of [-1, 0, 1]) {
                    const lx = across * (w / 2 + 0.012);
                    const lz = deep * (d + 0.02);
                    spots.push([
                        x + lx * c + lz * s,
                        PALLET.height + h / 2 + layer * h + 0.002,
                        z - lx * s + lz * c,
                        turn,
                    ]);
                }
    }
    return spots;
}

// Makes a place's props and pallets: adds their solid boxes to the world and returns a list of
// drawers.
export function makeProps(place, world) {
    return [...place.pallets.map((spot) => pallet(world, spot)), ...place.props.map((name) => MAKERS[name](world))];
}

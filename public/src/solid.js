import { Body } from "./body.js";

// A prop's solid box in the physics: blocks bump into it and rest on it.
export const solid = (world, size, x, y, z, turn = 0) =>
    world.add(new Body({ size, mass: 0, kind: "prop", x, y, z, turn }));

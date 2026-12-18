import { test } from "node:test";
import assert from "node:assert/strict";
import { World } from "../public/src/world.js";
import { Body } from "../public/src/body.js";

const SIZE = [0.36, 0.18, 0.2];
const run = (world, seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) world.advance(1 / 60);
};

test("a dropped block lands on the ground and goes to sleep", () => {
    const world = new World();
    const block = world.add(new Body({ size: SIZE, y: 1 }));
    run(world, 3);
    assert.ok(Math.abs(block.y - 0.09) < 0.01, `rests at ${block.y.toFixed(3)}`);
    assert.ok(block.asleep);
    assert.ok(world.calm);
});

test("a stack of seven stands still and sleeps", () => {
    const world = new World();
    const stack = Array.from({ length: 7 }, (_, i) =>
        world.add(new Body({ size: SIZE, y: 0.09 + i * 0.18 + 0.001, turn: i * 0.01 })),
    );
    run(world, 6);
    const top = stack.at(-1);
    assert.ok(Math.hypot(top.x, top.z) < 0.01, "the top didn't wander");
    assert.ok(Math.abs(top.y - (0.09 + 6 * 0.18)) < 0.02, "the stack didn't sag");
    assert.ok(stack.every((b) => b.asleep));
});

test("a poke at the top of a tall stack knocks it over", () => {
    const world = new World();
    const stack = Array.from({ length: 7 }, (_, i) => world.add(new Body({ size: SIZE, y: 0.09 + i * 0.18 + 0.001 })));
    run(world, 2);
    const top = stack.at(-1);
    world.poke(top, top.x, top.y, top.z, 0, 0, 3);
    run(world, 4);
    assert.ok(top.y < 0.6, `the top block is down at ${top.y.toFixed(2)}`);
});

test("a ray finds the nearest block it passes through", () => {
    const world = new World();
    const near = world.add(new Body({ size: SIZE, y: 0.09, z: 1 }));
    world.add(new Body({ size: SIZE, y: 0.09, z: 2 }));
    const hit = world.cast({ x: 0, y: 0.09, z: 0 }, { x: 0, y: 0, z: 1 });
    assert.equal(hit.body, near);
    assert.ok(Math.abs(hit.z - 0.9) < 1e-6);
    assert.equal(world.cast({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: 1 }), null);
});

test("blocks pushed off the table's edge fall to the floor", () => {
    const world = new World();
    world.edge = 1;
    const block = world.add(new Body({ size: SIZE, x: 1.2, y: 0.09 }));
    run(world, 1);
    assert.ok(block.y < -1);
});

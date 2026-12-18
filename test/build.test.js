import { test } from "node:test";
import assert from "node:assert/strict";
import { Build } from "../public/src/build.js";

const SIZE = [0.36, 0.18, 0.2];
const body = (x, y, z) => ({ x, y, z, hy: SIZE[1] / 2 });

// Lays every block of `build` where the plan says.
function finish(build) {
    for (let slot = build.next(SIZE); slot; slot = build.next(SIZE))
        build.add(body(slot.x, slot.y, slot.z), slot.index);
}

test("a finished build has nothing left to lay", () => {
    const build = new Build("chimney");
    finish(build);
    assert.ok(build.done);
    assert.equal(build.next(SIZE), null);
});

test("a block knocked out from under others leaves a gap the crew doesn't wait on", () => {
    const build = new Build("chimney");
    finish(build);
    build.placed.delete(2); // low down, with blocks still on top of it
    assert.ok(build.done);
    assert.equal(build.next(SIZE), null);
});

test("a block knocked off the top is laid again", () => {
    const build = new Build("chimney");
    finish(build);
    const top = build.plan.blocks.length - 1;
    build.placed.delete(top);
    assert.ok(!build.done);
    assert.equal(build.next(SIZE).index, top);
});

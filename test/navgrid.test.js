import { test } from "node:test";
import assert from "node:assert/strict";
import { NavGrid } from "../public/src/navgrid.js";

const RULES = { body: 0.15 };

// A wall of boxes across the way from (-1, 0) to (1, 0), with a gap at one end.
function walled() {
    const grid = new NavGrid(2, 2);
    for (let z = -1.2; z <= 0.6; z += 0.2) grid.box(0, z, 0.1, 0.1, 1, 0, 0.18);
    return grid;
}

test("a walk goes round a wall, never through it", () => {
    const grid = walled();
    const found = grid.search({ x: -1, z: 0 }, [{ x: 1, z: 0 }], RULES);
    assert.ok(found, "found a way");
    let at = { x: -1, z: 0 };
    for (const p of found.path) {
        assert.ok(grid.clearLine(at, p, RULES), `blocked from ${at.x},${at.z} to ${p.x},${p.z}`);
        at = p;
    }
    assert.ok(
        found.path.some((p) => p.z > 0.6),
        "it went round the end",
    );
});

test("there's no walk to a spot shut in on every side", () => {
    const grid = new NavGrid(2, 2);
    for (let a = 0; a < Math.PI * 2; a += 0.1) grid.box(Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0.1, 0.1, 1, 0, 0.18);
    assert.equal(grid.search({ x: -1.5, z: 0 }, [{ x: 0, z: 0 }], RULES), null);
});

test("the nearest of several goals wins", () => {
    const grid = new NavGrid(2, 2);
    const found = grid.search(
        { x: 0, z: 0 },
        [
            { x: 1.5, z: 0 },
            { x: -0.5, z: 0 },
        ],
        RULES,
    );
    assert.deepEqual(found.goal, { x: -0.5, z: 0 });
});

test("a goal's extra cost counts against it", () => {
    const grid = new NavGrid(2, 2);
    const goals = [
        { x: 1, z: 0, extra: 0 },
        { x: -0.5, z: 0, extra: 2 },
    ];
    assert.equal(grid.search({ x: 0, z: 0 }, goals, RULES).goal.x, 1);
});

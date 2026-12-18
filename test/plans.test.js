import { test } from "node:test";
import assert from "node:assert/strict";
import { PLANS, supportsOf, planRadius } from "../public/src/plans.js";

test("every block above the ground rests on a block one layer down", () => {
    for (const [name, plan] of Object.entries(PLANS)) {
        const supports = supportsOf(plan);
        plan.blocks.forEach((b, i) => {
            if (b.layer > 0) assert.ok(supports[i].length > 0, `${name} block ${i} floats`);
        });
    }
});

test("blocks go on layer by layer, so supports always come first", () => {
    for (const [name, plan] of Object.entries(PLANS)) {
        const supports = supportsOf(plan);
        supports.forEach((under, i) => {
            for (const k of under) assert.ok(k < i, `${name} block ${i} comes before ${k}, which holds it up`);
        });
    }
});

test("no two blocks of a layer stand in the same spot", () => {
    for (const [name, plan] of Object.entries(PLANS)) {
        const seen = new Set();
        for (const b of plan.blocks) {
            const key = `${b.layer} ${b.x.toFixed(2)} ${b.z.toFixed(2)}`;
            assert.ok(!seen.has(key), `${name} has two blocks at ${key}`);
            seen.add(key);
        }
    }
});

test("the huge plans are huge, and every plan fits its own radius", () => {
    for (const [name, plan] of Object.entries(PLANS)) {
        if (plan.huge) assert.ok(plan.blocks.length > 100, name);
        const r = planRadius(plan);
        for (const b of plan.blocks) assert.ok(Math.hypot(b.x, b.z) < r, name);
    }
});

test("dominoes are spaced so each one can reach the next as it falls", () => {
    const run = [...PLANS.dominoes.blocks].sort((a, b) => a.run - b.run);
    assert.ok(run.length >= 20);
    for (let i = 1; i < run.length; i++) {
        const gap = Math.hypot(run[i].x - run[i - 1].x, run[i].z - run[i - 1].z);
        assert.ok(gap > 0.2 && gap < 0.36, `gap ${gap.toFixed(2)} after domino ${i - 1}`);
    }
});

test("every block of every plan can be laid from the ladder, and some only from the ladder", async () => {
    const { climbFor, ladderOnly } = await import("../public/src/builder-ladder.js");
    const { ARMS_UP, REACH } = await import("../public/src/builder.js");
    const high = 0.18; // a block's height
    let onlyLadder = 0;
    for (const [name, plan] of Object.entries(PLANS)) {
        for (const b of plan.blocks) {
            const slot = { y: (b.layer + 0.5) * high };
            if (slot.y <= REACH) continue;
            assert.ok(climbFor(slot) + ARMS_UP >= slot.y + 0.04 - 1e-9, `${name} layer ${b.layer} out of reach`);
            if (ladderOnly(slot)) onlyLadder++;
        }
    }
    assert.ok(onlyLadder > 0);
});

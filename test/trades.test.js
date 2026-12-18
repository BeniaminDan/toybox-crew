import { test } from "node:test";
import assert from "node:assert/strict";
import { pace, layTime, learnt, misfit, jobCost } from "../public/src/trades.js";
import { chooseDoing, lengthOf, DOINGS } from "../public/src/life.js";
import { seeded } from "../public/src/random.js";

const strong = { speed: 3, strength: 5, trade: "labourer" };
const weak = { speed: 3, strength: 1, trade: "bricklayer" };

test("a load slows a weak builder more than a strong one, and stone more than wood", () => {
    assert.ok(pace(weak, 1) < pace(strong, 1));
    assert.ok(pace(weak, 1, true) < pace(weak, 1));
    assert.ok(pace(strong, 2) < pace(strong, 0));
    assert.equal(pace(strong, 0), pace(weak, 0));
});

test("skill makes laying quicker, and an apprentice learns up to a point", () => {
    assert.ok(layTime(5) < layTime(1));
    assert.ok(learnt(1, 10) > 1);
    assert.equal(learnt(1, 1000), learnt(1, 2000));
});

test("the barrow goes to a labourer and leg-ups to the strong", () => {
    assert.ok(misfit(strong, "barrow") < misfit(weak, "barrow"));
    assert.ok(misfit(strong, "boost") < misfit(weak, "boost"));
});

test("bricklayers are keener on the building than the foreman", () => {
    assert.ok(jobCost({ trade: "bricklayer" }, 3, false) < jobCost({ trade: "foreman" }, 3, false));
    assert.ok(jobCost({ trade: "apprentice" }, 1, true) > jobCost({ trade: "bricklayer" }, 5, true));
});

test("a cross crew stands guard, and nobody naps the moment work runs out", () => {
    const random = seeded(6);
    assert.equal(chooseDoing({ cross: 3, idle: 0 }, random), "guard");
    for (let i = 0; i < 200; i++) {
        const kind = chooseDoing({ likes: { nap: 50 }, idle: 5, cross: 0, built: true, happy: false }, random);
        assert.notEqual(kind, "nap");
        assert.ok(DOINGS[kind], kind);
    }
});

test("each doing lasts as long as it says", () => {
    const random = seeded(2);
    for (const [kind, { last }] of Object.entries(DOINGS)) {
        const seconds = lengthOf(kind, random);
        assert.ok(seconds >= last[0] && seconds <= last[1], kind);
    }
});

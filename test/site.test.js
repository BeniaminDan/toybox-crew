import { test } from "node:test";
import assert from "node:assert/strict";
import { Site } from "../public/src/site.js";
import { Build, slotTurn } from "../public/src/build.js";
import { PLACES } from "../public/src/places.js";
import { seeded } from "../public/src/random.js";

// The site picks with Math.random, so each run here is made the same every time.
function withSeed(seed, run) {
    const random = Math.random;
    Math.random = seeded(seed);
    try {
        return run();
    } finally {
        Math.random = random;
    }
}

const play = (site, seconds) => {
    for (let t = 0; t < seconds; t += 1 / 60) site.update(1 / 60);
};

for (const place of Object.keys(PLACES)) {
    test(`a crew of five gets building at the ${PLACES[place].name.toLowerCase()}`, () => {
        withSeed(7, () => {
            const site = new Site(place, 5);
            play(site, 90);
            const laid = site.crew.reduce((n, b) => n + b.laid, 0);
            assert.ok(laid >= 15, `only ${laid} blocks laid`);
            assert.ok(site.builds.length >= 2, "more than the first build got started");
            // nobody walked off the ground, and no block went missing
            for (const b of site.crew) assert.ok(Math.hypot(b.x, b.z) <= site.reach + 0.05, b.name);
            for (const b of site.blocks) assert.ok(Number.isFinite(b.x + b.y + b.z));
        });
    });
}

test("two builders never fetch for the same slot", () => {
    withSeed(3, () => {
        const site = new Site("site", 8);
        for (let t = 0; t < 60; t += 1 / 60) {
            site.update(1 / 60);
            const jobs = site.crew
                .filter((b) => b.job?.build)
                .map((b) => `${site.builds.indexOf(b.job.build)}:${b.job.index}`);
            assert.equal(new Set(jobs).size, jobs.length, `at ${site.time.toFixed(1)} s: ${jobs.join(" ")}`);
        }
    });
});

test("a finished domino run is counted down, pushed and goes over end to end", () => {
    withSeed(5, () => {
        const site = new Site("site", 4, { x: 3, y: 2, z: 3 });
        play(site, 2);
        const build = new Build("dominoes", 2.5, 2.5);
        site.builds.push(build);
        // set out by hand, the way the crew would
        for (let i = 0; i < build.plan.blocks.length; i++) {
            const slot = build.next(site.size);
            const block = site.addBlock(slot.x, slot.y + 0.002, slot.z, 0);
            const q = slotTurn(slot);
            block.setTurn(q.qw, q.qx, q.qy, q.qz);
            site.world.setDown(block);
            build.add(block, slot.index);
            site.placed(build, null);
        }
        const dominoes = build.order;
        for (let t = 0; t < 40 && !site.wrecks.toppling; t += 1 / 60) site.update(1 / 60);
        assert.ok(site.wrecks.toppling, "nobody pushed it");
        for (let t = 0; t < 30 && site.wrecks.toppling; t += 1 / 60) site.update(1 / 60);
        // each lies on the next one, or on the ground: well past its balance
        const down = dominoes.filter((b) => Math.acos(Math.min(1, Math.abs(b.r[3]))) > 0.6).length;
        assert.equal(down, dominoes.length, `${dominoes.length - down} still standing`);
        assert.ok(!site.builds.includes(build), "the run is gone once it's down");
    });
});

test("more crew joins and leaves without losing anyone's blocks", () => {
    withSeed(9, () => {
        const site = new Site("table", 2);
        play(site, 10);
        const { joined } = site.setCrew(12);
        assert.equal(joined.length, 10);
        assert.equal(new Set(site.crew.map((b) => b.name)).size, 12);
        play(site, 20);
        const blocks = site.blocks.length;
        const { left } = site.setCrew(1);
        assert.equal(left.length, 11);
        play(site, 5);
        assert.equal(site.blocks.length, blocks);
        for (const b of left) assert.ok(!b.carrying && !b.spare && !b.holding, `${b.name} left holding a block`);
    });
});

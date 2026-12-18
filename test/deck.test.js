import { test } from "node:test";
import assert from "node:assert/strict";
import { Deck } from "../public/src/deck.js";
import { PLANS } from "../public/src/plans.js";
import { seeded } from "../public/src/random.js";

test("every plan comes round before any comes round twice", () => {
    const deck = new Deck(seeded(3));
    const dealt = [];
    while (dealt.length < Object.keys(PLANS).length) {
        const [name] = deck.choices({ crew: 6 });
        deck.take(name);
        dealt.push(name);
    }
    assert.deepEqual([...dealt].sort(), Object.keys(PLANS).sort());
});

test("only one big and one huge project at a time", () => {
    const deck = new Deck(seeded(5));
    for (const name of deck.choices({ crew: 6, bigOk: false, hugeOk: false })) assert.ok(!PLANS[name].big, name);
    for (const name of deck.choices({ crew: 6, bigOk: true, hugeOk: false })) assert.ok(!PLANS[name].huge, name);
});

test("a builder on his own is never given something too tall for one", () => {
    const deck = new Deck(seeded(8));
    for (let i = 0; i < 40; i++) {
        const [name] = deck.choices({ crew: 1 });
        assert.ok(!["tall", "chimney", "skyscraper", "twisty", "twinTowers"].includes(name), name);
        deck.take(name);
    }
});

test("a plan skipped for lack of room is tried again later", () => {
    const deck = new Deck(seeded(2));
    const [first] = deck.choices();
    deck.skip(first);
    const again = deck.choices();
    assert.equal(again.at(-1), first);
});

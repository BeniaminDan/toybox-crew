import { test } from "node:test";
import assert from "node:assert/strict";
import { Delivery } from "../public/src/delivery.js";
import { PLACES } from "../public/src/places.js";

// Runs a delivery until `event` happens, or gives up after a minute.
function until(delivery, event) {
    for (let t = 0; t < 60; t += 1 / 60) if (delivery.update(1 / 60) === event) return true;
    return false;
}

for (const [name, place] of Object.entries(PLACES)) {
    test(`the ${place.delivery.kind} comes to the ${place.name.toLowerCase()}, stops, and goes`, () => {
        const delivery = new Delivery(place);
        const [x, z] = place.pallets[0];
        assert.equal(delivery.busy, false);
        assert.ok(delivery.order({ x, z }));
        assert.equal(delivery.order({ x, z }), false, "one at a time");
        assert.ok(until(delivery, "stopped"), `${name}: never stopped`);
        const stop = delivery.stopFor({ x, z });
        assert.ok(Math.hypot(delivery.x - stop.x, delivery.z - stop.z) < 0.05);
        delivery.depart();
        assert.ok(until(delivery, "gone"), `${name}: never left`);
        assert.equal(delivery.busy, false);
    });
}

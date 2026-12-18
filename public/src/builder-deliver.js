import { needBoost } from "./builder-boost.js";
import { toBarrow } from "./builder-barrow.js";
import { SPARE_TURNS, dropSpare, groundSpot, setDown } from "./builder-carry.js";
import { poseOf } from "./builder-hands.js";
import { POLL, calmMood } from "./builder-jobs.js";
import { go, stepOut } from "./builder-walk.js";
import { REACH } from "./builder.js";
import { turnBetween } from "./maths.js";
import { care as careOf } from "./trades.js";
import { besides, ring } from "./walkways.js";

// Taking a block where it goes: where to stand by its slot, waiting his turn (or for rubble
// to be cleared), and putting it back on a pallet when he's tidying or gives up.

const STAND_OFF = 0.56; // metres from a slot's middle he stands to put a block on it
const FURTHER = [0, 0.16, 0.34, 0.55]; // metres further out he may stand when it's crowded
const FAR_OFF = STAND_OFF + 0.67; // metres from a slot: further than this and the slot has moved
const SIDE_ON = 0.35; // metres of walking he'd add to stand beside a build instead of in front
export const MOST_WAIT = 8; // seconds he'll wait for a slot or a mate before giving up
const MOST_CARRY = 40; // seconds he'll hang on to a block, walking and waiting, before giving up
const SWEEP_AFTER = 3; // seconds he waits for rubble in his slot to be tidied before shoving it

// Spots to put a block on `slot` from: at arm's length, as near to him as possible, and
// beside the build as you see it rather than in front of it (hiding it) or behind it
// (hidden).
function standGoals(builder, slot) {
    const v = builder.site.viewer;
    const vl = Math.hypot(v.x - slot.x, v.z - slot.z) || 1;
    const side = (x, z) =>
        SIDE_ON * Math.abs(((x - slot.x) * (v.x - slot.x) + (z - slot.z) * (v.z - slot.z)) / (STAND_OFF * vl));
    // further out costs more: he can reach over, but he'd rather not
    return FURTHER.flatMap((more, i) => ring(slot, STAND_OFF + more, slot, 20, (x, z) => side(x, z) + i * 0.4));
}

export function arrive(builder, seconds) {
    const face = builder.arrival.face;
    const want = Math.atan2(face.x - builder.x, face.z - builder.z);
    builder.turnTo(want, seconds);
    if (Math.abs(turnBetween(want, builder.yaw)) > 0.08) return;
    builder.stateTime = 0;
    const then = builder.arrival.then;
    if (builder.spare && (then === "place" || then === "store")) {
        builder.downAt = groundSpot(builder, builder.spare, SPARE_TURNS);
        if (builder.downAt) {
            builder.state = "unstack";
            return;
        }
        dropSpare(builder); // no room beside him: it slides off
    }
    if (then === "store") return startStore(builder);
    if (then !== "place") {
        builder.state = then;
        if (then === "brace" && Math.random() < 0.5) builder.say(builder.ladder ? "ladderUp" : "boosting");
        if (then === "chat") builder.say("checkIn", builder.visiting);
        return;
    }
    const slot = slotNow(builder);
    if (!slot?.ready || clearing(builder, slot)) {
        builder.state = "wait";
        return;
    }
    // the slot moved (a build was knocked or moved): walk to the new one
    if (Math.hypot(slot.x - builder.x, slot.z - builder.z) > FAR_OFF && builder.retries++ < 3) {
        takeTo(builder);
        return;
    }
    builder.retries = 0;
    builder.slot = slot;
    if (slot.y > REACH) return needBoost(builder);
    jiggle(builder, slot);
    builder.from = poseOf(builder.carrying);
    builder.state = "place";
}

// Blocks lying where `slot` goes: he waits for a mate to tidy them away, and after a while
// shoves them aside himself.
function clearing(builder, slot) {
    if (!builder.site.ground.inTheWay(slot)) return false;
    if (builder.state === "wait" && builder.stateTime > SWEEP_AFTER) {
        builder.site.ground.sweep(slot, builder.job.build);
        builder.nudge(2);
        builder.stateTime = 0;
        if (!builder.swept++) builder.say("sweep");
    }
    return true;
}

// Hand-built, so a little crooked, but more careful the higher it gets.
export function jiggle(builder, slot) {
    const care = (slot.upright ? 0.3 : careOf(builder.skill)) / (1 + slot.y * 1.5);
    slot.turn += (Math.random() - 0.5) * 0.08 * care;
    slot.x += (Math.random() - 0.5) * 0.012 * care;
    slot.z += (Math.random() - 0.5) * 0.012 * care;
}

// The slot to fill now: his job's, if its build still wants one, or any other going.
export function slotNow(builder) {
    const site = builder.site;
    const build = builder.job?.build;
    const slot =
        build && site.builds.includes(build) ? build.next(site.size, site.takenFor(build, builder), true) : null;
    if (slot) {
        builder.job.index = slot.index;
        return slot;
    }
    const job = site.findJob(builder);
    builder.job = job ? { build: job.build, index: job.slot.index } : null;
    return job?.slot ?? null;
}

// With a block in his hands: off to where it goes, or back to a pallet if he's tidying.
export function takeTo(builder) {
    if (builder.toBarrow && toBarrow(builder)) return;
    if (builder.job?.tidy) return takeBack(builder);
    const slot = slotNow(builder);
    const near = slot && { x: slot.x, z: slot.z, r: STAND_OFF + 0.3 };
    if (slot && go(builder, standGoals(builder, slot), "place", { face: slot, near })) return;
    if (builder.state !== "wait") {
        builder.state = "wait";
        builder.stateTime = 0;
    }
}

// Tidying: to the nearest free space on a pallet. The nearest few are tried in turn, since
// a mate may be standing at one.
function takeBack(builder) {
    for (const space of builder.site.tidy.spaces(builder).slice(0, 3)) {
        const near = { x: space.x, z: space.z, r: 0.7 };
        const [w, , d] = builder.site.size;
        if (!go(builder, besides(space, w / 2, d / 2), "store", { near })) continue;
        builder.store = space;
        return;
    }
    // nowhere to put it: it goes on whatever wants a block, or down where he is
    builder.job = null;
    if (builder.site.findJob(builder)) return takeTo(builder);
    setDown(builder);
    builder.state = "think";
}

// At the pallet: puts the block in its space, the same way as on a build.
function startStore(builder) {
    const space = builder.store;
    if (!space || !builder.site.tidy.free(space, builder)) {
        builder.store = null;
        builder.state = "think";
        return;
    }
    builder.slot = space;
    builder.from = poseOf(builder.carrying);
    builder.state = "place";
    builder.stateTime = 0;
}

// Holding a block with nowhere to put it yet (the slot under it isn't done).
export function wait(builder, seconds) {
    builder.mood = calmMood(builder);
    builder.poll -= seconds;
    if (builder.job?.build) builder.gaze = builder.job.build.top();
    if (builder.poll > 0) return;
    builder.poll = POLL;
    if (stepOut(builder, "wait")) return;
    // he waits on as long as a mate is bringing the block his slot sits on
    const build = builder.job?.build;
    const coming = !!build && builder.site.crew.some((m) => m !== builder && m.carrying && m.job?.build === build);
    const waited = (builder.stateTime > MOST_WAIT && !coming) || builder.site.time - builder.pickedAt > MOST_CARRY;
    if (waited && builder.job?.tidy) {
        // nowhere on the pallets either: down it goes, here
        setDown(builder);
        builder.state = "think";
        return;
    }
    if (waited) {
        // he takes it back to a pallet instead
        builder.say("giveUp");
        builder.job = { tidy: true };
        builder.pickedAt = builder.site.time;
        takeTo(builder);
        return;
    }
    const slot = slotNow(builder);
    if (!slot) return;
    // his turn, or he's not where builder slot wants him yet
    const near = Math.hypot(slot.x - builder.x, slot.z - builder.z) < FAR_OFF;
    if ((slot.ready && !clearing(builder, slot)) || !near) takeTo(builder);
}

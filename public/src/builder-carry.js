import { slotTurn } from "./build.js";
import { arrive } from "./builder-deliver.js";
import { blend, carryPose, forward, placePose, poseOf, turnOf } from "./builder-hands.js";
import { ARMS_UP } from "./builder.js";
import { EASE, clamp } from "./maths.js";
import { CARRY_TWO, layTime, learnt } from "./trades.js";

// Blocks in his hands: picking one up (two, for a strong one), carrying it, laying it in its
// slot, and setting it down or dropping it.

const PICK_TIME = 0.7; // seconds to crouch, grab and stand up
const PLACE_TIME = 0.95; // seconds to lay a block, from lifting it to letting go and stepping back
const RAISE_TIME = 0.55; // seconds a block takes from his hands to its slot
const TURNS = [0, 0.8, -0.8, 1.6, -1.6, Math.PI]; // ways he tries setting a block down, off his front
export const SPARE_TURNS = [1.6, -1.6, 2.4, -2.4, Math.PI]; // and the second one: to the side, out of his way
const UNSTACK_TIME = 0.6; // seconds to set the second block down before laying the first

export function pick(builder) {
    const block = builder.fetching;
    const t = builder.stateTime;
    if (!builder.carrying) {
        if (!block || !builder.site.isLoose(block, builder, true)) {
            builder.state = "think";
            return;
        }
        // a block lying low takes a crouch; one up on a build, a reach
        builder.crouch = EASE.inOut(clamp(t / 0.3, 0, 1)) * clamp(1 - (block.y - 0.15) / 0.45, 0, 1);
        builder.gaze = block;
        if (t >= 0.3) {
            builder.carrying = block;
            builder.pickedAt = builder.site.time;
            builder.fetching = null;
            block.held = true;
            block.stop();
            builder.site.world.wakeIsland(block);
            builder.from = poseOf(block);
            builder.site.sound?.pick();
            takeSpare(builder, block);
        }
        return;
    }
    builder.crouch = 1 - EASE.inOut(clamp((t - 0.3) / 0.4, 0, 1));
    if (t >= PICK_TIME) {
        builder.crouch = 0;
        builder.from = null;
        builder.state = "think";
    }
}

// A strong one takes a second block off the same pile, when the build has room for both.
function takeSpare(builder, block) {
    const site = builder.site;
    const build = builder.job?.build;
    if (builder.style.strength < CARRY_TWO || !build || build.room < 3) return;
    const spare = site.blocks.find(
        (b) =>
            b !== block &&
            Math.hypot(b.x - block.x, b.z - block.z) < 0.5 &&
            Math.abs(b.y - block.y) < 0.4 &&
            site.isLoose(b, builder),
    );
    if (!spare) return;
    spare.held = true;
    site.world.wakeIsland(spare);
    builder.spare = spare;
    builder.spareFrom = poseOf(spare);
    if (Math.random() < 0.3) builder.say("two");
}

// At the slot with two: the top one goes down beside him first, to come back for.
export function unstack(builder) {
    const t = builder.stateTime;
    builder.crouch = 0.7 * EASE.there(clamp(t / UNSTACK_TIME, 0, 1));
    if (builder.spare && t >= UNSTACK_TIME / 2) {
        const block = builder.spare;
        moveTo(builder, block, builder.downAt);
        dropSpare(builder);
        builder.later = block;
    }
    if (t < UNSTACK_TIME) return;
    builder.crouch = 0;
    arrive(builder, 0);
}

// The second block rides on top of the first, or on its way down beside him.
function holdSpare(builder, under, t) {
    const block = builder.spare;
    let pose = { ...under, y: under.y + builder.carrying.hy * 2 + 0.004 };
    if (builder.state === "pick" && builder.spareFrom) {
        pose = blend(builder.spareFrom, pose, EASE.inOut(clamp((t - 0.3) / 0.4, 0, 1)));
    } else if (builder.state === "unstack" && builder.downAt) {
        pose = blend(pose, builder.downAt, EASE.inOut(clamp(t / (UNSTACK_TIME / 2), 0, 1)));
    }
    moveTo(builder, block, pose);
    block.stop();
}

export function place(builder) {
    const t = builder.stateTime;
    const slot = builder.slot;
    const hop = Math.max(0, slot.y + 0.04 - ARMS_UP - builder.base);
    builder.gaze = { x: slot.x, y: slot.y, z: slot.z };
    const lay = layTime(builder.skill);
    if (t < RAISE_TIME * lay) {
        // a little crouch, then up he goes (jumping if the top is high)
        builder.crouch = hop > 0 ? 0.6 * EASE.there(clamp(t / 0.18, 0, 1)) : 0;
        builder.lift = builder.base + hop * EASE.out(clamp((t - 0.12) / 0.3, 0, 1));
        return;
    }
    if (builder.carrying) release(builder);
    builder.lift = builder.base + hop * (1 - EASE.in(clamp((t - RAISE_TIME * lay) / 0.3, 0, 1)));
    if (t >= PLACE_TIME * lay) {
        builder.lift = builder.base;
        builder.state = builder.base ? "down" : "think";
        builder.stateTime = 0;
    }
}

export function release(builder) {
    const block = builder.carrying;
    const slot = builder.slot;
    const build = builder.job?.build;
    builder.carrying = null;
    block.held = false;
    block.stop();
    builder.job = null;
    if (builder.store) {
        builder.store = null;
        setInSlot(builder, block, slot);
        builder.site.sound?.place(0);
        return;
    }
    if (!build || !builder.site.builds.includes(build)) {
        builder.site.world.wakeIsland(block);
        return;
    }
    setInSlot(builder, block, slot);
    build.add(block, slot.index);
    builder.site.sound?.place(build.height);
    builder.site.placed(build, builder);
    learn(builder);
}

// Lets go of a block right in its slot, settling gently so it doesn't stir what's under it.
function setInSlot(builder, block, slot) {
    block.x = slot.x;
    block.y = slot.y + 0.002;
    block.z = slot.z;
    const q = slotTurn(slot);
    block.setTurn(q.qw, q.qx, q.qy, q.qz);
    builder.site.world.setDown(block);
}

// An apprentice gets the hang of it, and says so now and then.
function learn(builder) {
    builder.laid++;
    if (builder.style.trade !== "apprentice") return;
    const was = Math.floor(builder.skill);
    builder.skill = learnt(builder.style.skill, builder.laid);
    if (Math.floor(builder.skill) > was) builder.say("learnt");
}

// Lets go of whatever he's carrying, so it drops where it is.
export function drop(builder, fling = true) {
    dropSpare(builder);
    const block = builder.carrying;
    if (!block) return;
    builder.carrying = null;
    block.held = false;
    block.stop();
    if (fling) {
        const f = forward(builder.yaw);
        block.vx = f.x * 0.6;
        block.vz = f.z * 0.6;
        block.vy = 0.8;
        block.wx = (Math.random() - 0.5) * 4;
        block.wz = (Math.random() - 0.5) * 4;
    }
    builder.site.world.wakeIsland(block);
    builder.crouch = 0;
}

// The second block falls off the top.
export function dropSpare(builder) {
    const block = builder.spare;
    if (!block) return;
    builder.spare = null;
    block.held = false;
    block.stop();
    builder.site.world.wakeIsland(block);
}

// Puts what he's carrying down on the ground beside him, somewhere with room for it, or
// lets it drop where it is if there's nowhere.
export function setDown(builder) {
    const block = builder.carrying;
    if (!block) return;
    if (builder.spare) moveTo(builder, builder.spare, groundSpot(builder, builder.spare, SPARE_TURNS));
    moveTo(builder, block, groundSpot(builder, block, TURNS));
    drop(builder, false);
    builder.job = null;
}

// A spot on the ground beside him with room for `block`, trying the turns in `turns`
// (radians off the way he faces) in order. Null if there's none.
export function groundSpot(builder, block, turns) {
    const room = Math.hypot(block.hx, block.hz) + 0.03;
    for (const turn of turns) {
        const yaw = builder.yaw + turn;
        const f = forward(yaw);
        const x = builder.x + f.x * 0.36;
        const z = builder.z + f.z * 0.36;
        if (builder.site.walkways.room(x, z) >= room) return { x, y: block.hy + 0.005, z, ...turnOf(yaw) };
    }
    return null;
}

export function moveTo(builder, block, pose) {
    if (!pose) return;
    block.x = pose.x;
    block.y = pose.y;
    block.z = pose.z;
    block.setTurn(pose.qw, pose.qx, pose.qy, pose.qz);
}

// Where a carried block is this frame: in his hands, held over his head to climb, or on its
// way between there and the ground or its slot.
export function holdBlock(builder, seconds) {
    const block = builder.carrying;
    const t = builder.stateTime;
    let overhead = 0;
    if (builder.state === "climb") overhead = EASE.inOut(clamp(t / 0.25, 0, 1));
    else if (builder.state === "throw") overhead = EASE.inOut(clamp(t / 0.4, 0, 1));
    else if (builder.base > 0) overhead = 1;
    let pose = carryPose(builder, overhead);
    if (builder.state === "pick" && builder.from) {
        pose = blend(builder.from, pose, EASE.inOut(clamp((t - 0.3) / 0.4, 0, 1)));
    } else if (builder.state === "place" && builder.from) {
        pose = placePose(builder.from, builder.slot, t, RAISE_TIME * layTime(builder.skill));
    }
    const was = { x: block.x, y: block.y, z: block.z };
    block.x = pose.x;
    block.y = pose.y;
    block.z = pose.z;
    block.setTurn(pose.qw, pose.qx, pose.qy, pose.qz);
    // its speed in his hands, so one snatched from him flies on the way it was going
    const s = Math.max(1 / 240, seconds);
    block.vx = (block.x - was.x) / s;
    block.vy = (block.y - was.y) / s;
    block.vz = (block.z - was.z) / s;
    if (builder.spare) holdSpare(builder, pose, t);
}

// A block in his hands that isn't for building, carried the same way.
export function holdOther(builder) {
    const block = builder.holding;
    const pose = carryPose(builder);
    block.x = pose.x;
    block.y = pose.y;
    block.z = pose.z;
    block.setTurn(pose.qw, pose.qx, pose.qy, pose.qz);
    block.stop();
}

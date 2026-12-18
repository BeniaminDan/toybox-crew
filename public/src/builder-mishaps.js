import { endBoost } from "./builder-boost.js";
import { drop } from "./builder-carry.js";
import { forward } from "./builder-hands.js";
import { pickGoals } from "./builder-jobs.js";
import { dropLadder } from "./builder-ladder.js";
import { follow, plan } from "./builder-walk.js";
import { EASE, clamp } from "./maths.js";

// Things that happen to him: knocks, bonks, pokes, being picked up and dropped, tripping over
// his own feet, and throwing a block back at you when the crew is cross enough.

const GRAVITY = 9; // metres per second squared for his own falls: a bit floaty
const THROW = { across: 3, up: 3.6 }; // metres per second an angry builder throws a block at you
// How he takes each level of crossness: seconds, face, pose.
const REACTIONS = [
    [2.2, "sad", "slump"],
    [1.8, "cross", "hips"],
    [2.0, "cross", "stomp"],
    [2.2, "watch", "point"],
    [2.4, "shout", "jump"],
];

// ---- what the site tells him ----

// A build fell. `level` is how cross the crew is; `voice` is "lead" for the first to speak,
// "echo" for a mate joining in, or nothing for a quiet reaction.
export function onBuildFell(builder, byYou, level, voice, mate) {
    if (builder.state === "held" || builder.state === "fall") return;
    if (letGo(builder)) return;
    if (!byYou) {
        react(builder, 1.2, "sad", "slump");
        if (voice) builder.say("wobbled");
        return;
    }
    react(builder, ...REACTIONS[level]);
    if (level >= 4) builder.steam = 2.5;
    if (voice === "lead") builder.say("knocked", null, level);
    if (voice === "echo") builder.say("echoed", mate, level);
    builder.saidAfter = voice !== "lead";
    builder.afterLevel = level;
}

// A block hit him. Returns true if it hurt.
export function onBonked(builder, speed) {
    if (builder.state === "held" || builder.state === "fall" || builder.stars > 0.5) return false;
    builder.nudge(speed * 0.6);
    if (speed < 1.6) return false;
    builder.say("bonked");
    if (letGo(builder)) return true;
    builder.stars = 1.8;
    react(builder, 1.5, "dizzy", "rest");
    return true;
}

// You tapped him.
export function onPoked(builder) {
    if (builder.state === "held" || builder.state === "fall") return;
    builder.nudge(3);
    builder.say(builder.life.napping ? "wake" : "poked");
    if (builder.lift > 0.3) {
        letGo(builder);
        return;
    }
    if (["rest", "think", "wait", "ask", "chat"].includes(builder.state)) {
        letGo(builder, false);
        react(builder, 0.9, "cross", "hips");
    }
}

// You picked him up.
export function onGrabbed(builder) {
    letGo(builder, false);
    builder.state = "held";
    builder.stateTime = 0;
    builder.mood = "worried";
    builder.say("lifted");
}

// Let go: he falls from where he is, keeping some of the fling.
export function onDropped(builder) {
    if (builder.state !== "held") return;
    const k = 0.6;
    fall(builder, builder.fallSpeed.x * k, builder.fallSpeed.y * k, builder.fallSpeed.z * k);
}

// The block in his hands was taken from him.
export function onRobbed(builder) {
    builder.carrying = null;
    builder.job = null;
    if (builder.lift > 0.3) letGo(builder);
    else if (!["react", "held", "fall"].includes(builder.state)) builder.state = builder.base ? "down" : "think";
    builder.stateTime = 0;
}

// Cross enough to throw a block at you: he grabs the nearest one and lets fly.
export function goToss(builder) {
    if (builder.busy || (builder.state === "rest" && builder.life.busy)) return false;
    builder.tossing = true;
    if (builder.carrying) {
        builder.job = null;
        builder.state = "throw";
        builder.stateTime = 0;
        return true;
    }
    const near = builder.site.blocks.filter((b) => Math.hypot(b.x - builder.x, b.z - builder.z) < 2.2);
    const found = plan(
        builder,
        pickGoals(builder, near, () => 0),
    );
    if (!found) {
        builder.tossing = false;
        return false;
    }
    letGo(builder, false);
    builder.tossing = true;
    follow(builder, found, "pick");
    builder.fetching = found.goal.face;
    return true;
}

// Over his own feet: down on his face, the block flying on ahead, then up again.
export function startTrip(builder) {
    builder.tripIn = Infinity;
    builder.state = "trip";
    builder.stateTime = 0;
    builder.say("trip");
}

export function trip(builder) {
    const t = builder.stateTime;
    builder.pose = t < 0.3 ? "flail" : "rest";
    builder.mood = t < 0.3 ? "worried" : "dizzy";
    if (t < 0.3) {
        builder.lie = -EASE.in(t / 0.3) * 0.95;
        return;
    }
    if (builder.carrying) {
        const block = builder.carrying;
        const f = forward(builder.yaw);
        drop(builder, false);
        builder.job = null;
        block.vx = f.x * 1.1;
        block.vz = f.z * 1.1;
        block.vy = 1.8;
        block.wx = (Math.random() - 0.5) * 7;
        block.wz = (Math.random() - 0.5) * 7;
        builder.site.sound?.land();
        builder.nudge(3);
        builder.site.temper.tripped(builder);
    }
    if (t < 1.5) {
        builder.lie = -0.95;
        return;
    }
    builder.lie = -0.95 * (1 - EASE.inOut(clamp((t - 1.5) / 0.5, 0, 1)));
    if (t < 2) return;
    builder.lie = 0;
    builder.say("tripUp");
    builder.state = "think";
}

// Holds a block over his head, then throws it your way.
export function throwIt(builder, seconds) {
    const t = builder.stateTime;
    const v = builder.site.viewer;
    builder.turnTo(Math.atan2(v.x - builder.x, v.z - builder.z), seconds);
    builder.gaze = v;
    builder.mood = "shout";
    builder.crouch = t < 0.6 ? 0.35 * EASE.there(t / 0.6) : 0;
    const block = builder.carrying;
    if (t >= 0.7 && block) {
        const dx = v.x - builder.x;
        const dz = v.z - builder.z;
        const l = Math.hypot(dx, dz) || 1;
        drop(builder, false);
        builder.job = null;
        block.vx = (dx / l) * THROW.across;
        block.vz = (dz / l) * THROW.across;
        block.vy = THROW.up;
        block.wx = (Math.random() - 0.5) * 8;
        block.wy = (Math.random() - 0.5) * 8;
        builder.pose = "point";
        builder.say("toss");
        builder.site.temper.tossed(builder);
    }
    if (t > 1.6) {
        builder.tossing = false;
        builder.pose = "rest";
        builder.state = "think";
    }
}

export function react(builder, seconds, mood, pose) {
    builder.state = "react";
    builder.stateTime = 0;
    builder.reactFor = seconds;
    builder.mood = mood;
    builder.pose = pose;
    builder.crouch = 0;
    builder.lift = 0;
}

export function reacting(builder) {
    const t = builder.stateTime;
    const near = builder.site.nearestBuild(builder);
    builder.gaze = (builder.pose === "slump" || builder.pose === "cheer") && near ? near.top() : builder.site.viewer;
    if (builder.pose === "stomp") builder.lift = Math.abs(Math.sin(t * 9)) * 0.04;
    if (builder.pose === "jump") builder.lift = Math.abs(Math.sin(t * 7)) * 0.16;
    if (builder.pose === "cheer") builder.lift = Math.max(0, Math.sin(t * 6)) * 0.1;
    if (!builder.saidAfter && t > builder.reactFor * 0.55 && builder.mood !== "happy" && builder.mood !== "dizzy") {
        builder.saidAfter = true;
        if (builder.site.temper.cross > 0 && builder.pose !== "hips") builder.say("after", null, builder.afterLevel);
    }
    if (t >= builder.reactFor) {
        builder.lift = 0;
        builder.pose = "rest";
        builder.state = "think";
    }
}

export function held(builder, seconds) {
    builder.mood = "worried";
    builder.pose = "flail";
    builder.stride += 0.5;
    // every few seconds up there, a remark
    const t = builder.stateTime - 3;
    if (t >= 0 && Math.floor(t / 4) !== Math.floor((t - seconds) / 4)) builder.say("heldLong");
}

export function fall(builder, vx, vy, vz) {
    builder.state = "fall";
    builder.stateTime = 0;
    builder.base = 0;
    builder.fallSpeed = { x: clamp(vx, -3, 3), y: clamp(vy, -2, 4), z: clamp(vz, -3, 3) };
}

export function falling(builder, seconds) {
    const v = builder.fallSpeed;
    v.y -= GRAVITY * seconds;
    builder.x += v.x * seconds;
    builder.z += v.z * seconds;
    // keep him on the ground he can stand on
    const r = Math.hypot(builder.x, builder.z);
    const most = builder.site.reach * 0.92;
    if (r > most) {
        builder.x *= most / r;
        builder.z *= most / r;
    }
    builder.lift += v.y * seconds;
    builder.pose = "flail";
    builder.mood = "worried";
    if (builder.lift > 0) return;
    builder.lift = 0;
    builder.nudge(4);
    builder.site.sound?.land();
    builder.stars = 1.2;
    react(builder, 1.3, "dizzy", "rest");
    builder.say("landed");
    builder.site.temper.landed(builder);
}

// ---- helpers ----

// Stops whatever he was doing with a block or for a mate. Returns true if that left him in
// mid air, so he's now falling.
export function letGo(builder, fling = true) {
    drop(builder, fling);
    builder.job = null;
    builder.fetching = null;
    builder.later = null;
    builder.visiting = null;
    builder.wrecking = null;
    builder.counting = false;
    builder.tossing = false;
    builder.rising = false;
    builder.boosting = null;
    dropLadder(builder);
    if (builder.life.kind === "barrow") builder.life.kind = null; // the barrow lets go of him
    builder.store = null;
    endBoost(builder);
    builder.base = 0;
    if (builder.lift > 0.3 && builder.state !== "held") {
        const f = forward(builder.yaw);
        fall(builder, -f.x * 0.8, 1, -f.z * 0.8);
        return true;
    }
    return false;
}

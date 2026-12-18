import { drop, setDown } from "./builder-carry.js";
import { MOST_WAIT, jiggle, slotNow } from "./builder-deliver.js";
import { forward, poseOf } from "./builder-hands.js";
import { endLadder, footLadder, ladderOnTheWay, ladderOnly, onLadder } from "./builder-ladder.js";
import { fall, letGo } from "./builder-mishaps.js";
import { follow, go, plan } from "./builder-walk.js";
import { BOOST } from "./builder.js";
import { EASE, clamp } from "./maths.js";
import { BODY, ring } from "./walkways.js";

// Getting up high: a builder who can't reach a slot asks for a boost, and a mate stands under
// him so he can climb onto his hat, or holds the ladder for him.

const BACK_OFF = 0.36; // metres he steps back while a mate takes his spot
const MAKE_WAY = 0.6; // metres round a boost spot that mates standing about clear
const CLIMB_TIME = 0.8; // seconds up onto a mate's hat
const RUNG_TIME = 0.38; // seconds per rung up the ladder
const RUNG = 0.26; // metres from one rung to the next, upright
const DOWN_TIME = 0.5; // seconds back down off a mate's hat

// Off to give `mate` a boost, on his hat or with the ladder, if he can get to the spot under
// the slot. False if he can't, or if only the ladder will do and it's in use.
export function boostMate(builder, mate) {
    builder.boosting = mate;
    mate.helper = builder;
    const found = plan(builder, [mate.spot]);
    const ladder = found && ladderOnTheWay(builder, mate.spot, mate.slot);
    builder.boosting = null;
    mate.helper = null;
    if (!found || (!ladder && ladderOnly(mate.slot))) return false;
    letGo(builder, false);
    builder.boosting = mate;
    mate.helper = builder;
    if (ladder) follow(builder, ladder.walk, "ladder", { face: ladder.ladder });
    else follow(builder, found, "brace", { face: mate.slot });
    return true;
}

// A mate needs the ground round `spot`: standing about there, he steps back out of the way.
export function stepBackFrom(builder, spot) {
    if (!["wait", "rest", "think"].includes(builder.state) || builder.life.busy || builder.lift > 0.05) return;
    if (Math.hypot(builder.x - spot.x, builder.z - spot.z) > MAKE_WAY) return;
    const goals = [MAKE_WAY + 0.1, MAKE_WAY + 0.3].flatMap((away) => ring(spot, away, spot, 14));
    if (go(builder, goals, builder.carrying ? "wait" : "think")) builder.stateTime = 0;
}

// Too high to reach: a mate already asking gets his help instead; otherwise he steps back
// so a mate can stand where he was, and asks.
export function needBoost(builder) {
    const other = builder.site.askerFor(builder);
    if (other) {
        setDown(builder);
        if (!boostMate(builder, other)) builder.state = "think";
        return;
    }
    builder.spot = { x: builder.x, z: builder.z };
    // a step back, or back and to one side if something's behind him
    const f = forward(builder.yaw);
    const steps = [0, 0.6, -0.6, 1.2, -1.2].map((a) => ({
        x: builder.x - (f.x * Math.cos(a) - f.z * Math.sin(a)) * BACK_OFF,
        z: builder.z - (f.x * Math.sin(a) + f.z * Math.cos(a)) * BACK_OFF,
    }));
    builder.backSpot = steps.find((p) => builder.site.walkways.room(p.x, p.z) > BODY) ?? steps[0];
    follow(builder, { path: [builder.backSpot], goal: builder.backSpot }, "ask", { face: builder.slot });
}

export function ask(builder, seconds) {
    builder.mood = "busy";
    const helper = builder.helper;
    builder.gaze = helper ?? builder.slot;
    if (builder.stateTime > 0.2 && builder.stateTime - seconds <= 0.2)
        builder.say("ask", builder.site.nearestMate(builder));
    if (helper?.state === "brace" && helper.stateTime > 0.3) {
        builder.state = "climb";
        builder.stateTime = 0;
        return;
    }
    // the ladder may be in use: worth waiting a good while for it
    if (builder.stateTime > MOST_WAIT * (ladderOnly(builder.slot) ? 4 : 1.5)) {
        endBoost(builder);
        setDown(builder);
        builder.say("giveUp");
        builder.state = "think";
    }
}

// Lifts the block over his hat, then hops up onto his mate's, or climbs the ladder.
export function climb(builder) {
    const t = builder.stateTime;
    const ladder = builder.helper?.ladder;
    const time = ladder ? 0.2 + steps(ladder) * RUNG_TIME : CLIMB_TIME;
    const k = EASE.inOut(clamp((t - 0.2) / (time - 0.2), 0, 1));
    if (ladder) {
        // to the foot of it, then up, a rung at a time, keeping to the rails
        builder.lift = ladder.climb * rungs(clamp(k * 1.25 - 0.25, 0, 1), steps(ladder));
        const on = onLadder(ladder, builder.spot, builder.lift);
        const across = EASE.inOut(clamp(k * 5, 0, 1));
        builder.x = builder.backSpot.x + (on.x - builder.backSpot.x) * across;
        builder.z = builder.backSpot.z + (on.z - builder.backSpot.z) * across;
    } else {
        const from = builder.backSpot;
        const to = builder.helper;
        builder.x = from.x + (to.x - from.x) * k;
        builder.z = from.z + (to.z - from.z) * k;
        builder.lift = BOOST * k + 0.2 * Math.sin(Math.PI * k);
    }
    builder.crouch = t < 0.2 ? 0.4 * EASE.there(t / 0.2) : 0;
    builder.gaze = builder.slot;
    if (t < time) return;
    if (!ladder) builder.spot = { x: builder.helper.x, z: builder.helper.z };
    builder.base = ladder ? ladder.climb : BOOST;
    builder.stateTime = 0;
    const slot = slotNow(builder);
    if (!slot?.ready) {
        builder.state = "down";
        return;
    }
    builder.slot = slot;
    jiggle(builder, slot);
    builder.from = poseOf(builder.carrying);
    builder.state = "place";
}

// Hops back down off his mate's hat, or climbs down the ladder.
export function down(builder) {
    const from = builder.spot ?? builder;
    const to = builder.backSpot;
    const ladder = builder.helper?.ladder;
    const time = ladder ? steps(ladder) * RUNG_TIME * 0.7 : DOWN_TIME;
    const k = EASE.inOut(clamp(builder.stateTime / time, 0, 1));
    if (ladder) {
        builder.lift = ladder.climb * rungs(clamp(1 - k * 1.25, 0, 1), steps(ladder));
        const on = onLadder(ladder, from, builder.lift);
        const across = EASE.inOut(clamp(k * 5 - 4, 0, 1));
        builder.x = on.x + (to.x - on.x) * across;
        builder.z = on.z + (to.z - on.z) * across;
    } else {
        builder.x = from.x + (to.x - from.x) * k;
        builder.z = from.z + (to.z - from.z) * k;
        builder.lift = BOOST * (1 - k) + 0.15 * Math.sin(Math.PI * k);
    }
    if (builder.stateTime < time) return;
    builder.lift = 0;
    builder.base = 0;
    const helper = builder.helper;
    endBoost(builder);
    if (helper && Math.random() < 0.7) builder.say("thanks", helper);
    builder.state = "think";
}

// Standing still under a mate.
export function brace(builder, seconds) {
    const mate = builder.boosting;
    if (!mate || mate.helper !== builder) return endLadder(builder);
    const ladder = builder.ladder;
    if (ladder) return footLadder(builder, mate, ladder, seconds);
    const up = mate.lift > 0.4;
    builder.pose = up ? "brace" : "rest";
    builder.mood = up ? "strain" : "busy";
    builder.crouch = up ? 0.08 + Math.sin(builder.stateTime * 9) * 0.02 : 0;
    builder.gaze = up ? builder.site.viewer : mate;
    if (!up) builder.turnTo(Math.atan2(mate.x - builder.x, mate.z - builder.z), seconds);
    if (up && builder.stateTime > 1.2 && builder.stateTime - seconds <= 1.2 && Math.random() < 0.4)
        builder.say("strain");
}

export function endBoost(builder) {
    const helper = builder.helper;
    builder.helper = null;
    if (helper?.boosting === builder) helper.boosting = null;
}

// His mate stopped holding him up.
export function lostHelper(builder) {
    builder.helper = null;
    if (builder.lift > 0.05 && builder.state !== "fall" && builder.state !== "held") {
        drop(builder, true);
        builder.job = null;
        fall(builder, 0, 0.5, 0);
        return;
    }
    if (builder.state === "ask" || builder.state === "climb") builder.state = "think";
}

// How many rungs a climb up `ladder` takes.
const steps = (ladder) => Math.max(2, Math.round(ladder.climb / RUNG));

// Up (or down) a ladder a rung at a time: `k` 0..1 of the way, in `count` steps.
function rungs(k, count) {
    const n = Math.min(count - 1, Math.floor(k * count));
    return (n + EASE.inOut(k * count - n)) / count;
}

import { arrive } from "./builder-deliver.js";
import { forward } from "./builder-hands.js";
import { startTrip } from "./builder-mishaps.js";
import { ROOM } from "./builder.js";
import { clamp, turnBetween } from "./maths.js";
import { pace } from "./trades.js";
import { ring } from "./walkways.js";

// Walking: a walk planned on the ground map round everything, followed step by step, giving
// way to mates on the way, and planned again when something lands in the way.

const WALK = 1; // metres per second
const HURRY = 1.5; // when the crew is cross
const TRIP_AFTER = [0.4, 1.1]; // metres into a carry a clumsy builder may trip
const RECHECK = 0.4; // seconds between looks down the path for anything new in the way
const AHEAD = 0.45; // metres: a mate this close in front makes him give way or go round
const FOLLOW = 0.26; // metres he keeps behind a mate walking the same way
const GIVE_WAY = [0.4, 0.9]; // seconds he stands aside for a mate
const MOST_GIVE = 6; // times he gives way on one walk before he thinks again
const CROWDED = 0.07; // metres: standing closer than this to something, he steps away

export function speed(builder) {
    const heavy = builder.site.place.blocks === "stone";
    return (builder.site.temper.cross >= 2 ? HURRY : WALK) * pace(builder.style, builder.load, heavy);
}

// The best walk to one of `goals`, round everything, or null if there's none.
export function plan(builder, goals, near = null) {
    if (!goals.length) return null;
    const carry = !!builder.carrying || !!builder.holding || builder.pushing;
    return builder.site.walkways.route(builder, goals, { carry, near });
}

// Sets off along a walk from #plan, then faces the goal's `face` (or `face`) and does `then`.
export function follow(builder, found, then, { face = null, near = null } = {}) {
    builder.path = found.path;
    builder.goal = found.goal;
    builder.near = near;
    builder.arrival = { then, face: found.goal.face ?? face };
    builder.state = "walk";
    builder.stateTime = 0;
    builder.recheck = RECHECK;
    builder.standAside = 0;
    builder.gaveWay = 0;
    builder.swept = 0;
    const [low, high] = TRIP_AFTER;
    const clumsy = then === "place" && Math.random() < (builder.style.trips ?? 0);
    builder.tripIn = clumsy ? low + Math.random() * (high - low) : Infinity;
}

// Something slid in where he's standing: a step or two out of its way, then `then` again.
export function stepOut(builder, then) {
    if (builder.site.walkways.room(builder.x, builder.z) > CROWDED) return false;
    const face = builder.gaze ?? builder.site.viewer;
    return !!go(
        builder,
        [0.2, 0.35, 0.5].flatMap((away) => ring(builder, away, face, 10)),
        then,
    );
}

// Plans and sets off. Returns the goal he's going to, or null (and stays as he was).
export function go(builder, goals, then, { face = null, near = null } = {}) {
    const found = plan(builder, goals, near);
    if (!found) return null;
    follow(builder, found, then, { face, near });
    return found.goal;
}

// Plans again to the same spot, after something got in the way. False if he can't.
function replan(builder) {
    const found = plan(builder, [builder.goal], builder.near);
    if (!found) return false;
    builder.path = found.path;
    return true;
}

export function walk(builder, seconds) {
    // the block he was after moved, got taken or joined a build: think again
    const then = builder.arrival.then;
    const target = builder.fetching;
    if (then === "pick" && (!target || !builder.site.isLoose(target, builder, true))) {
        builder.state = "think";
        return;
    }
    if ((then === "place" || then === "store" || then === "tip") && !builder.carrying) {
        builder.state = "think";
        return;
    }
    if (builder.path.length === 0) return arrive(builder, seconds);
    if (!stillClear(builder, seconds)) return;
    const goal = builder.path[0];
    const dx = goal.x - builder.x;
    const dz = goal.z - builder.z;
    const left = Math.hypot(dx, dz);
    if (left < 0.03) {
        builder.path.shift();
        return;
    }
    const pace = giveWay(builder, dx / left, dz / left, seconds);
    builder.pace = pace;
    if (!pace) return;
    const want = Math.atan2(dx, dz);
    // with a block in his hands in a tight spot, he backs out rather than swing it round
    const backing =
        builder.carrying &&
        Math.abs(turnBetween(want, builder.yaw)) > 1.9 &&
        !builder.site.walkways.roomToCarry(builder.x, builder.z);
    if (!backing) builder.turnTo(want, seconds);
    const facing = backing ? 0.6 : Math.abs(turnBetween(want, builder.yaw));
    const step = speed(builder) * seconds * clamp(1.4 - facing, 0, 1) * pace;
    const k = Math.min(1, step / left);
    builder.x += dx * k;
    builder.z += dz * k;
    builder.stride += (backing ? -step : step) / 0.12;
    builder.gaze = builder.carrying ? null : builder.arrival.face;
    // trips happen out in the open, never right beside a build
    builder.tripIn -= step;
    if (builder.tripIn <= 0 && builder.carrying && pathLeft(builder) > 1.1) startTrip(builder);
}

// Something new in the way (a block fell there): a new plan, or a rethink if there's none.
function stillClear(builder, seconds) {
    builder.recheck -= seconds;
    if (builder.recheck > 0) return true;
    builder.recheck = RECHECK;
    if (builder.site.walkways.clear(builder, builder.path, !!builder.carrying, builder.near) || replan(builder))
        return true;
    rethink(builder);
    return false;
}

// Gives up on this walk: one carrying a block finds somewhere else to put it. One strolling
// somewhere for a doing (a barrow run, tea) stops where he is and carries on from there.
function rethink(builder) {
    if (builder.arrival.then === "rest") {
        builder.path = [];
        return;
    }
    builder.store = null;
    builder.state = "think";
    builder.fetching = null;
}

// A mate in front: one going his way he just follows, slowing to keep a gap. Otherwise he
// stops a moment, then walks round if the mate's standing still. For two meeting, whoever's
// carrying goes first, then whoever joined the crew first; the other stands aside. Returns
// how fast he may walk: 0 while he's stopped.
function giveWay(builder, ux, uz, seconds) {
    if (builder.standAside > 0) {
        builder.standAside -= seconds;
        if (builder.standAside <= 0 && !replan(builder)) rethink(builder);
        return 0;
    }
    const crew = builder.site.crew;
    let pace = 1;
    for (const m of crew) {
        if (m === builder || builder.teamedWith(m) || m.lift > 0.3 || m.state === "held") continue;
        const ox = m.x - builder.x;
        const oz = m.z - builder.z;
        const along = ox * ux + oz * uz;
        const across = Math.abs(ox * uz - oz * ux);
        // a walk planned round a standing mate passes him close, and that's fine
        if (along <= 0 || along > AHEAD || across > (m.moving ? ROOM : ROOM - 0.06)) continue;
        if (m.moving) {
            const f = forward(m.yaw);
            if (f.x * ux + f.z * uz > 0.4) {
                pace = Math.min(pace, clamp((along - FOLLOW) / 0.12, 0, 1));
                continue;
            }
            const first =
                !!m.carrying > !!builder.carrying ||
                (!!m.carrying === !!builder.carrying && crew.indexOf(m) < crew.indexOf(builder));
            if (!first) continue; // he goes first; the mate will stand aside
        }
        if (builder.gaveWay++ >= MOST_GIVE) {
            rethink(builder);
            return 0;
        }
        const [low, high] = GIVE_WAY;
        builder.standAside = m.moving ? low + Math.random() * (high - low) : 0.15;
        return 0;
    }
    return pace;
}

function pathLeft(builder) {
    let left = 0;
    let at = builder;
    for (const p of builder.path) {
        left += Math.hypot(p.x - at.x, p.z - at.z);
        at = p;
    }
    return left;
}

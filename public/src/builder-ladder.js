import { letGo } from "./builder-mishaps.js";
import { go, plan } from "./builder-walk.js";
import { apart, clamp } from "./maths.js";
import { ring } from "./walkways.js";
import { ARMS_UP, BOOST, LADDER_UP } from "./builder.js";
import { LENGTH } from "./ladder.js";

// A ladder in a builder's care: fetched for a mate who needs to get up high, stood against
// the build and held at the foot, left there while the build still needs it, carried home after.

const HAT_OK = 0.45; // metres his feet need to go up, at most, for a mate's hat to do as well
const LADDER_DETOUR = 8; // metres out of his way he'll go for the ladder, when a hat would do
const FOOT_SIDE = 0.42; // metres to the side of the ladder he stands to hold its foot
const ON_RUNG = 0.14; // metres a climber's middle stays behind the ladder's rails
const LEAN = [0.12, 0.42]; // radians off upright a stood ladder may lean, least and most
const OVER = 0.35; // metres it's slid out past where it rests on the build

// How high a climber's feet go to lay a block at `slot`: no higher than he needs to, so he
// holds it at arm's height.
export const climbFor = (slot) => clamp(slot.y + 0.04 - ARMS_UP, 0.45, LADDER_UP);

// Whether `slot` is too high to lay from a mate's hat.
export const ladderOnly = (slot) => slot.y + 0.04 - ARMS_UP > BOOST;

// The free ladder handiest for a helper on his way to `spot` under a mate's `slot`, and the
// walk to it. Fetched for anything more than a small step up when it's not far out of his
// way, and always when a hat won't reach. Null when he'd better give a leg-up, or when nobody
// can help.
export function ladderOnTheWay(builder, spot, slot) {
    const via = (l) => apart(builder, l) + apart(l, spot);
    const ladder = builder.site.ladders.filter((l) => l.free).sort((m, n) => via(m) - via(n))[0];
    if (!ladder) return null;
    if (!ladderOnly(slot)) {
        if (climbFor(slot) <= HAT_OK && Math.random() < 0.3) return null;
        if (via(ladder) > apart(builder, spot) + LADDER_DETOUR) return null;
    }
    const walk = plan(builder, ring(ladder, 0.3, ladder, 10));
    return walk && { walk, ladder };
}

// The free ladder he's standing by, if any: the one out of place, when he's tidying them up.
const ladderBy = (builder) =>
    builder.site.ladders
        .filter((l) => l.free && apart(builder, l) < 1.2 && !(builder.stowing && l.atHome))
        .sort((m, n) => apart(builder, m) - apart(builder, n))[0];

// Where a climber's middle is, `lift` metres up the ladder stood for a climb to `spot`.
export function onLadder(ladder, spot, lift) {
    const back = (ladder.climb - lift) * Math.tan(ladder.lean);
    return { x: spot.x - Math.sin(ladder.yaw) * back, z: spot.z - Math.cos(ladder.yaw) * back };
}

// Picks the ladder up and takes it to his mate, who's waiting to climb.
export function takeLadder(builder) {
    const ladder = ladderBy(builder);
    const mate = builder.boosting;
    builder.crouch = 0.5 * Math.sin(Math.PI * clamp(builder.stateTime / 0.5, 0, 1));
    if (builder.stateTime < 0.25) return;
    if (!builder.ladder && (mate || builder.stowing) && ladder) {
        ladder.carry(builder);
        builder.ladder = ladder;
        builder.pose = "shoulder";
    }
    if (builder.stateTime < 0.5) return;
    builder.crouch = 0;
    if (builder.stowing && builder.ladder) return carryHome(builder);
    if (!mate) return endLadder(builder);
    // beside where the ladder's foot will stand
    const spot = mate.spot;
    const slot = mate.slot;
    const yaw = Math.atan2(slot.x - spot.x, slot.z - spot.z);
    const [foot] = standFor(spot, slot, yaw);
    const side = [1, -1].map((k) => ({
        x: foot.x - Math.cos(yaw) * FOOT_SIDE * k,
        z: foot.z + Math.sin(yaw) * FOOT_SIDE * k,
    }));
    if (builder.ladder && go(builder, [...side, ...ring(foot, FOOT_SIDE + 0.1, foot, 10)], "brace", { face: foot }))
        return;
    // nowhere to hold it from: down it goes, and he gives the boost the usual way
    dropLadder(builder);
    if (!go(builder, [spot], "brace", { face: slot })) endLadder(builder);
}

// Done with the ladder: left leaning where it is if this build still needs it up high,
// otherwise carried back home.
export function endLadder(builder) {
    const ladder = builder.ladder;
    builder.boosting = null;
    builder.state = "think";
    if (!ladder || ladder.holder !== builder) return dropLadder(builder);
    if (ladder.standing || ladderUp(builder, ladder)) {
        if (builder.site.dispatch.needsLadder(ladder)) {
            ladder.leave();
            builder.ladder = null;
            builder.pose = "rest";
            return;
        }
        ladder.carry(builder);
    }
    carryHome(builder);
}

// Whether the ladder in his care is stood up rather than on his shoulder.
export function ladderUp(builder, ladder) {
    return ladder.holder === builder && builder.state !== "walk" && builder.pose === "foot";
}

// Back to where the ladder lives, to lay it down there.
function carryHome(builder) {
    const home = builder.ladder.home;
    // he stands at its middle, so it goes down right where it lives
    const middle = { x: home.x + Math.sin(home.yaw) * 0.7, z: home.z + Math.cos(home.yaw) * 0.7 };
    builder.stowing = true;
    builder.pose = "shoulder";
    if (!go(builder, [middle, ...ring(middle, 0.3, middle, 10)], "stow", { face: home })) dropLadder(builder);
}

// A ladder lying about, or leaning on a build that's done with it: he takes it home.
export function takeLadderHome(builder, ladder) {
    if (builder.busy || !ladder.free) return false;
    letGo(builder, false);
    builder.stowing = true;
    if (go(builder, ring(ladder, 0.35, ladder, 10), "ladder", { face: ladder })) return true;
    builder.stowing = false;
    return false;
}

// Lays the ladder down at home.
export function stow(builder) {
    builder.crouch = 0.5 * Math.sin(Math.PI * clamp(builder.stateTime / 0.5, 0, 1));
    if (builder.stateTime < 0.5) return;
    builder.crouch = 0;
    const ladder = builder.ladder;
    builder.ladder = null;
    builder.stowing = false;
    if (ladder?.holder === builder) ladder.stow();
    builder.pose = "rest";
    builder.state = "think";
}

export function dropLadder(builder) {
    const ladder = builder.ladder;
    builder.stowing = false;
    if (!ladder) return;
    builder.ladder = null;
    if (ladder.holder !== builder) return;
    // laid down on its side along the build, not pointing into it
    const turn = ladder.yaw + Math.PI / 2;
    if (ladder.x !== builder.x || ladder.z !== builder.z) {
        ladder.x -= Math.sin(ladder.yaw) * 0.25 + Math.sin(turn) * 0.8;
        ladder.z -= Math.cos(ladder.yaw) * 0.25 + Math.cos(turn) * 0.8;
        ladder.yaw = turn;
    }
    ladder.lay();
    if (builder.pose === "shoulder" || builder.pose === "foot") builder.pose = "rest";
}

// How the ladder stands for a climb from `spot` to lay at `slot`: leaning on the build just
// under the slot, its foot far enough back that the rails are just in front of the climber at
// the top, and slid out a little past where it rests.
function standFor(spot, slot, yaw) {
    const climb = climbFor(slot);
    const face = Math.hypot(slot.x - spot.x, slot.z - spot.z) - 0.12; // the build's side, near enough
    const rest = slot.y - 0.12; // just under the slot
    const lean = clamp(Math.atan2(face - ON_RUNG, rest - climb), ...LEAN);
    const back = climb * Math.tan(lean) - ON_RUNG;
    const length = Math.max(LENGTH, rest / Math.cos(lean) + OVER);
    return [{ x: spot.x - Math.sin(yaw) * back, z: spot.z - Math.cos(yaw) * back }, yaw, { climb, lean, length }];
}

// Holding the foot of the ladder while a mate climbs it. It goes up as he gets there.
export function footLadder(builder, mate, ladder, seconds) {
    const spot = mate.spot;
    const slot = mate.slot;
    if (ladder.holder === builder && builder.stateTime <= seconds + 1e-6) {
        const yaw = Math.atan2(slot.x - spot.x, slot.z - spot.z);
        ladder.stand(...standFor(spot, slot, yaw));
    }
    builder.pose = "foot";
    builder.mood = mate.lift > 0.4 ? "worried" : "busy";
    builder.gaze = mate.lift > 0.4 ? mate : ladder;
    builder.turnTo(Math.atan2(ladder.x - builder.x, ladder.z - builder.z), seconds);
    if (mate.lift > 0.6 && builder.stateTime > 1.5 && builder.stateTime - seconds <= 1.5 && Math.random() < 0.4)
        builder.say("footing");
}

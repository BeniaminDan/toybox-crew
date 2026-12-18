import { takeTo } from "./builder-deliver.js";
import { helpLoad } from "./builder-barrow.js";
import { letGo } from "./builder-mishaps.js";
import { follow, plan, stepOut } from "./builder-walk.js";
import { GAP, besides } from "./walkways.js";

// Choosing what to do next: a block to fetch for a build, rubble to tidy, a build to take
// apart, or a rest when there's nothing to do.

export const POLL = 0.5; // seconds between looks for work while idle
const PICKS = 24; // blocks weighed up when choosing one to fetch
const TIDY_KEEN = 0.6; // chance an idle builder tidies up rubble near him (a labourer, more)

export function calmMood(builder) {
    const cross = builder.site.temper.cross;
    return cross >= 3 ? "watch" : cross >= 1 ? "busy" : "calm";
}

export function think(builder) {
    builder.mood = calmMood(builder);
    builder.pose = "rest";
    builder.base = 0;
    builder.lift = 0;
    if (builder.carrying && builder.tossing) {
        builder.state = "throw";
        builder.stateTime = 0;
        return;
    }
    builder.tossing = false;
    if (builder.carrying) return takeTo(builder);
    builder.toBarrow = false;
    // a walk with the ladder, or over to give a mate a leg-up, came to nothing: he puts it down
    if (builder.ladder || builder.boosting) letGo(builder, false);
    if (builder.later && fetchLater(builder)) return;
    if (builder.site.social.tea) return idle(builder);
    // rubble in a mate's way, or a clean-up called: tidying first
    const tidy = builder.site.tidy;
    // (bricklayers leave the clean-ups to the others and keep building)
    const tidies = tidy.on && builder.style.trade !== "bricklayer";
    if ((tidies || tidy.blocking.size) && tidyUp(builder)) return;
    if (helpLoad(builder)) return;
    const job = builder.site.findJob(builder);
    const found = job && plan(builder, fetchGoals(builder, job.build));
    if (found) {
        follow(builder, found, "pick");
        builder.job = { build: job.build, index: job.slot.index };
        builder.fetching = found.goal.face;
        if (builder.site.isBuilt(builder.fetching) && Math.random() < 0.3) builder.say("reuse");
        return;
    }
    if (builder.site.renewal.salvaging && takeApart(builder)) return;
    // nothing to build with: tidy up a bit, the way a real crew cleans as it goes
    if (Math.random() < keenness(builder) && tidyUp(builder, true)) return;
    idle(builder);
}

// Back for the block he set down to lay the first one.
function fetchLater(builder) {
    const block = builder.later;
    builder.later = null;
    const job = builder.site.findJob(builder);
    if (!job || !builder.site.isLoose(block, builder)) return false;
    const found = plan(
        builder,
        pickGoals(builder, [block], () => 0),
    );
    if (!found) return false;
    follow(builder, found, "pick");
    builder.job = { build: job.build, index: job.slot.index };
    builder.fetching = block;
    return true;
}

function keenness(builder) {
    const keen = builder.style.trade === "labourer" ? 0.9 : builder.style.trade === "bricklayer" ? 0.25 : TIDY_KEEN;
    return builder.style.lazy ? keen / 3 : keen;
}

// Off to fetch a piece of rubble to put back on a pallet. Blocks in the way of a build go
// first, then whatever's nearest.
function tidyUp(builder, keen = false) {
    const tidy = builder.site.tidy;
    if (!tidy.spaces(builder).length) return false;
    // outside a clean-up, only what's in a build's way
    const rubble = tidy.rubble(builder).filter((b) => tidy.on || keen || tidy.blocking.has(b));
    const found = plan(
        builder,
        pickGoals(builder, rubble, (b) => (tidy.blocking.has(b) ? 0 : 1.2)),
    );
    if (!found) return false;
    follow(builder, found, "pick");
    builder.job = { tidy: true };
    builder.fetching = found.goal.face;
    if (!tidy.on && Math.random() < 0.15) builder.say("tidyOne");
    return true;
}

// Off to lift a block off a build being taken apart, to stack it back on a pallet.
export function takeApart(builder) {
    const found = plan(
        builder,
        pickGoals(builder, builder.site.renewal.parts(), () => 0),
    );
    if (!found) return false;
    follow(builder, found, "pick");
    builder.job = { tidy: true };
    builder.fetching = found.goal.face;
    return true;
}

export function idle(builder) {
    builder.job = null;
    builder.fetching = null;
    builder.state = "rest";
    builder.stateTime = 0;
    builder.poll = POLL * Math.random();
    builder.rising = false;
    builder.life.begin();
}

// Spots to pick up a block for `build` from: loose blocks lying on the build's own ground
// come first (using them clears it), then blocks off a build being taken apart (used
// again), then the nearest by the way he'd walk.
function fetchGoals(builder, build) {
    const site = builder.site;
    const onSite = (b) => Math.hypot(b.x - build.x, b.z - build.z);
    return pickGoals(
        builder,
        site.blocks,
        (b) => 0.5 * onSite(b) - (onSite(b) < build.radius + 0.1 ? 3 : 0) - (site.isBuilt(b) ? 1 : 0),
    );
}

// Spots beside each of the nearest free blocks in `blocks` he could pick up, each costing
// `extra(block)` metres more than the walk.
export function pickGoals(builder, blocks, extra) {
    const site = builder.site;
    const near = blocks
        .filter((b) => site.isLoose(b, builder))
        .map((b) => ({ b, cost: Math.hypot(b.x - builder.x, b.z - builder.z) + extra(b) }))
        .sort((p, q) => p.cost - q.cost)
        .slice(0, PICKS);
    // the search wants no extra below 0
    const least = Math.min(0, ...near.map((p) => extra(p.b)));
    // one up on something can be reached from a step further out too
    return near.flatMap(({ b }) => [
        ...besides(b, b.hx, b.hz, GAP, extra(b) - least),
        ...(b.y > 0.3 ? besides(b, b.hx, b.hz, GAP + 0.2, extra(b) - least + 0.2) : []),
    ]);
}

// Nothing to do: his own doings (builder-life.js), with a look for work now and then.
export function rest(builder, seconds) {
    const life = builder.life;
    if (builder.rising) {
        if (life.rise(seconds)) {
            builder.rising = false;
            builder.state = "think";
        }
        return;
    }
    life.update(seconds);
    if (builder.state !== "rest" || life.busy) return;
    builder.poll -= seconds;
    if (builder.poll > 0) return;
    builder.poll = life.pollEvery;
    if (!life.napping && stepOut(builder, "rest")) return;
    const site = builder.site;
    const job = site.findJob(builder);
    const work =
        (job && plan(builder, fetchGoals(builder, job.build))) ||
        (site.tidy.on && site.tidy.rubble(builder).length) ||
        site.renewal.salvaging;
    if (!work) return;
    if (life.napping) {
        builder.site.nearestMate(builder, (b) => b.state !== "rest")?.chat("wakeUp", builder);
        builder.site.later(1.1, () => builder.say("wake"));
    }
    builder.rising = true;
}

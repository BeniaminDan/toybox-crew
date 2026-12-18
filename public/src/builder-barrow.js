import { HANDS, LOAD, LOAD_FROM } from "./barrow.js";
import { pickGoals } from "./builder-jobs.js";
import { follow, go, plan } from "./builder-walk.js";
import { ring } from "./walkways.js";
import { apart } from "./maths.js";

// Lending a hand with the barrow: while a mate loads it at a pile, others nearby bring it a
// block each instead of walking theirs to the build by hand. Bricklayers leave it to the rest.

const HELP_FROM = 5; // metres from the barrow a builder comes over to help load it
const BESIDE = 0.72; // metres from the barrow's middle he stands to put his block in

// Off to fetch a block for the barrow, if one's being loaded near him with room left in it.
export function helpLoad(builder) {
    const site = builder.site;
    const barrow = site.barrow;
    if (!barrow?.loading || barrow.user === builder || builder.style.trade === "bricklayer") return false;
    if (apart(builder, barrow) > HELP_FROM) return false;
    const coming = site.crew.filter((b) => b.toBarrow).length;
    if (barrow.load.length + coming + 1 >= LOAD) return false; // the one loading it fills the rest
    const near = site.blocks.filter((k) => apart(k, barrow) < LOAD_FROM && !barrow.keeps(k) && !site.isBuilt(k));
    const found = plan(
        builder,
        pickGoals(builder, near, () => 0),
    );
    if (!found) return false;
    follow(builder, found, "pick");
    builder.fetching = found.goal.face;
    builder.toBarrow = true;
    return true;
}

// With a block for the barrow: round to its side, or on to a build if it's gone.
export function toBarrow(builder) {
    const barrow = builder.site.barrow;
    if (barrow.loading && !barrow.full) {
        const spots = ring(barrow, BESIDE, barrow, 12);
        if (go(builder, spots, "tip", { face: barrow })) return true;
    }
    builder.toBarrow = false;
    return false;
}

// Puts his block in over the side.
export function tip(builder) {
    const barrow = builder.site.barrow;
    const block = builder.carrying;
    builder.gaze = barrow;
    if (block) {
        builder.carrying = null;
        builder.toBarrow = false;
        if (barrow.loading && !barrow.full && apart(builder, barrow) < BESIDE + 0.3) {
            barrow.add(block);
            if (Math.random() < 0.3) builder.say("loaded", barrow.user);
        } else {
            builder.carrying = block; // it left without him: the block goes to a build after all
            builder.state = "think";
            return;
        }
    }
    builder.crouch = 0.3 * Math.sin(Math.PI * Math.min(1, builder.stateTime / HANDS));
    if (builder.stateTime < HANDS) return;
    builder.crouch = 0;
    builder.state = "think";
}

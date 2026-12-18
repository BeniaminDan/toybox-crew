import { Body } from "./body.js";
import { ask, boostMate, brace, climb, down, lostHelper, stepBackFrom } from "./builder-boost.js";
import { dropSpare, holdBlock, holdOther, pick, place, unstack } from "./builder-carry.js";
import { wait } from "./builder-deliver.js";
import { chatWith, goCount, goWreck, shove, visitMate } from "./builder-errands.js";
import { placeHands } from "./builder-hands.js";
import { SIZE, look, standUp, syncBody, wearOff } from "./builder-body.js";
import { rest, think } from "./builder-jobs.js";
import { stow, takeLadder, takeLadderHome } from "./builder-ladder.js";
import { tip } from "./builder-barrow.js";
import { Life } from "./builder-life.js";
import {
    falling,
    goToss,
    held,
    letGo,
    onBonked,
    onBuildFell,
    onDropped,
    onGrabbed,
    onPoked,
    onRobbed,
    react,
    reacting,
    throwIt,
    trip,
} from "./builder-mishaps.js";
import { go, walk } from "./builder-walk.js";
import { LINES, fresh, named } from "./lines.js";
import { clamp, turnBetween } from "./maths.js";

// One little builder: what he's doing (his state), what he holds, and how he looks while he
// does it. The work of each state is in the builder-*.js files: walking, choosing jobs,
// carrying and laying blocks, delivering them, boosts, the ladder, errands and mishaps. The
// site tells him what happened through the methods here.

const TURN = 8; // radians per second he turns at, at most
export const ARMS_UP = 0.9; // metres: the highest he can hold a block's middle without jumping
const MOST_HOP = 0.32; // metres he can jump
export const REACH = ARMS_UP + MOST_HOP; // the highest block middle he can put on alone
export const BOOST = 0.84; // metres: his feet, standing on a mate's hat
export const LADDER_UP = 1.75; // metres: his feet, at the highest he climbs the ladder
export const ROOM = 0.36; // metres between two builders' middles

// What he does each frame in each state.
const ACTS = {
    think,
    walk,
    pick,
    unstack,
    place,
    wait,
    ask,
    climb,
    down,
    brace,
    ladder: takeLadder,
    stow,
    tip,
    chat: chatWith,
    shove,
    react: reacting,
    rest,
    trip,
    throw: throwIt,
    held,
    fall: falling,
};

export class Builder {
    lift = 0; // metres his feet are off the ground
    crouch = 0; // 0 standing, 1 squatting
    stride = 0; // walk cycle, radians
    walking = 0; // 0 still, 1 walking
    wobble = 0; // a springy sway after a poke or bump
    mood = "calm";
    gaze = null; // point he turns his head to
    blink = 0;
    hands = { left: { x: 0, y: 0, z: 0 }, right: { x: 0, y: 0, z: 0 } };
    pose = "rest"; // what his arms do when not holding anything
    holding = null; // a block in his hands that isn't for building (loading the barrow)
    pushing = false; // wheeling the barrow
    sit = 0; // 0 standing, 1 sat on the ground
    lie = 0; // 1 on his back, -1 flat on his face
    item = null; // what's in his hand while he rests: "mug", "sandwich", "clipboard", "camera"
    flash = 0; // seconds of camera flash left
    stars = 0; // seconds of dizzy stars left
    steam = 0; // seconds of angry steam left
    state = "think";
    job = null; // { build, index }: the slot he's fetching a block for
    stateTime = 0;
    wobbleSpeed = 0;
    blinkIn = 2; // seconds till he next blinks
    path = [];
    arrival = null; // { then, face }: what to do on arrival, and what to face
    fetching = null; // the block he's going to pick up
    toBarrow = false; // the block he's fetching is for the barrow, not a build
    pickedAt = 0; // when he picked up the block he's carrying
    pace = 1; // how fast he's walking, 0..1, held up behind a mate
    swept = 0; // times he's swept rubble off the slot he's waiting for
    carrying = null;
    spare = null; // a second block on top, for a strong one
    spareFrom = null; // its pose when he picked it up
    later = null; // that second block, set down by him while he lays the first
    downAt = null; // where it goes down
    from = null; // a block's pose when he started moving it
    slot = null;
    base = 0; // metres he stands above the ground: a mate's hat height while boosted
    spot = null; // where he stands to place, while a mate comes to boost him
    backSpot = null; // where he waits meanwhile
    helper = null; // the mate boosting him
    boosting = null; // the mate he's boosting
    ladder = null; // the ladder, while he carries it or holds its foot
    stowing = false; // taking the ladder back home
    visiting = null; // the mate he's checking on
    wrecking = null; // the old build he's off to push over
    shoved = false;
    saidFine = null; // the mate he last told he's fine
    fallSpeed = { x: 0, y: 0, z: 0 };
    glancing = null; // { at, mood, left }: a look that doesn't stop his work
    poll = 0; // seconds till he next looks for work
    afterLevel = 0; // how cross the crew was at the last knock, for what he says after
    saidAfter = true;
    retries = 0; // times he's walked after a slot that moved
    reactFor = 0; // seconds his reaction lasts
    rising = false; // getting up from a rest because there's work
    tripIn = Infinity; // metres of walking before he trips over his own feet
    tossing = false; // off to throw a block at you
    counting = false; // counting down to push a domino run
    goal = null; // where the walk ends, for a new plan if something gets in the way
    near = null; // where he'll put a carried block down
    recheck = 0;
    standAside = 0; // seconds left standing aside for a mate
    gaveWay = 0;
    store = null; // the pallet space he's tidying a block onto
    constructor(site, style, x, z) {
        this.site = site;
        this.style = style;
        this.name = style.name;
        this.skill = style.skill;
        this.laid = 0; // blocks he's laid
        this.x = x;
        this.z = z;
        this.yaw = Math.atan2(-x, -z);
        this.body = site.world.add(new Body({ size: SIZE, mass: 0, kind: "builder", x, y: SIZE[1] / 2, z }));
        this.body.owner = this;
        this.life = new Life(this);
        placeHands(this, null, 0, 0);
    }

    get target() {
        return this.fetching ?? this.later;
    }

    // How many blocks he has in his arms.
    get load() {
        return (this.carrying ? 1 : 0) + (this.spare ? 1 : 0);
    }

    // Where he's walking to, if anywhere.
    get heading() {
        return this.state === "walk" ? (this.path[this.path.length - 1] ?? this.goal) : null;
    }

    // Standing aside to let a mate past.
    get yielding() {
        return this.state === "walk" && this.standAside > 0;
    }

    // Walking and getting somewhere: not stopped for a mate, nor held up behind one.
    get moving() {
        return this.state === "walk" && this.standAside <= 0 && this.path.length > 0 && this.pace > 0.3;
    }

    // Busy in a way a mate shouldn't pull him away from.
    get busy() {
        return (
            !!this.carrying ||
            !!this.boosting ||
            !!this.ladder ||
            this.stowing ||
            !!this.visiting ||
            !!this.wrecking ||
            this.tossing ||
            ["react", "held", "fall", "climb", "down", "ask", "place", "trip", "throw"].includes(this.state)
        );
    }

    // Standing somewhere he mustn't be shoved from.
    get planted() {
        return (
            ["pick", "unstack", "place", "brace", "climb", "down", "ask", "held", "fall", "trip", "throw"].includes(
                this.state,
            ) || this.lift > 0.05
        );
    }

    // Helping a mate up: the two are allowed to stand in one spot.
    teamedWith(mate) {
        return this.boosting === mate || this.helper === mate;
    }

    // Says a line for moment `key`: his own words about half the time, else the crew's.
    say(key, mate, level) {
        let list = level === undefined ? LINES[key] : LINES[key][level];
        const own = this.style.lines?.[key];
        if (own && Math.random() < 0.5) list = own;
        this.site.say(this, named(fresh(list, this.site.recent), mate?.name, this.site.what));
    }

    // ---- what the site tells him ----

    // A build fell. `level` is how cross the crew is; `voice` is "lead" for the first to speak,
    // "echo" for a mate joining in, or nothing for a quiet reaction.
    buildFell(byYou, level, voice, mate) {
        return onBuildFell(this, byYou, level, voice, mate);
    }

    // A block hit him. Returns true if it hurt.
    bonked(speed) {
        return onBonked(this, speed);
    }

    // You tapped him.
    poked() {
        return onPoked(this);
    }

    // You picked him up.
    grabbed() {
        return onGrabbed(this);
    }

    // Moved while held, to a spot under the finger.
    dangle(x, y, z, seconds) {
        const s = Math.max(1 / 120, seconds);
        this.fallSpeed = { x: (x - this.x) / s, y: (y - this.lift) / s, z: (z - this.z) / s };
        this.x = x;
        this.z = z;
        this.lift = Math.max(0, y);
    }

    // Let go: he falls from where he is, keeping some of the fling.
    dropped() {
        return onDropped(this);
    }

    // The block in his hands was taken from him.
    robbed() {
        return onRobbed(this);
    }

    // Off to give `mate` a boost, if he can get to the spot under the slot. False if he can't.
    help(mate) {
        return boostMate(this, mate);
    }

    // A ladder lying about, or leaning on a build that's done with it: he takes it home.
    stowLadder(ladder) {
        return takeLadderHome(this, ladder);
    }

    // Where a mate asking for a boost wants his helper to stand.
    get boostSpot() {
        return this.state === "ask" ? this.spot : null;
    }

    // A mate needs the ground round `spot`: standing about there, he steps back out of the way.
    makeWay(spot) {
        return stepBackFrom(this, spot);
    }

    visit(mate) {
        return visitMate(this, mate);
    }

    // The site is full: he pushes an old build over to make room for a new one. Returns false
    // if he can't get to it.
    wreck(build) {
        return goWreck(this, build);
    }

    // A finished domino run: he stands behind the first domino, counts down and pushes.
    countdown(build) {
        return goCount(this, build);
    }

    // Cross enough to throw a block at you: he grabs the nearest one and lets fly.
    toss() {
        return goToss(this);
    }

    // Drops what he's doing for something worth it (a photo of a big build), if he's free.
    doNow(kind, at) {
        if (this.busy || (this.state === "rest" && this.life.busy)) return;
        letGo(this, false);
        this.state = "rest";
        this.stateTime = 0;
        this.life.begin(kind, at);
    }

    // Walks over to rest at the nearest of `spots` (a seat at tea, a spot for a nap) and faces
    // the spot's `face`, or `face`. Returns false if he can't get to any.
    stroll(spots, face) {
        return !!go(this, spots, "rest", { face });
    }

    // A look over at something, without stopping work.
    glance(at, mood, seconds = 1.6) {
        if (this.state === "held" || this.state === "fall") return;
        this.glancing = { at, mood, left: seconds };
    }

    // The build he just finished, or the whole crew's work.
    cheer(lines) {
        if (this.busy) return;
        react(this, 1.6, "happy", "cheer");
        if (lines) this.say(lines);
    }

    // Says a line without stopping.
    chat(key, mate) {
        this.say(key, mate);
    }

    // Says exact words (a chat with a mate).
    speak(words) {
        this.site.say(this, words);
    }

    // Taken off the site.
    leave() {
        letGo(this, false);
        this.site.world.remove(this.body);
    }

    // ---- every frame ----

    update(seconds) {
        this.stateTime += seconds;
        wearOff(this, seconds);
        if (this.helper && this.helper.boosting !== this) lostHelper(this);
        if (this.state !== "rest" && this.state !== "trip") standUp(this, seconds);
        const before = { x: this.x, z: this.z };
        ACTS[this.state]?.(this, seconds);
        if (this.spare && !this.carrying) dropSpare(this);
        this.walking += ((this.state === "walk" && !this.yielding ? 1 : 0) - this.walking) * Math.min(1, seconds * 10);
        look(this, seconds);
        if (this.carrying) holdBlock(this, seconds);
        else if (this.holding && this.state !== "rest") holdOther(this);
        const block = this.carrying ?? this.holding ?? (this.state === "pick" ? this.fetching : null);
        placeHands(this, block, seconds, this.stateTime);
        syncBody(this, seconds, before);
    }

    // Turns towards `yaw`, no faster than he can.
    turnTo(yaw, seconds) {
        const d = turnBetween(yaw, this.yaw);
        this.yaw += clamp(d, -TURN * seconds, TURN * seconds);
    }

    // A knock sets him wobbling, one way or the other.
    nudge(strength) {
        this.wobbleSpeed += strength * (Math.random() < 0.5 ? -1 : 1);
    }
}

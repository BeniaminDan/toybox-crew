import { letGo } from "./builder-mishaps.js";
import { go } from "./builder-walk.js";
import { LINES } from "./lines.js";
import { ring } from "./walkways.js";

// Small errands: checking on a mate who was thrown, pushing an old build over, and counting
// down to push a domino run.

const COUNT_BEATS = [0.4, 1.2, 2.0, 2.8]; // seconds: "Three", "Two", "One", "GO!"

// Goes to see a mate who was thrown, to check he's all right.
export function visitMate(builder, mate) {
    letGo(builder, false);
    builder.visiting = mate;
    if (go(builder, ring(mate, 0.48, mate, 12), "chat")) return;
    builder.visiting = null;
    builder.state = "think";
}

// The site is full: he pushes an old build over to make room for a new one. Returns false
// if he can't get to it.
export function goWreck(builder, build) {
    letGo(builder, false);
    builder.wrecking = build;
    builder.shoved = false;
    const top = build.top();
    // from the side that tips it away from everything else standing
    const others = builder.site.builds.filter((o) => o !== build && o.height);
    const aimed = (x, z) => {
        const l = Math.hypot(build.x - x, build.z - z) || 1;
        let risk = 0;
        for (const o of others) {
            const ox = o.x - build.x;
            const oz = o.z - build.z;
            const d = Math.hypot(ox, oz) || 1;
            const towards = ((build.x - x) * ox + (build.z - z) * oz) / (l * d);
            if (towards > 0.3) risk += (towards * 3) / Math.max(0.5, d - o.radius);
        }
        return risk;
    };
    if (go(builder, ring(top, build.radius + 0.2, top, 20, aimed), "shove")) return true;
    builder.wrecking = null;
    builder.state = "think";
    return false;
}

// A finished domino run: he stands behind the first domino, counts down and pushes.
export function goCount(builder, build) {
    const [first, second] = build.order ?? [];
    if (!first || !second) return false;
    letGo(builder, false);
    builder.wrecking = build;
    builder.shoved = false;
    builder.counting = true;
    const l = Math.hypot(second.x - first.x, second.z - first.z) || 1;
    const behind = {
        x: first.x - ((second.x - first.x) / l) * 0.42,
        z: first.z - ((second.z - first.z) / l) * 0.42,
    };
    if (go(builder, [behind, ...ring(first, 0.42, first, 12, () => 1)], "shove", { face: first })) return true;
    builder.wrecking = null;
    builder.counting = false;
    builder.state = "think";
    return false;
}

export function chatWith(builder) {
    const mate = builder.visiting;
    if (!mate) {
        builder.state = "think";
        return;
    }
    builder.mood = "worried";
    builder.gaze = mate;
    if (builder.stateTime > 1.1 && !mate.busy && mate.saidFine !== builder) {
        mate.saidFine = builder;
        mate.chat("fine");
    }
    if (builder.stateTime > 2) {
        builder.visiting = null;
        builder.state = "think";
    }
}

// Rolls up his sleeves, says something, and shoves.
export function shove(builder, seconds) {
    const build = builder.wrecking;
    const t = builder.stateTime;
    if (!build || !builder.site.builds.includes(build)) {
        builder.wrecking = null;
        builder.counting = false;
        builder.state = "think";
        return;
    }
    if (builder.counting) return count(builder, build, t, seconds);
    builder.mood = "happy";
    builder.gaze = build.top();
    builder.pose = t < 0.6 ? "point" : "jump";
    if (t < 0.6) return;
    if (!builder.shoved) {
        builder.shoved = true;
        builder.say("timber");
        builder.site.wrecks.shove(build, builder);
    }
    builder.lift = Math.max(0, Math.sin((t - 0.6) * 7)) * 0.12;
    if (t > 1.6) {
        builder.wrecking = null;
        builder.shoved = false;
        builder.lift = 0;
        builder.pose = "rest";
        builder.state = "think";
    }
}

// "Three... two... one... GO!" and a push on the first domino.
function count(builder, build, t, seconds) {
    const first = build.order?.[0] ?? build.top();
    builder.mood = "happy";
    builder.gaze = first;
    COUNT_BEATS.forEach((beat, k) => {
        if (t >= beat && t - seconds < beat) builder.speak(LINES.countdown[k]);
    });
    const push = COUNT_BEATS.at(-1);
    builder.pose = t < push ? (Math.floor(t / 0.8) % 2 ? "point" : "hips") : "cheer";
    builder.crouch = t > push - 0.3 && t < push ? 0.4 : 0;
    if (t >= push && !builder.shoved) {
        builder.shoved = true;
        builder.site.wrecks.topple(build, builder);
    }
    builder.lift = t > push ? Math.max(0, Math.sin((t - push) * 7)) * 0.1 : 0;
    if (t > push + 1.4) {
        builder.wrecking = null;
        builder.counting = false;
        builder.shoved = false;
        builder.lift = 0;
        builder.state = "think";
    }
}

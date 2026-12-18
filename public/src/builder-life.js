import { DOINGS, chooseDoing, lengthOf } from "./life.js";
import { ring } from "./walkways.js";
import { clamp, turnBetween } from "./maths.js";

// What a builder gets up to while there's no work for him: one doing after another (life.js),
// each somewhere sensible, with something in his hand and the odd line. He walks there
// himself; when work turns up he puts things away and stands up first.

const SETTLE = 2.4; // per second: sitting down, lying down, standing up
const QUIET = 0.4; // metres of room a sit or a nap wants round it
const NAP_POLL = 3; // seconds between looks for work while napping
const SIP_EVERY = 3.2; // seconds between sips of tea or bites of a sandwich
const ZZZ_EVERY = 5; // and between snores
const COMMITTED = new Set(["photo", "chat", "tea", "guide", "barrow"]); // doings he finishes before going back to work

export class Life {
    kind = null;
    #b;
    #t = 0;
    #left = 0;
    #last = null;
    #idle = 0;
    #at = null; // what the doing is about: a build, a mate, a seat
    #arrived = true;
    #said = false;
    #beat = 0; // seconds till the next sip, snore or look

    constructor(builder) {
        this.#b = builder;
    }

    // Doing something he'd rather finish before going back to work.
    get busy() {
        return COMMITTED.has(this.kind) && this.#t < this.#left;
    }

    // Free for a chat with a mate.
    get chatty() {
        return ["watch", "sit", "snack", "whistle", "tea", "clipboard"].includes(this.kind) && this.#arrived;
    }

    get napping() {
        return this.kind === "nap" && this.#b.lie > 0.5;
    }

    get pollEvery() {
        return this.kind === "nap" ? NAP_POLL : 0.5;
    }

    // Starts the next doing (or `kind`); `at` is what it's about, `seconds` how long it lasts.
    begin(kind = null, at = null, seconds = null) {
        const b = this.#b;
        const site = b.site;
        if (site.social.tea && !site.wrecks.toppling) kind = "tea";
        kind ??= chooseDoing({
            likes: b.style.likes,
            last: this.#last,
            idle: this.#idle,
            cross: site.temper.cross,
            built: site.builds.some((x) => x.height > 3),
            happy: site.temper.happy,
        });
        this.kind = kind;
        this.#last = kind;
        this.#t = 0;
        this.#left = seconds ?? lengthOf(kind);
        this.#said = false;
        this.#beat = 1 + Math.random() * 2;
        this.#at = at ?? this.#about(kind);
        const go = this.#where(kind);
        this.#arrived = !go || !b.stroll(go, this.#at?.top?.() ?? this.#at ?? site.viewer);
    }

    // Each frame while he's resting.
    update(seconds) {
        const b = this.#b;
        const tea = b.site.social.tea;
        if (!this.#arrived) {
            this.#arrived = true;
            this.#t = 0;
        }
        this.#t += seconds;
        this.#idle += seconds;
        const over = this.kind === "tea" ? !tea : this.#t > this.#left;
        // everyone stops to watch a domino run go over
        const watching = b.site.wrecks.toppling && this.kind !== "watch";
        if ((tea && this.kind !== "tea") || over || !this.kind || watching) {
            if (this.#settle(seconds, 0, 0)) this.begin(watching ? "watch" : null);
            return;
        }
        const doing = DOINGS[this.kind];
        const down = this.#settle(seconds, doing.sit ? 1 : 0, doing.lie ? 1 : 0);
        b.item = down ? (doing.item ?? null) : null;
        this.#beat -= seconds;
        this.#act(seconds);
    }

    // Puts things away and stands up. Returns true once he's on his feet.
    rise(seconds) {
        this.#idle = 0;
        const up = this.#settle(seconds * 1.5, 0, 0);
        if (up) this.kind = null;
        return up;
    }

    // Eases sitting and lying towards `sit` and `lie`. Returns true once there.
    #settle(seconds, sit, lie) {
        const b = this.#b;
        const k = SETTLE * seconds;
        // stand up before lying down, and sit up before standing
        const lieTo = b.sit > 0.05 && lie ? 0 : lie;
        const sitTo = b.lie > 0.05 ? 0 : sit;
        b.lie += clamp(lieTo - b.lie, -k, k);
        b.sit += clamp(sitTo - b.sit, -k, k);
        if (!sit && !lie) b.item = null;
        return Math.abs(b.sit - sit) < 0.01 && Math.abs(b.lie - lie) < 0.01;
    }

    // What a doing is about, if anything.
    #about(kind) {
        const site = this.#b.site;
        if (kind === "photo" || kind === "inspect") return site.nearestBuild(this.#b, (x) => x.height > 3);
        return null;
    }

    // Spots to go to for a doing (the nearest he can get to wins), or null to stay put.
    #where(kind) {
        const b = this.#b;
        const site = b.site;
        const at = this.#at;
        if (kind === "tea") return [site.social.seatFor(b)];
        if (kind === "guide" && at) return [1.3, 1.7].flatMap((away) => ring(at, away, at, 14));
        if (kind === "barrow") return at.start;
        if ((kind === "photo" || kind === "inspect") && at) {
            const top = at.top();
            return ring(at, at.radius + (kind === "photo" ? 0.55 : 0.2), top, 16);
        }
        if (kind === "sit" || kind === "snack" || kind === "nap") {
            const quiet = (p) => site.walkways.room(p.x, p.z) >= QUIET;
            if (quiet(b)) return null;
            return [0.4, 0.8, 1.2].flatMap((away) => ring(b, away, null, 12)).filter(quiet);
        }
        return null;
    }

    // Says one line for this doing, the first time it's called, `chance` of the time.
    #say(key, chance = 1) {
        if (this.#said) return;
        this.#said = true;
        if (Math.random() < chance) this.#b.chat(key);
    }

    #face(point, seconds, rate = 0.5) {
        const b = this.#b;
        if (!point) return;
        const want = Math.atan2(point.x - b.x, point.z - b.z);
        b.yaw += clamp(turnBetween(want, b.yaw), -6 * rate * seconds, 6 * rate * seconds);
    }

    // How each doing looks.
    #act(seconds) {
        const b = this.#b;
        const site = b.site;
        const t = this.#t;
        const viewer = site.viewer;
        const near = site.nearestBuild(b);
        b.lift = 0;
        b.crouch = 0;
        b.pose = "rest";
        b.mood = site.temper.cross >= 2 ? "watch" : "calm";
        switch (this.kind) {
            case "watch":
                b.mood = site.temper.cross >= 2 ? "watch" : "happy";
                this.#face(viewer, seconds, 0.25);
                b.gaze = Math.sin(t * 0.7 + b.x * 3) > 0 || !near ? viewer : near.top();
                if (near?.done && site.mayChat()) b.chat("proud");
                break;
            case "sit":
            case "snack":
            case "tea":
                this.#sitAbout(t);
                break;
            case "nap":
                b.mood = "sleep";
                b.gaze = null;
                b.pose = "belly";
                if (this.#beat < 0 && b.lie > 0.9) {
                    this.#beat = ZZZ_EVERY + Math.random() * 3;
                    b.chat("nap");
                }
                break;
            case "stretch":
                b.pose = t < this.#left * 0.8 ? "cheer" : "rest";
                b.mood = "happy";
                b.gaze = { x: b.x, y: 3, z: b.z };
                if (t > 0.4) this.#say("stretch", 0.5);
                break;
            case "wave":
                this.#face(viewer, seconds, 1);
                b.gaze = viewer;
                b.pose = "wave";
                b.mood = "happy";
                if (t > 0.3) this.#say("wave", 0.3);
                break;
            case "whistle":
                b.mood = "calm";
                b.gaze = near ? near.top() : viewer;
                b.lift = Math.max(0, Math.sin(t * 5)) * 0.02;
                if (t > 0.5) this.#say("whistle");
                break;
            case "dance":
                b.mood = "happy";
                b.gaze = viewer;
                b.pose = Math.floor(t * 2.5) % 2 ? "cheer" : "jump";
                b.lift = Math.abs(Math.sin(t * 7.8)) * 0.07;
                b.yaw += Math.sin(t * 3.9) * seconds * 2.5;
                if (t > 0.3) this.#say("dance");
                break;
            case "clipboard": {
                const up = Math.sin(t * 0.9) > 0.55;
                b.pose = "read";
                b.mood = up ? "busy" : "calm";
                b.gaze = up && near ? near.top() : { x: b.hands.right.x, y: b.hands.right.y - 0.1, z: b.hands.right.z };
                if (t > 1.5) this.#say("clipboard");
                break;
            }
            case "barrow": {
                // one leg of a barrow run at a time: he walks it, then the next step
                const run = this.#at;
                const next = run.update(b, seconds);
                if (next === "done") this.#left = 0;
                else if (next && !b.stroll(next, null)) {
                    const instead = run.stuck(b);
                    if (instead && b.stroll(instead, null)) break;
                    run.stop(b);
                    this.#left = 0;
                }
                break;
            }
            case "guide": {
                // waving the delivery in: beckon, then point where it should stop
                const v = site.yard.delivery;
                const at = { x: v.x, y: v.y + 0.5, z: v.z };
                this.#face(at, seconds, 1);
                b.gaze = at;
                b.pose = v.state === "stopped" || Math.floor(t * 1.5) % 2 ? "point" : "wave";
                b.mood = "busy";
                if (t > 1.2) this.#say("guide", 0.8);
                break;
            }
            case "photo": {
                const at = this.#at?.top();
                this.#face(at, seconds, 1);
                b.gaze = at;
                b.pose = t > 0.6 ? "photo" : "rest";
                b.mood = t > 1.6 ? "happy" : "busy";
                if (t > 0.3) this.#say("photo");
                if (t > 1.5 && t - seconds <= 1.5) {
                    b.flash = 0.25;
                    site.sound?.click();
                }
                break;
            }
            case "inspect": {
                const at = this.#at;
                this.#face(at, seconds, 1);
                b.gaze = at ? { x: at.x, y: 0.15 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.2)), z: at.z } : viewer;
                b.pose = "chin";
                b.mood = "watch";
                b.crouch = 0.15;
                if (t > 1.6) this.#say("inspect");
                break;
            }
            case "guard":
                this.#face(viewer, seconds, 1);
                b.gaze = viewer;
                b.pose = "guard";
                b.mood = "watch";
                if (t > 0.4) this.#say("guard", 0.5);
                break;
            case "chat": {
                const mate = this.#at;
                this.#face(mate, seconds, 1);
                b.gaze = mate;
                b.mood = "happy";
                b.pose = Math.sin(t * 1.3 + b.x) > 0.6 ? "hips" : "rest";
                break;
            }
        }
    }

    // Sat down with a mug or a sandwich: a sip or a bite now and then, looking about.
    #sitAbout(t) {
        const b = this.#b;
        const tea = this.kind === "tea";
        b.mood = "calm";
        b.pose = this.#beat < 0 ? "sip" : "hold";
        if (this.#beat < -1.2) {
            this.#beat = SIP_EVERY + Math.random() * 2;
            if (Math.random() < 0.25) b.chat(this.kind === "snack" ? "snack" : "sip");
        }
        if (tea) {
            const seat = b.site.social.tea;
            b.gaze = { x: seat.x, y: 0.3, z: seat.z };
        } else {
            b.gaze = Math.sin(t * 0.5 + b.z * 2) > 0 ? b.site.viewer : null;
        }
    }
}

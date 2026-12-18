import { Renderer } from "./renderer.js";
import { makeShapes } from "./shapes.js";
import { Camera } from "./camera.js";
import { Site } from "./site.js";
import { Gestures } from "./gestures.js";
import { Bubbles } from "./speech.js";
import { Confetti } from "./confetti.js";
import { TowerSound } from "./sound.js";
import { drawScene } from "./scene.js";
import { PLACES } from "./places.js";
import { vec } from "./vec.js";
import { doingOf } from "./crew-board.js";
import { makeBar } from "./toy-bar.js";
import { Ask } from "./ask.js";

const POKE = 1.5; // kg m/s: how hard a tap shoves a block
const MOST_THROW = 7; // metres per second a let-go block may fly at
const KEY_STEP = 40; // pixels the view moves for each press of an arrow key
const SNAP_SPEED = 2.5; // metres per second: a block let go slower than this may be put in place for you
const KEEP_CLEAR = { top: 64, bottom: 96 }; // screen pixels for the corner buttons and the bar

// Whoever asked for less motion gets no flung camera spin.
const calm = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// The page side of the toy: draws the site, turns touches into pokes, grabs and throws, and
// plays the sounds. Everything that happens on the site itself is site.js.
export class TowerToy {
    #renderer;
    #shapes;
    #canvas;
    #held = null; // { kind: "block" | "builder", plane, grip, hit, body, builder }
    #pending = null;
    #bubbles;
    #confetti = new Confetti();
    #ghost = null; // { build, slot }: where the block you hold would go
    #doingIn = 0;
    #doing = "";

    constructor(host, canvas) {
        this.#canvas = canvas;
        this.canvas = canvas;
        this.#renderer = new Renderer(canvas);
        this.#shapes = makeShapes(this.#renderer);
        this.camera = new Camera(vec(0, 0.6, 0), 2.5);
        this.#bubbles = new Bubbles(host, this.camera, KEEP_CLEAR);
        this.sound = new TowerSound();
        this.bar = makeBar(this, host);
        this.sound.on = this.bar.get("sound") === true; // it starts making noise at the first tap
        this.ask = new Ask(host);
        this.start();
        addEventListener("keydown", (e) => this.#key(e));
        new Gestures(canvas, {
            press: (x, y) => this.#press(x, y),
            hold: (x, y, s) => this.#hold(x, y, s),
            drop: (x, y, tapped) => this.#drop(x, y, tapped),
            tap: () => this.sound.wake(),
            grab: () => this.camera.hold(),
            turn: (dx, dy, s) => this.camera.drag(dx, dy, s),
            pan: (dx, dy) => this.camera.pan(dx, dy),
            release: (still) => this.camera.release(still || calm()),
            zoom: (k) => this.camera.zoomBy(k),
            hover: (x, y) => this.#hover(x, y),
        });
    }

    // A fresh site at the place picked in the bar, with the crew size picked there.
    start() {
        this.#bubbles.removeAll();
        const name = PLACES[this.bar.get("place")] ? this.bar.get("place") : "site";
        this.placeName = name;
        this.place = PLACES[name];
        this.ask.close();
        const { frame, plot, room, view } = this.place;
        this.camera.half = frame;
        this.camera.bounds = room;
        this.camera.furthest = frame / (plot + 0.8);
        this.site = new Site(name, this.bar.get("crew"), this.camera.eye);
        this.camera.start(view, this.site.builds[0] ?? { x: 0, z: 0 });
        this.site.sound = this.sound;
        this.site.onSay = (builder, words) => this.#say(builder, words);
        this.site.onEvent = (what, build) => {
            if (what === "done") this.#confetti.burst(build.top(), build.plan.big ? 90 : 26);
        };
        this.#confetti.pieces = [];
        this.#held = null;
    }

    // Moving to another place starts over there, so it asks first. Until then the bar keeps
    // showing the place they're at.
    change(place) {
        const now = this.placeName;
        if (place === now || !PLACES[place]) return;
        this.bar.set("place", now);
        this.ask.show(
            `Move to the ${PLACES[place].name.toLowerCase()}?`,
            "The crew packs up and starts again there. Everything built here goes.",
            {
                yesLabel: "Move",
                noLabel: "Stay here",
                yes: () => {
                    this.placeName = place; // first, as setting the bar calls change() again
                    this.bar.set("place", place);
                    this.start();
                },
            },
        );
    }

    askToRestart() {
        this.ask.show("Start over?", "Everything built so far goes, and the crew starts again with full pallets.", {
            yesLabel: "Start over",
            noLabel: "Keep building",
            yes: () => this.start(),
        });
    }

    setCrew(size) {
        const { left } = this.site.setCrew(size);
        for (const b of left) this.#bubbles.remove(b);
    }

    // The arrow keys move the camera about.
    #key(e) {
        const step = KEY_STEP * (e.shiftKey ? 3 : 1);
        const move = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
        if (!move || e.altKey || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        this.camera.pan(...move);
    }

    resize(width, height) {
        this.camera.resize(width, height, KEEP_CLEAR.top, KEEP_CLEAR.bottom);
    }

    frame(seconds) {
        const site = this.site;
        site.viewer = this.camera.eye;
        site.update(seconds);
        this.camera.follow(site.busiest(), seconds);
        this.camera.update(seconds);
        const view = { width: this.#canvas.width, height: this.#canvas.height, matrix: this.camera.matrix };
        drawScene(this.#renderer, this.#shapes, view, {
            place: site.place,
            blocks: site.blocks,
            crew: site.crew,
            props: site.props,
            time: site.time,
            builds: site.builds,
            confetti: this.#confetti.pieces,
            ghost: this.#ghost?.slot ?? null,
        });
        this.#bubbles.update(seconds);
        this.#confetti.update(seconds);
        this.#doingIn -= seconds;
        if (this.#doingIn <= 0) {
            this.#doingIn = 0.25;
            this.#showDoing();
        }
    }

    // What the crew is up to, in a word or two, in the bar: the biggest build going and how far
    // along it is.
    #showDoing() {
        const site = this.site;
        let text = "";
        if (site.social.tea) text = "Tea break";
        else if (site.wrecks.toppling) text = "Domino run";
        else if (site.tidy.on) text = "Clean-up";
        else {
            const going = site.builds.filter((b) => !b.done && !b.wrecked && b.height > 0);
            const main = going.sort((a, b) => b.plan.blocks.length - a.plan.blocks.length)[0];
            if (main) text = `${main.label} ${main.height}/${main.plan.blocks.length}`;
        }
        if (text !== this.#doing) this.bar.set("doing", (this.#doing = text));
        this.bar.set(
            "board",
            site.crew.map((b) => ({
                name: b.name,
                trade: b.style.trade,
                vest: b.style.vest,
                strength: b.style.strength,
                speed: b.style.speed,
                skill: b.skill,
                doing: doingOf(b),
            })),
        );
    }

    #say(builder, words) {
        this.#bubbles.say(builder, words);
        this.sound.voice(words, builder.style.pitch);
    }

    // ---- touching things ----

    #press(x, y) {
        this.sound.wake();
        const ray = this.camera.ray(x, y);
        const hit = this.site.world.cast(ray.from, ray.along, (b) => b.kind === "block" || b.kind === "builder");
        if (!hit) return false;
        // drags move things on an upright sheet facing the camera, through the point pressed
        const f = this.camera.forward;
        const l = Math.hypot(f.x, f.z) || 1;
        const plane = { x: hit.x, y: hit.y, z: hit.z, nx: f.x / l, ny: 0, nz: f.z / l };
        this.site.temper.touch();
        if (hit.body.kind === "builder") {
            const builder = hit.body.owner;
            this.#held = { kind: "builder", plane, grip: hit.y - builder.lift, hit, builder };
            return true;
        }
        const body = hit.body;
        const local = body.toLocal(hit.x, hit.y, hit.z, { x: 0, y: 0, z: 0 });
        this.#held = { kind: "block", plane, body, hit, moved: false };
        this.#pending = { body, lx: local.x, ly: local.y, lz: local.z, tx: hit.x, ty: hit.y, tz: hit.z };
        return true;
    }

    #onPlane(x, y) {
        const { plane } = this.#held;
        const ray = this.camera.ray(x, y);
        const d = ray.along.x * plane.nx + ray.along.z * plane.nz;
        if (Math.abs(d) < 1e-4) return null;
        const t = ((plane.x - ray.from.x) * plane.nx + (plane.z - ray.from.z) * plane.nz) / d;
        return { x: ray.from.x + ray.along.x * t, y: ray.from.y + ray.along.y * t, z: ray.from.z + ray.along.z * t };
    }

    #hold(x, y, seconds) {
        const held = this.#held;
        if (!held) return;
        const p = this.#onPlane(x, y);
        if (!p) return;
        this.site.temper.touch();
        if (held.kind === "builder") {
            if (held.builder.state !== "held") this.site.temper.lifted(held.builder);
            held.builder.dangle(p.x, p.y - held.grip, p.z, seconds);
            return;
        }
        if (!held.moved) {
            held.moved = true;
            if (held.body.held) this.site.temper.snatched(held.body);
            this.site.world.grab = this.#pending;
            this.site.world.wakeIsland(held.body);
        }
        const g = this.site.world.grab;
        if (g) {
            g.tx = p.x;
            g.ty = Math.max(0.03, p.y);
            g.tz = p.z;
        }
        this.#ghost = this.site.snaps.slotNear(this.camera.ray(x, y));
    }

    #drop(x, y, tapped) {
        const held = this.#held;
        const ghost = this.#ghost;
        this.#held = null;
        this.#ghost = null;
        this.site.world.grab = null;
        if (!held) return;
        this.site.temper.touch();
        if (held.kind === "builder") {
            if (tapped) held.builder.poked();
            else held.builder.dropped();
            return;
        }
        const b = held.body;
        if (tapped) {
            if (b.held) return; // in a builder's hands: a tap does nothing
            const ray = this.camera.ray(x, y);
            const k = POKE * b.mass;
            this.site.world.poke(
                b,
                held.hit.x,
                held.hit.y,
                held.hit.z,
                ray.along.x * k,
                Math.max(0.15, ray.along.y) * k * 0.5,
                ray.along.z * k,
            );
            return;
        }
        const speed = Math.hypot(b.vx, b.vy, b.vz);
        if (ghost && held.moved && speed < SNAP_SPEED && this.site.snaps.offer(b, ghost)) return;
        if (speed > MOST_THROW) {
            b.vx *= MOST_THROW / speed;
            b.vy *= MOST_THROW / speed;
            b.vz *= MOST_THROW / speed;
        }
    }

    #hover(x, y) {
        if (x === null) return;
        const ray = this.camera.ray(x, y);
        const hit = this.site.world.cast(ray.from, ray.along, (b) => b.kind === "block" || b.kind === "builder");
        this.#canvas.style.cursor = hit ? "grab" : "";
    }
}

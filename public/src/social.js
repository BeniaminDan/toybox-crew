import { nextChat } from "./talk.js";
import { named } from "./lines.js";

// The crew being people, not just builders: a tea break now and then, sat in a ring with mugs,
// and little chats between builders standing about with nothing to do.

const TEA_EVERY = [140, 210]; // seconds between tea breaks, shortest and longest
const TEA_LONG = 22; // seconds a tea break lasts
const SEAT = 0.42; // metres from the middle of the ring to each seat
const CHAT_GAP = [7, 14]; // seconds between chats
const LINE_GAP = 2.1; // seconds between the lines of one chat
const NEAR = 1.7; // metres: close enough to chat

const between = ([low, high]) => low + Math.random() * (high - low);

export class Social {
    tea = null; // { x, z, until }: a tea break going on
    #site;
    #teaAt = between(TEA_EVERY);
    #chatAt = between(CHAT_GAP);
    #talking = new Map(); // builder -> seconds his chat goes on till
    #recent = [];

    constructor(site) {
        this.#site = site;
    }

    get foreman() {
        const crew = this.#site.crew;
        return crew.find((b) => b.style.trade === "foreman") ?? crew[0];
    }

    talking(builder) {
        return (this.#talking.get(builder) ?? -1) > this.#site.time;
    }

    update() {
        const site = this.#site;
        if (!this.tea && site.time > this.#teaAt) this.#startTea();
        if (this.tea && site.time > this.tea.until) this.#endTea();
        if (site.time > this.#chatAt) {
            this.#chatAt = site.time + between(CHAT_GAP) * (this.tea ? 0.4 : 1);
            this.#maybeChat();
        }
    }

    // Where `builder` sits for tea: his own seat round the ring, facing the middle.
    seatFor(builder) {
        const { x, z } = this.tea;
        const crew = this.#site.crew;
        const i = crew.indexOf(builder);
        const a = (i / crew.length) * Math.PI * 2 + 0.4;
        return { x: x + Math.sin(a) * SEAT, z: z + Math.cos(a) * SEAT, face: { x, y: 0.4, z } };
    }

    // You called a tea break: it starts now, even with one builder or a cross crew.
    callTea() {
        if (!this.tea) this.#startTea(true);
    }

    #startTea(called = false) {
        const site = this.#site;
        this.#teaAt = site.time + between(TEA_EVERY);
        if (site.wrecks.toppling || (!called && (site.crew.length < 2 || site.temper.cross > 0))) return;
        // at the hut (or the mug, or the tree) if nothing's left lying there
        const [x, z] = site.place.tea;
        const spot = site.ground.isOpen(x, z, SEAT + 0.25) ? { x, z } : site.ground.openGround(SEAT + 0.25);
        if (!spot) return;
        this.tea = { ...spot, until: site.time + TEA_LONG };
        this.foreman.chat("teaBreak");
    }

    #endTea() {
        this.tea = null;
        this.#teaAt = this.#site.time + between(TEA_EVERY);
        this.foreman.chat("backToWork");
    }

    // Two builders with nothing to do and near each other have a little chat.
    #maybeChat() {
        const site = this.#site;
        const idle = site.crew.filter((b) => b.state === "rest" && b.life.chatty && !this.talking(b));
        for (const a of idle) {
            const b = idle.find((o) => o !== a && Math.hypot(o.x - a.x, o.z - a.z) < NEAR);
            if (b) return this.#chat(a, b);
        }
    }

    #chat(a, b) {
        const site = this.#site;
        const lines = nextChat(this.#recent);
        const long = lines.length * LINE_GAP + 1;
        this.#talking.set(a, site.time + long);
        this.#talking.set(b, site.time + long);
        if (!this.tea) {
            a.life.begin("chat", b);
            b.life.begin("chat", a);
        }
        lines.forEach((line, i) => {
            const [speaker, other] = i % 2 ? [b, a] : [a, b];
            site.later(0.3 + i * LINE_GAP, () => {
                if (!site.crew.includes(speaker) || speaker.state !== "rest") return;
                speaker.speak(named(line, other.name));
                other.glance(speaker, "happy", LINE_GAP);
            });
        });
    }
}

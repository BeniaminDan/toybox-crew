// What a builder gets up to when there's nothing to build: a list of small doings, each with
// how long it lasts, and a choice that leans on what he likes (crew.js). Pure, so tests can
// check the choices.

// Each doing: seconds it lasts (shortest, longest), what he holds, and whether he sits or lies.
export const DOINGS = {
    watch: { last: [3, 6] },
    sit: { last: [6, 10], sit: true, item: "mug" },
    snack: { last: [7, 11], sit: true, item: "sandwich" },
    nap: { last: [10, 16], lie: true },
    stretch: { last: [2, 2.6] },
    wave: { last: [2.2, 3] },
    whistle: { last: [3, 4] },
    dance: { last: [3, 4.5] },
    clipboard: { last: [4, 7], item: "clipboard" },
    photo: { last: [2.6, 3.2], item: "camera" },
    inspect: { last: [3, 4] },
    guard: { last: [4, 6] },
    guide: { last: [6, 8] },
    barrow: { last: [40, 40] }, // a leg of a barrow run, at most
    chat: { last: [6, 6] },
    tea: { last: [999, 999], sit: true, item: "mug" },
};

const BASE = { watch: 3, sit: 1, wave: 0.4, whistle: 0.6, stretch: 0.6 };

// The next doing for `builder`: `idle` is how long he's had nothing to do, `cross` how cross the
// crew is, `built` whether anything stands to look at, `happy` whether the crew just finished.
export function chooseDoing({ likes = {}, last, idle, cross, built, happy }, random = Math.random) {
    if (cross >= 3) return "guard";
    const weights = { ...BASE };
    for (const [kind, w] of Object.entries(likes)) weights[kind] = (weights[kind] ?? 0) + w;
    if (idle < 15) delete weights.nap;
    if (!built) {
        delete weights.photo;
        delete weights.inspect;
    }
    if (!happy) weights.dance = (weights.dance ?? 0) * 0.2;
    delete weights[last];
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    let r = random() * total;
    for (const [kind, w] of Object.entries(weights)) {
        r -= w;
        if (r <= 0) return kind;
    }
    return "watch";
}

export const lengthOf = (kind, random = Math.random) => {
    const [low, high] = DOINGS[kind].last;
    return low + (high - low) * random();
};

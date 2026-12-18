// What the crew can build. Each plan lists its blocks: where (across and deep, in metres from
// the middle), which layer, whether the block is turned a quarter (or by `turn` radians), and
// whether it stands on end like a domino. Blocks are 0.36 across, 0.18 high and 0.2 deep.
// Blocks go on layer by layer, so a big build rises evenly with the whole crew on it.

const STEP = 0.372; // a block's width plus a hair, so blocks side by side don't rub
const HALF = STEP / 2;
const DEEP = 0.21; // a block's depth plus a hair
const PAIR = 0.105; // metres from the middle to each block of a crossed pair
const INNER = 0.5; // metres: a domino spiral no tighter, or a domino falls past the next one

const column = (x, z, from, count, quarter = false) =>
    Array.from({ length: count }, (_, i) => ({ x, z, layer: from + i, quarter }));

// Pairs that cross each layer, like a log cabin: a square chimney `layers` high.
const crossed = (x, z, layers) =>
    Array.from({ length: layers * 2 }, (_, i) => {
        const layer = Math.floor(i / 2);
        const side = i % 2 ? 1 : -1;
        const across = layer % 2 === 1;
        return { x: x + (across ? side * PAIR : 0), z: z + (across ? 0 : side * PAIR), layer, quarter: across };
    });

// A row of blocks along x, `count` long, centred on x.
const row = (x, z, layer, count) =>
    Array.from({ length: count }, (_, i) => ({ x: x + (i - (count - 1) / 2) * STEP, z, layer }));

// The same along z, with every block turned a quarter.
const rowDeep = (x, z, layer, count) =>
    Array.from({ length: count }, (_, i) => ({ x, z: z + (i - (count - 1) / 2) * STEP, layer, quarter: true }));

// A solid block of rows: `across` blocks by `deep` blocks.
const slab = (x, z, layer, across, deep) =>
    Array.from({ length: deep }, (_, j) => row(x, z + (j - (deep - 1) / 2) * DEEP, layer, across)).flat();

function castle() {
    const wall = 0.68; // from the middle to each wall
    const corner = 0.8; // and to each corner tower
    const blocks = [];
    for (const k of [-1, 1]) {
        for (const layer of [0, 1]) {
            blocks.push(...row(0, k * wall, layer, 3), ...rowDeep(k * wall, 0, layer, 3));
        }
        // battlements: the outer blocks only, one layer up
        blocks.push(...row(0, k * wall, 2, 3).filter((_, i) => i !== 1));
        blocks.push(...rowDeep(k * wall, 0, 2, 3).filter((_, i) => i !== 1));
        for (const j of [-1, 1]) blocks.push(...crossed(k * corner, j * corner, 5));
    }
    return blocks;
}

function bigPyramid() {
    const blocks = [];
    const sizes = [
        [4, 5],
        [3, 4],
        [2, 3],
        [1, 2],
    ];
    sizes.forEach(([across, deep], layer) => blocks.push(...slab(0, 0, layer, across, deep)));
    blocks.push({ x: 0, z: 0, layer: 4, quarter: true });
    return blocks;
}

function aqueduct() {
    const gap = 0.44; // pillar to pillar, so each lintel rests on two
    const pillars = [-2, -1, 0, 1, 2].map((k) => k * gap);
    const blocks = pillars.flatMap((x) => column(x, 0, 0, 3, true));
    for (let i = 0; i < pillars.length - 1; i++) blocks.push({ x: (pillars[i] + pillars[i + 1]) / 2, z: 0, layer: 3 });
    for (const x of pillars.slice(1, -1)) blocks.push({ x, z: 0, layer: 4 });
    return blocks;
}

// A fort: four walls round a yard with a gate in the front one (open to the sky, so the crew
// can walk in and out), battlements, a tower at each corner and a keep in the middle.
function fortress() {
    const span = 6; // blocks along each wall
    const half = (span * STEP) / 2;
    const corner = half + 0.27; // to each corner tower's middle
    const wall = corner - 0.12; // to each wall
    const gate = (b) => b.z > 0 && Math.abs(b.x) < STEP; // the front wall's middle two
    const blocks = [];
    for (let layer = 0; layer < 5; layer++) {
        const top = layer === 4;
        for (const k of [-1, 1]) {
            const walls = [...row(0, k * wall, layer, span), ...rowDeep(k * wall, 0, layer, span)];
            // battlements: every other block on the top layer
            blocks.push(...walls.filter((b, i) => !gate(b) && (!top || i % 2 === 0)));
        }
    }
    for (const k of [-1, 1]) for (const j of [-1, 1]) blocks.push(...crossed(k * corner, j * corner, 9));
    blocks.push(...crossed(0, 0, 7));
    return blocks;
}

// A stepped pyramid: five solid steps, each a little smaller, and a cap.
function stepPyramid() {
    const steps = [
        [6, 9],
        [5, 7],
        [4, 5],
        [3, 3],
        [2, 1],
    ];
    const blocks = steps.flatMap(([across, deep], layer) => slab(0, 0, layer, across, deep));
    blocks.push({ x: 0, z: 0, layer: steps.length, quarter: true });
    return blocks;
}

// `count` blocks in a ring `radius` from the middle on `layer`, each turned along the ring,
// starting `shift` of a block round. `keep(angle)` leaves gaps.
function ring(radius, count, layer, shift = 0, keep = () => true) {
    const blocks = [];
    for (let i = 0; i < count; i++) {
        const a = ((i + shift) / count) * Math.PI * 2;
        if (!keep(a)) continue;
        blocks.push({
            x: Math.cos(a) * radius,
            z: Math.sin(a) * radius,
            layer,
            turn: Math.atan2(-Math.cos(a), -Math.sin(a)),
        });
    }
    return blocks;
}

// A round tower laid like brickwork, each ring half a block round from the one below, with a
// crown on top. The top half takes a leg-up or the ladder, the very top only the ladder.
function lighthouse() {
    const blocks = [];
    for (let layer = 0; layer < 14; layer++) blocks.push(...ring(0.78, 11, layer, layer % 2 ? 0.5 : 0));
    blocks.push(...ring(0.78, 11, 14, 0.5).filter((_, i) => i % 2 === 0));
    return blocks;
}

// A tall square tower of four chimneys side by side, leaning on each other all the way up.
// Only the ladder gets them to the top.
function clockTower() {
    const apart = 0.21; // metres from the middle to each chimney: a hair more than half of one
    return [-1, 1].flatMap((k) => [-1, 1].flatMap((j) => crossed(k * apart, j * apart, 15)));
}

// A round arena: a high outer wall and a low inner ring of seats, with four ways in.
function arena() {
    const ways = (a) => Math.min(...[0, 1, 2, 3].map((k) => Math.abs(Math.sin(a - (k * Math.PI) / 2)))) > 0.3;
    const blocks = [];
    for (let layer = 0; layer < 6; layer++) blocks.push(...ring(1.7, 24, layer, 0.5, ways));
    blocks.push(...ring(1.7, 24, 6, 0.5, ways).filter((_, i) => i % 2 === 0));
    for (let layer = 0; layer < 3; layer++) blocks.push(...ring(1.25, 16, layer, 0.5, ways));
    return blocks;
}

// Dominoes stood on end in a spiral that winds inwards, ready to be knocked over in one go.
// `run` is each one's place in the chain, from the outside in; the rings are further apart
// than a domino is tall, so a falling one never lands on the ring inside it.
function dominoes() {
    const blocks = [];
    const gap = 0.3; // metres between dominoes along the run
    const outer = 1.15; // metres from the middle to the first domino
    const closer = 0.075; // metres the spiral comes in per radian
    let a = 0;
    for (let run = 0; outer - closer * a > INNER; run++) {
        const r = outer - closer * a;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        // the way the run goes here: round, and a little in
        const heading = Math.atan2(Math.cos(a) * r - Math.sin(a) * closer, -Math.sin(a) * r - Math.cos(a) * closer);
        blocks.push({ x, z, layer: 0, turn: -heading, upright: true, run });
        a += gap / r;
    }
    return blocks;
}

export const PLANS = {
    tower: { label: "Tower", blocks: column(0, 0, 0, 7) },
    wall: {
        label: "Wall",
        // laid a whole row at a time, each block right on the one below
        blocks: [0, 1, 2].flatMap((layer) => row(0, 0, layer, 3)),
    },
    pyramid: {
        label: "Pyramid",
        blocks: [
            ...row(0, 0, 0, 3),
            ...row(0, 0, 1, 2),
            { x: 0, z: 0, layer: 2 },
            { x: 0, z: 0, layer: 3, quarter: true },
        ],
    },
    bridge: {
        label: "Bridge",
        blocks: [
            ...column(-0.2, 0, 0, 3, true),
            ...column(0.2, 0, 0, 3, true),
            { x: 0, z: 0, layer: 3 },
            { x: 0, z: 0, layer: 4, quarter: true },
        ],
    },
    stairs: {
        label: "Stairs",
        blocks: [
            ...row(0, 0, 0, 3),
            { x: 0, z: 0, layer: 1 },
            { x: STEP, z: 0, layer: 1 },
            { x: STEP, z: 0, layer: 2 },
        ],
    },
    tall: { label: "Tall tower", blocks: column(0, 0, 0, 9) },
    // each block a little turned on the one below
    twisty: { label: "Twisty tower", blocks: column(0, 0, 0, 10).map((b) => ({ ...b, turn: b.layer * 0.2 })) },
    chimney: { label: "Chimney", blocks: crossed(0, 0, 8) },
    castle: { label: "Castle", blocks: castle(), big: true },
    bigPyramid: { label: "Great pyramid", blocks: bigPyramid(), big: true },
    skyscraper: { label: "Skyscraper", blocks: crossed(0, 0, 11), big: true },
    twinTowers: { label: "Twin towers", blocks: [...crossed(-0.55, 0, 14), ...crossed(0.55, 0, 14)], big: true },
    aqueduct: { label: "Aqueduct", blocks: aqueduct(), big: true },
    dominoes: { label: "Domino run", blocks: dominoes(), big: true, topple: true },
    // the huge ones: a hundred blocks and more, the whole crew on them for a good while
    fortress: { label: "Fortress", blocks: fortress(), big: true, huge: true },
    stepPyramid: { label: "Step pyramid", blocks: stepPyramid(), big: true, huge: true },
    lighthouse: { label: "Lighthouse", blocks: lighthouse(), big: true, huge: true },
    clockTower: { label: "Clock tower", blocks: clockTower(), big: true, huge: true },
    arena: { label: "Arena", blocks: arena(), big: true, huge: true },
};

// Layer by layer, so supports always come first, and middles before edges so a builder never
// has to reach over a block to put one behind it.
const fromMiddle = (b) => Math.hypot(b.x, b.z);
for (const plan of Object.values(PLANS)) plan.blocks.sort((a, b) => a.layer - b.layer || fromMiddle(a) - fromMiddle(b));

// The blocks under each block of a plan: those one layer down that it rests on.
export function supportsOf(plan) {
    return plan.blocks.map((b) =>
        plan.blocks
            .map((other, i) => ({ other, i }))
            .filter(({ other }) => other.layer === b.layer - 1 && Math.hypot(other.x - b.x, other.z - b.z) < HALF * 1.6)
            .map(({ i }) => i),
    );
}

// How far the plan reaches from its middle, in metres, for finding room to build it.
export const planRadius = (plan) => Math.max(...plan.blocks.map((b) => Math.hypot(b.x, b.z))) + 0.25;

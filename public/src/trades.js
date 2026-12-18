// Who does what on site, the way a real crew splits the work. Each builder has a trade and
// three stats from 1 to 5: strength (how much he carries, and how much a load slows him),
// speed (how fast he walks) and skill (how quick and neat he lays a block, and how keen he is
// on the high ones). An apprentice gets better with every block he lays.

export const TRADES = {
    foreman: { name: "Foreman", does: "Runs the site" },
    bricklayer: { name: "Bricklayer", does: "Lays the blocks" },
    labourer: { name: "Labourer", does: "Fetches, carries, tidies" },
    apprentice: { name: "Apprentice", does: "Learning the trade" },
};

export const CARRY_TWO = 4; // strength it takes to carry two blocks at once
const LEARN = 0.06; // skill an apprentice gains with each block he lays
const LEARNED = 3.5; // as good as an apprentice gets

// How fast he walks, as a share of the usual pace: quicker for a fast one, and slowed by what
// he's carrying unless he's strong. `load` is how many blocks, `heavy` for stone.
export function pace({ speed, strength }, load = 0, heavy = false) {
    const legs = 0.7 + 0.1 * speed;
    if (!load) return legs;
    const weight = load * (heavy ? 1.6 : 1);
    return legs * Math.min(1, 1.05 - weight * (0.16 - 0.025 * strength));
}

// How much longer than usual laying a block takes him.
export function layTime(skill) {
    return 1.3 - 0.1 * skill;
}

// How crooked he lays one: 1 is the crew's usual.
export function care(skill) {
    return (6 - skill) * 0.4;
}

// An apprentice's skill after laying `laid` blocks.
export function learnt(start, laid) {
    return Math.min(LEARNED, start + laid * LEARN);
}

// Metres further a builder counts himself from a job that isn't his trade's, so the right one
// usually gets it: labourers push the barrow and wave the deliveries in, strong ones give the
// leg-ups.
const SUITS = {
    barrow: { labourer: 0, apprentice: 1.5, foreman: 4, bricklayer: 5 },
    guide: { labourer: 0, apprentice: 0.5, foreman: 1.5, bricklayer: 4 },
    ladder: { labourer: 0, apprentice: 0.5, foreman: 2, bricklayer: 2 },
    wreck: { labourer: 0, foreman: 1, apprentice: 2, bricklayer: 3 },
};

export function misfit(style, task) {
    if (task === "boost") return (5 - style.strength) * 0.5;
    return SUITS[task]?.[style.trade] ?? 0;
}

// Metres added to a block's slot when he weighs up which to fetch for: bricklayers are keen,
// the skilled ones on the high slots, an apprentice keeps low and the foreman leaves the work
// to the crew when he can.
export function jobCost(style, skill, high) {
    const trade = style.trade;
    let cost = trade === "bricklayer" ? -0.5 : trade === "foreman" ? 0.8 : 0;
    if (high) cost += skill >= 4 ? -0.4 : trade === "apprentice" ? 1.5 : 0.6;
    return cost;
}

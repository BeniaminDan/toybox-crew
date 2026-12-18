import { PLANS } from "./plans.js";

// Which build comes next. Every plan comes round once per round, shuffled, with big and huge
// projects between the small ones, so the crew never builds the same few things over and over.
// Pure, so tests can deal a few rounds.

const NEEDS_TWO = new Set(["tall", "chimney", "skyscraper", "twisty", "twinTowers"]); // too high for one builder alone

export class Deck {
    #bag = [];
    #random;

    constructor(random = Math.random) {
        this.#random = random;
    }

    // The plans worth trying next, best first: `going` are names already being built, `crew`
    // how many builders there are, and `bigOk` and `hugeOk` whether a big or a huge project may
    // start now (one of each at a time).
    choices({ going = new Set(), crew = 3, bigOk = true, hugeOk = true } = {}) {
        const fits = ({ big, huge }) => (huge ? hugeOk : big ? bigOk : true);
        const ok = (name) => !going.has(name) && (crew >= 2 || !NEEDS_TWO.has(name)) && fits(PLANS[name]);
        if (this.#bag.filter(ok).length < 3) this.#bag.push(...this.#round());
        return this.#bag.filter(ok);
    }

    // Puts `name` back at the end of the bag, for when there's no room for it yet.
    skip(name) {
        this.take(name);
        this.#bag.push(name);
    }

    // Takes `name` out of the bag once it's been started.
    take(name) {
        const i = this.#bag.indexOf(name);
        if (i >= 0) this.#bag.splice(i, 1);
    }

    // A round: one small, one big, one small, one huge, and so on, so there's nearly always
    // something big going up with little ones beside it.
    #round() {
        const names = Object.keys(PLANS);
        const small = this.#shuffle(names.filter((n) => !PLANS[n].big));
        const big = this.#shuffle(names.filter((n) => PLANS[n].big && !PLANS[n].huge));
        const huge = this.#shuffle(names.filter((n) => PLANS[n].huge));
        const round = [];
        while (small.length || big.length || huge.length) {
            round.push(...small.splice(0, 1), ...big.splice(0, 1), ...small.splice(0, 1), ...huge.splice(0, 1));
        }
        return round;
    }

    #shuffle(list) {
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(this.#random() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
    }
}

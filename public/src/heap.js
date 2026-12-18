// A smallest-first queue of whole-number keys by cost: the walking map's search keeps its
// squares in one. Grows if it has to.
export class Heap {
    size = 0;

    constructor(most) {
        this.keys = new Int32Array(most);
        this.costs = new Float64Array(most);
    }

    clear() {
        this.size = 0;
    }

    push(key, cost) {
        if (this.size >= this.keys.length) this.#grow();
        let i = this.size++;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (this.costs[parent] <= cost) break;
            this.keys[i] = this.keys[parent];
            this.costs[i] = this.costs[parent];
            i = parent;
        }
        this.keys[i] = key;
        this.costs[i] = cost;
    }

    pop() {
        const top = this.keys[0];
        const key = this.keys[--this.size];
        const cost = this.costs[this.size];
        let i = 0;
        for (;;) {
            let child = 2 * i + 1;
            if (child >= this.size) break;
            if (child + 1 < this.size && this.costs[child + 1] < this.costs[child]) child++;
            if (this.costs[child] >= cost) break;
            this.keys[i] = this.keys[child];
            this.costs[i] = this.costs[child];
            i = child;
        }
        this.keys[i] = key;
        this.costs[i] = cost;
        return top;
    }

    #grow() {
        const keys = new Int32Array(this.keys.length * 2);
        const costs = new Float64Array(this.keys.length * 2);
        keys.set(this.keys);
        costs.set(this.costs);
        this.keys = keys;
        this.costs = costs;
    }
}

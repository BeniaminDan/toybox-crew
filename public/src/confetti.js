// Confetti over a finished build: a puff that flutters down and lies on the ground a while.

const MOST = 240; // pieces at once
const COLOURS = ["#f78154", "#f2c14e", "#5d9cec", "#4d9078", "#b4436c", "#fff7ea"];

export class Confetti {
    pieces = [];

    // A puff of confetti over a finished build.
    burst(at, count) {
        for (let i = 0; i < count && this.pieces.length < MOST; i++) {
            const a = Math.random() * Math.PI * 2;
            const out = 0.4 + Math.random() * 1.2;
            this.pieces.push({
                x: at.x,
                y: at.y + 0.15,
                z: at.z,
                vx: Math.cos(a) * out,
                vy: 1.6 + Math.random() * 2,
                vz: Math.sin(a) * out,
                spin: Math.random() * 6,
                turn: (Math.random() - 0.5) * 14,
                colour: COLOURS[i % COLOURS.length],
                left: 3.5 + Math.random() * 2,
            });
        }
    }

    // Confetti flutters down: falls slowly, drifts, spins, then lies on the ground a while.
    update(seconds) {
        for (const c of this.pieces) {
            c.left -= seconds;
            if (c.y <= 0.004) continue;
            c.vy = Math.max(c.vy - 5 * seconds, -0.9);
            c.vx *= 1 - seconds * 1.5;
            c.vz *= 1 - seconds * 1.5;
            c.x += (c.vx + Math.sin(c.spin * 2) * 0.15) * seconds;
            c.y = Math.max(0.004, c.y + c.vy * seconds);
            c.z += c.vz * seconds;
            c.spin += c.turn * seconds;
        }
        this.pieces = this.pieces.filter((c) => c.left > 0);
    }
}

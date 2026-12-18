import { speak } from "./voice.js";
import { tone, hiss, makeNoise } from "./synth.js";

const MOST_VOICES = 16; // sounds playing at once; more are skipped so a big crash stays clear

// How each kind of block sounds when it hits something: a pitched knock plus a short click.
const KNOCKS = {
    crate: { pitch: 210, click: 1500, ring: 0.06, type: "triangle" }, // hollow wood
    toy: { pitch: 520, click: 2600, ring: 0.05, type: "triangle" }, // painted, brighter
    stone: { pitch: 120, click: 900, ring: 0.09, type: "sine" }, // heavy and dull
};

// Every sound in the toy, made on the fly so no two knocks sound quite alike. Nothing plays
// until sound is switched on and the page has had a tap.
export class TowerSound {
    #audio = null;
    #out = null;
    #noise = null;
    #playing = 0;
    on = true;

    set(on) {
        this.on = on;
        if (on) this.#ready();
    }

    wake() {
        this.#ready();
    }

    #ready() {
        if (!this.on) return null;
        try {
            if (!this.#audio) {
                const audio = new AudioContext();
                const limiter = audio.createDynamicsCompressor();
                limiter.threshold.value = -10;
                limiter.ratio.value = 12;
                const master = audio.createGain();
                master.gain.value = 0.8;
                master.connect(limiter).connect(audio.destination);
                this.#audio = audio;
                this.#out = master;
                this.#noise = makeNoise(audio);
            }
            if (this.#audio.state === "suspended") this.#audio.resume();
            return this.#audio;
        } catch {
            return null;
        }
    }

    // Starts one sound if there's room: `make` gets the context, a gain to plug into and the
    // start time, and returns how long it lasts.
    #play(make) {
        const audio = this.on && this.#audio;
        if (!audio || audio.state !== "running" || this.#playing >= MOST_VOICES) return;
        const at = audio.currentTime + 0.005;
        const gain = audio.createGain();
        gain.connect(this.#out);
        this.#playing++;
        let length = 0.3;
        try {
            length = make(audio, gain, at) ?? 0.3;
        } catch {
            // a sound that fails is just a quiet moment
        }
        setTimeout(
            () => {
                this.#playing--;
                gain.disconnect();
            },
            (length + 0.1) * 1000,
        );
    }

    // A block hitting something at `speed` metres per second.
    knock(kind, speed, ground) {
        const k = Math.min(1, speed / 4);
        const sound = KNOCKS[kind] ?? KNOCKS.crate;
        this.#play((audio, out, at) => {
            const pitch = sound.pitch * (0.85 + Math.random() * 0.3) * (ground ? 0.8 : 1);
            tone(audio, out, at, {
                type: sound.type,
                from: pitch * 1.4,
                to: pitch,
                length: sound.ring + 0.05 * k,
                volume: 0.08 + 0.3 * k,
            });
            hiss(audio, out, at, this.#noise, {
                from: sound.click * (ground ? 0.6 : 1),
                q: 2,
                length: 0.03 + 0.03 * k,
                volume: 0.1 + 0.3 * k,
            });
            return 0.2;
        });
    }

    // A block set on the tower: a neat "tok", a step higher for each block.
    place(height) {
        this.#play((audio, out, at) => {
            const pitch = 330 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14][Math.min(8, height - 1)] / 12);
            tone(audio, out, at, { type: "triangle", from: pitch * 1.5, to: pitch, length: 0.12, volume: 0.18 });
            hiss(audio, out, at, this.#noise, { from: 1800, q: 3, length: 0.03, volume: 0.12 });
            return 0.15;
        });
    }

    pick() {
        this.#play((audio, out, at) => {
            tone(audio, out, at, { from: 240, to: 360, length: 0.09, volume: 0.06, type: "triangle" });
            return 0.1;
        });
    }

    cheer() {
        this.#play((audio, out, at) => {
            [523, 659, 784, 1047].forEach((f, i) =>
                tone(audio, out, at + i * 0.09, {
                    type: "triangle",
                    from: f,
                    length: 0.18 + (i === 3 ? 0.25 : 0),
                    volume: 0.09,
                }),
            );
            return 0.7;
        });
    }

    land() {
        this.#play((audio, out, at) => {
            tone(audio, out, at, { from: 150, to: 60, length: 0.2, volume: 0.3 });
            hiss(audio, out, at, this.#noise, { filter: "lowpass", from: 1200, to: 200, length: 0.15, volume: 0.2 });
            return 0.25;
        });
    }

    // A new block plopping onto the pallet.
    pop() {
        this.#play((audio, out, at) => {
            tone(audio, out, at, { from: 500, to: 900, length: 0.08, volume: 0.08, type: "triangle" });
            return 0.1;
        });
    }

    // A camera's shutter: a click and a little whirr.
    click() {
        this.#play((audio, out, at) => {
            hiss(audio, out, at, this.#noise, { from: 3500, q: 1.5, length: 0.025, volume: 0.25 });
            hiss(audio, out, at + 0.05, this.#noise, { from: 2200, q: 2, length: 0.03, volume: 0.18 });
            tone(audio, out, at + 0.1, { type: "triangle", from: 1200, to: 1700, length: 0.12, volume: 0.03 });
            return 0.25;
        });
    }

    // A builder's babble, at his own pitch.
    voice(text, pitch) {
        this.#play((audio, out, at) => speak(audio, out, at, text, pitch));
    }
}

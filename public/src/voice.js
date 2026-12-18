import { QUIET } from "./synth.js";

// A builder's babble for a line of words: one little hummed sound per syllable, at his own
// `pitch`, rising for questions and louder for shouting. Returns how long it lasts.
export function speak(audio, out, at, text, pitch) {
    const words = text.replace(/[^a-z!?. ]/gi, "").trim();
    const syllables = Math.max(1, Math.min(9, Math.round(words.replace(/[^aeiouy]/gi, "").length * 0.8)));
    const asking = text.trim().endsWith("?");
    const shouting = text.includes("!") || text === text.toUpperCase();
    const gap = 0.09;
    const volume = shouting ? 0.11 : 0.075;
    for (let i = 0; i < syllables; i++) {
        const t = at + i * gap;
        const last = i === syllables - 1;
        let note = pitch * (0.85 + Math.random() * 0.35);
        if (last) note *= asking ? 1.35 : 0.85;
        syllable(audio, out, t, note, gap * 0.85, volume);
    }
    return syllables * gap + 0.1;
}

function syllable(audio, out, at, pitch, length, volume) {
    const osc = audio.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitch, at);
    osc.frequency.exponentialRampToValueAtTime(pitch * (0.9 + Math.random() * 0.25), at + length);
    const shape = audio.createBiquadFilter();
    shape.type = "bandpass";
    shape.frequency.value = 700 + Math.random() * 900;
    shape.Q.value = 0.8;
    const env = audio.createGain();
    env.gain.setValueAtTime(QUIET, at);
    env.gain.exponentialRampToValueAtTime(volume, at + 0.012);
    env.gain.exponentialRampToValueAtTime(QUIET, at + length);
    osc.connect(shape).connect(env).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
}

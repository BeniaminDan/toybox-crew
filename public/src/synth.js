// The two building blocks every sound is made of: a tone that slides between two pitches, and
// a burst of filtered noise. Both fade in and out so nothing clicks.
export const QUIET = 0.0001; // ramps end here, never at 0, which Web Audio can't ramp to

export function tone(audio, out, at, { type = "sine", from, to = from, length, volume, attack = 0.004 }) {
    const osc = audio.createOscillator();
    const env = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
    env.gain.setValueAtTime(QUIET, at);
    env.gain.exponentialRampToValueAtTime(volume, at + attack);
    env.gain.exponentialRampToValueAtTime(QUIET, at + length);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
}

export function hiss(
    audio,
    out,
    at,
    noise,
    { filter = "bandpass", from, to = from, q = 1, length, volume, attack = 0.002 },
) {
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.playbackRate.value = 0.8 + Math.random() * 0.4;
    const shape = audio.createBiquadFilter();
    shape.type = filter;
    shape.Q.value = q;
    shape.frequency.setValueAtTime(from, at);
    if (to !== from) shape.frequency.exponentialRampToValueAtTime(to, at + length);
    const env = audio.createGain();
    env.gain.setValueAtTime(QUIET, at);
    env.gain.exponentialRampToValueAtTime(volume, at + attack);
    env.gain.exponentialRampToValueAtTime(QUIET, at + length);
    source.connect(shape).connect(env).connect(out);
    source.start(at, Math.random() * 1.5);
    source.stop(at + length + 0.02);
}

export function makeNoise(audio) {
    const length = audio.sampleRate * 2;
    const buffer = audio.createBuffer(1, length, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
}

import { TowerToy } from "./toy.js";
import { RATIO, lowerRatio } from "./canvas.js";

const SLOW = 1 / 45; // seconds: frames slower than this on average mean the screen is too sharp to keep up
const canvas = document.getElementById("site");
let toy = null;
try {
    toy = new TowerToy(document.body, canvas);
} catch (error) {
    console.error(error);
    document.body.classList.add("no-3d");
}

// Keeps the canvas as sharp as the screen, and tells the toy its new size.
function fit() {
    canvas.width = Math.round(innerWidth * RATIO);
    canvas.height = Math.round(innerHeight * RATIO);
    toy.resize(innerWidth, innerHeight);
}

// Watches how long frames take and lowers sharpness a little when a phone can't keep up.
const pace = { frames: 0, time: 0 };
function watch(seconds) {
    if (document.hidden) return;
    pace.frames++;
    pace.time += seconds;
    if (pace.frames < 120) return;
    if (pace.time / pace.frames > SLOW && lowerRatio()) fit();
    pace.frames = 0;
    pace.time = 0;
}

let last = performance.now();
function frame(now) {
    requestAnimationFrame(frame); // first, so one bad frame can't stop the toy
    const raw = (now - last) / 1000;
    const seconds = Math.min(0.05, Math.max(0, raw)); // a long pause doesn't make everything jump
    last = now;
    if (raw > 0 && raw < 0.25) watch(raw);
    try {
        toy.frame(seconds);
    } catch (error) {
        console.error(error);
    }
}

if (toy) {
    addEventListener("resize", fit);
    fit();
    requestAnimationFrame(frame);
}

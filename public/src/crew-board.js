import { TRADES } from "./trades.js";
import { MOST_CREW } from "./crew.js";

const STYLESHEET = new URL("../controls.css", import.meta.url);
const STATS = [
    ["strength", "Strength"],
    ["speed", "Speed"],
    ["skill", "Skill"],
];

// The crew board in the Crew menu: who's on site, their trade, their stats as five pips and
// what each is up to. The toy sets it as a list of { name, trade, vest, strength, speed,
// skill, doing }.
export function crewBoard() {
    const board = document.createElement("div");
    board.className = "crew-board";
    board.style.setProperty("--most", MOST_CREW); // its size in the menu is set by the biggest crew
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = STYLESHEET;
    const list = document.createElement("ul");
    board.append(link, list);
    let shown = "";
    return {
        el: board,
        show(crew) {
            const rows = Array.isArray(crew) ? crew : [];
            const key = JSON.stringify(rows.map((b) => [b.name, Math.floor(b.skill * 2)]));
            if (key !== shown) {
                shown = key;
                list.replaceChildren(...rows.map(row));
            }
            // only the words change every look
            rows.forEach((b, i) => {
                const doing = list.children[i]?.querySelector(".crew-doing");
                if (doing && doing.textContent !== b.doing) doing.textContent = b.doing;
            });
        },
    };
}

function row(b) {
    const item = document.createElement("li");
    const top = document.createElement("p");
    top.className = "crew-top";
    const dot = document.createElement("span");
    dot.className = "crew-dot";
    dot.style.background = b.vest;
    const name = document.createElement("b");
    name.textContent = b.name;
    const trade = document.createElement("span");
    trade.className = "crew-trade";
    trade.textContent = TRADES[b.trade]?.name ?? "";
    top.append(dot, name, trade);
    const stats = document.createElement("p");
    stats.className = "crew-stats";
    for (const [key, label] of STATS) stats.append(pips(label, b[key]));
    const doing = document.createElement("p");
    doing.className = "crew-doing";
    doing.textContent = b.doing;
    item.append(top, stats, doing);
    return item;
}

// A stat as five pips, half-filled for an apprentice halfway to the next.
function pips(label, value) {
    const stat = document.createElement("span");
    stat.className = "crew-stat";
    stat.setAttribute("aria-label", `${label} ${Math.floor(value)} of 5`);
    const word = document.createElement("span");
    word.textContent = label;
    stat.append(word);
    for (let i = 1; i <= 5; i++) {
        const pip = document.createElement("i");
        if (value >= i) pip.className = "on";
        else if (value >= i - 0.5) pip.className = "half";
        stat.append(pip);
    }
    return stat;
}

const RESTING = {
    watch: "Watching",
    sit: "Sitting down",
    snack: "Having a snack",
    nap: "Napping",
    stretch: "Stretching",
    wave: "Waving",
    whistle: "Whistling",
    dance: "Dancing",
    clipboard: "Checking the plans",
    photo: "Taking a photo",
    inspect: "Checking the work",
    guard: "Keeping an eye out",
    guide: "Waving the delivery in",
    barrow: "Pushing the barrow",
    chat: "Having a chat",
    tea: "Tea",
};
const STATES = {
    place: "Laying a block",
    wait: "Waiting his turn",
    ask: "Asking for a leg-up",
    climb: "Going up",
    down: "Coming down",
    brace: "Giving a leg-up",
    ladder: "Fetching the ladder",
    stow: "Putting the ladder away",
    shove: "Pushing a build over",
    react: "Cross with you",
    trip: "Tripped",
    tip: "Loading the barrow",
    throw: "Throwing one back",
    held: "Being carried off!",
    fall: "Falling!",
    unstack: "Setting one down",
};

// What builder `b` is up to, in a few words.
export function doingOf(b) {
    if (b.state === "rest" || b.life.kind === "barrow" || b.life.kind === "guide") {
        return RESTING[b.life.kind] ?? "Taking a break";
    }
    if (STATES[b.state]) return STATES[b.state];
    const build = b.job?.build;
    if (b.job?.tidy) return b.carrying ? "Tidying up" : "Clearing rubble";
    if (!build) return b.carrying ? "Carrying a block" : "Thinking";
    const what = build.label.toLowerCase();
    if (b.load === 2) return `Carrying two to the ${what}`;
    return b.carrying ? `Carrying one to the ${what}` : `Fetching for the ${what}`;
}

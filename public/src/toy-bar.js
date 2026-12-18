import { createToybar, registerControl } from "../vendor/toybar/index.js";
import { menuHeading } from "./menu-heading.js";
import { crewBoard } from "./crew-board.js";
import { PLACES, PLACE_NAMES } from "./places.js";
import { MOST_CREW } from "./crew.js";

registerControl("heading", menuHeading);
registerControl("crew-board", crewBoard);

const HELP = [
    "A little crew builds whatever the foreman picks next: towers, walls, a castle, a great pyramid, a clock tower, a lighthouse, a domino run they count down and knock over.",
    "Tap a block or a builder to poke it. Drag one to pick it up and throw it. They notice, and they get cross. Keep it up and someone throws one back.",
    "Or help: hold a block over where it goes, a white outline shows, and let go. They like that.",
    "Each builder has a trade: the foreman runs the site, bricklayers lay the blocks, labourers fetch, carry and tidy, and the apprentice learns as he goes. The Crew menu shows who's who.",
    "High up, one builder stands on a mate's hat. When the ground gets messy the crew stops and tidies up, like on a real site.",
    "Blocks come by lorry, toy truck or balloon, and someone waves it in. Tea, a delivery and a clean-up can be called from the bar.",
    "Drag the ground to turn round. Move across the site with two fingers, a right-drag or the arrow keys. Pinch or scroll to get closer.",
];

// The toolbar: where they build, how many builders, a few things to call, and what's going on.
export function makeBar(toy, host) {
    const bar = createToybar(host, {
        name: "Crew",
        hint: "Poke a **block**, drag to look round",
        help: HELP,
        backdrop: toy.canvas,
        remember: true,
        readAddress: true,
        soundOn: true,
        tone: "light",
        system: ["home", "sound", "help", "fullscreen", "share"],
        items: [
            {
                type: "menu",
                label: "Place",
                items: [
                    { type: "heading", label: "Where they build" },
                    {
                        type: "choice",
                        id: "place",
                        value: "site",
                        options: PLACE_NAMES.map((value) => ({ value, label: PLACES[value].name })),
                    },
                    { type: "action", id: "restart", label: "Start over" },
                ],
            },
            {
                type: "menu",
                label: "Crew",
                items: [
                    { type: "heading", label: "How many" },
                    { type: "stepper", id: "crew", label: "Builders", value: 4, min: 1, max: MOST_CREW },
                    { type: "heading", label: "Who's on site" },
                    { type: "crew-board", id: "board", value: [], remember: false },
                ],
            },
            { type: "sep" },
            { type: "action", id: "tea", label: "Tea", key: "t" },
            { type: "action", id: "delivery", label: "Delivery", key: "d" },
            { type: "action", id: "tidy", label: "Clean up", key: "c" },
            { type: "sep" },
            { type: "readout", id: "doing", value: "", variant: "tag", remember: false },
        ],
    });
    bar.on("place", (place) => toy.change(place));
    bar.on("restart", () => toy.askToRestart());
    bar.on("crew", (size) => toy.setCrew(size));
    bar.on("tea", () => toy.site.social.callTea());
    bar.on("delivery", () => toy.site.yard.order(true));
    bar.on("tidy", () => toy.site.tidy.call());
    bar.on("sound", (on) => toy.sound.set(on));
    return bar;
}

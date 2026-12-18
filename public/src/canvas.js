// How many canvas pixels per screen pixel. Starts as sharp as the screen allows (up to 2) and
// can be lowered when a phone struggles to keep up.
export let RATIO = Math.min(2, globalThis.devicePixelRatio || 1);

export function lowerRatio() {
    if (RATIO <= 1) return false;
    RATIO = Math.max(1, RATIO - 0.25);
    return true;
}

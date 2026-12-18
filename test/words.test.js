import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { LINES, named, fresh } from "../public/src/lines.js";
import { CREW } from "../public/src/crew.js";
import { nextChat } from "../public/src/talk.js";
import { seeded } from "../public/src/random.js";

const SOURCE = new URL("../public/src/", import.meta.url);
const code = readdirSync(SOURCE)
    .filter((f) => f.endsWith(".js"))
    .map((f) => readFileSync(new URL(f, SOURCE), "utf8"))
    .join("\n");

test("every moment a builder speaks up for has lines", () => {
    const asked = [...code.matchAll(/\.(?:say|chat)\("(\w+)"/g)].map((m) => m[1]);
    assert.ok(asked.length > 40);
    for (const key of asked) assert.ok(LINES[key], `no lines for "${key}"`);
});

test("a builder's own lines are for moments the crew has lines for", () => {
    for (const b of CREW) for (const key of Object.keys(b.lines ?? {})) assert.ok(LINES[key], `${b.name}: ${key}`);
});

test("lines that get crosser have one set per level", () => {
    for (const key of ["knocked", "echoed", "after"]) assert.equal(LINES[key].length, 5, key);
});

test("a mate's name and the project fill in", () => {
    assert.equal(named("Nice one, {name}!", "Pip"), "Nice one, Pip!");
    assert.equal(named("Next up: {what}!", "", "the castle"), "Next up: the castle!");
});

test("a line said lately isn't said again while there's another", () => {
    const recent = [];
    const random = seeded(1);
    const said = new Set();
    for (let i = 0; i < LINES.done.length; i++) said.add(fresh(LINES.done, recent, random));
    assert.equal(said.size, LINES.done.length);
});

test("chats don't repeat until half of them have been had", () => {
    const recent = [];
    const random = seeded(4);
    const seen = [];
    for (let i = 0; i < 10; i++) seen.push(nextChat(recent, random));
    assert.equal(new Set(seen).size, seen.length);
});

test("every builder has a name, a trade and stats from 1 to 5", () => {
    const names = new Set();
    for (const b of CREW) {
        assert.ok(!names.has(b.name), b.name);
        names.add(b.name);
        assert.ok(["foreman", "bricklayer", "labourer", "apprentice"].includes(b.trade), b.name);
        for (const stat of ["strength", "speed", "skill"]) assert.ok(b[stat] >= 1 && b[stat] <= 5, `${b.name} ${stat}`);
    }
    assert.equal(CREW.filter((b) => b.trade === "foreman").length, 1);
});

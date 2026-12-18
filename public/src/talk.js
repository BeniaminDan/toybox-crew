// Little chats between two builders: on a tea break, or when two are standing about. Lines
// take turns, first speaker first. "{name}" is the other one's name.

const CHATS = [
    ["Nice weather for it.", "Is it, though?"],
    ["Who keeps poking us?", "Don't look up.", "...I looked up."],
    ["How many blocks today?", "All of them."],
    ["Is it lunch yet?", "It's always lunch for you, {name}."],
    ["Did you hear a click?", "That was my knee."],
    ["I had a dream about blocks.", "Again?", "They were SO square."],
    ["Do blocks have feelings?", "Don't make it weird, {name}."],
    ["Measure twice...", "...place once!"],
    ["I think the big hand is watching.", "Wave. Just wave."],
    ["Is my hat on straight?", "Perfectly.", "Liar."],
    ["Who stacked that one crooked?", "...Pip?", "HEY."],
    ["Tea or coffee?", "Tea. Always tea."],
    ["One day: a tower to the moon.", "We'd need more blocks.", "LOTS more."],
    ["You okay, {name}?", "Just thinking about bricks.", "Same."],
    ["Why are blocks always square?", "Round ones roll away."],
    ["Did you see me jump earlier?", "Very graceful.", "Thank you."],
    ["I named that block Gary.", "Which one?", "...They all look like Gary."],
    ["Knock knock.", "Who's there?", "Block.", "Block who?", "Block party!"],
    ["What's the plan, boss?", "Up. We build up."],
    ["My back hurts.", "Lift with your knees, {name}!"],
    ["If it falls again...", "It won't.", "...If it does, though."],
    ["What if the giant helps us?", "Then we say thank you.", "Politely."],
    ["Best day ever.", "You say that every day.", "Every day is the best day."],
    ["Pass the biscuits.", "Gone.", "...{name}!"],
    ["Ever wonder what's off the edge?", "Nope.", "Me neither."],
    ["Do you think we're tiny?", "Everyone else is just big."],
    ["Bet you can't stack eleven.", "Bet I can.", "Bet you can't."],
    ["Hard hats on?", "Hard hats on!"],
];

// Picks a chat nobody had lately, from `recent` (indexes), and remembers it.
export function nextChat(recent, random = Math.random) {
    let i = Math.floor(random() * CHATS.length);
    for (let k = 0; k < CHATS.length && recent.includes(i); k++) i = (i + 1) % CHATS.length;
    recent.push(i);
    if (recent.length > CHATS.length / 2) recent.shift();
    return CHATS[i];
}

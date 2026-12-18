// What the builders say. Each moment has a handful of lines so they rarely repeat themselves.
// "{name}" is filled in with a mate's name.

export const LINES = {
    // the first few times you knock a build down, getting crosser each time
    knocked: [
        ["Oh.", "Huh.", "Oh no.", "Well then."],
        ["Hey!", "Hey, I was using that!", "Was that you?", "Excuse me?"],
        ["Seriously?", "Again?!", "Really?", "Oh, come on."],
        ["I'm watching you.", "Hands off!", "Not funny.", "I saw that."],
        ["THAT'S IT.", "RIGHT.", "UGH!", "WHY?!"],
    ],
    // a mate joining in, just as cross
    echoed: [
        ["Aw.", "Oh dear.", "Hm."],
        ["Who did that?", "Rude!", "Oi!"],
        ["Not again!", "Every time!", "Come ON."],
        ["We see you.", "Watch them, {name}.", "Eyes up, crew."],
        ["GET THEM!", "UNACCEPTABLE.", "Crew, guard it!"],
    ],
    // a beat after the knock, before they start again
    after: [
        ["*sigh*", "Okay. Again.", "From the top."],
        ["Hup hup hup!", "Faster then.", "Fine."],
        ["One more time.", "Deep breath."],
        ["Eyes on you.", "Don't you dare."],
        ["Grrr.", "Building. Angrily."],
    ],
    // a build fell over on its own
    wobbled: ["Whoops.", "My bad.", "Wobbly.", "That's on me.", "Physics!"],
    bonked: ["Ow!", "Ouch!", "My hat!", "Oof.", "Hey, watch it!"],
    poked: ["Hey!", "Do you mind?", "Busy!", "Excuse me.", "Hee hee, stop.", "Ticklish!"],
    lifted: ["Put me down!", "Whoa whoa whoa!", "Hey! Down!", "I'm working!"],
    landed: ["Rude.", "Oof.", "My knees.", "Was that needed?"],
    done: ["Ta-da!", "Done!", "Perfect.", "Look at that.", "Masterpiece."],
    proud: ["Isn't it nice?", "Lovely.", "*whistles*", "Best one yet.", "Don't even think about it."],
    placing: ["There.", "And...", "Steady...", "One more.", "Nice."],
    deliveryComing: ["Here comes the {what}!", "The {what} is on its way!", "Blocks are coming!"],
    onItsWay: ["It's on its way!", "Patience! It's coming.", "Already ordered!"],
    guide: ["Left a bit... stop!", "Over here!", "Back... back... lovely!", "Mind the pallets!"],
    delivery: ["Ooh, a delivery!", "More blocks!", "Thank you!"],
    lost: ["Where'd that go?", "Bye, block.", "Hm. Gone."],
    // teamwork
    ask: ["Boost me?", "A hand, {name}?", "Little help?", "I can't reach!"],
    boosting: ["Up you go.", "Hop on.", "Mind the hat.", "Got you."],
    loaded: ["One for the barrow!", "In it goes.", "Here, {name}!", "Room for one more?"],
    barrow: ["I'll fetch the barrow.", "Barrow run!", "Long way to walk. Barrow!", "Wheels, not legs."],
    tipped: ["Special delivery.", "There you go.", "Fresh blocks!", "Saves the legs."],
    ladderUp: ["Ladder's here.", "Up you go, I'll hold it.", "Ladder!", "Brought the ladder."],
    footing: ["I've got the bottom.", "Steady...", "Holding it!", "Three points of contact!"],
    thanks: ["Thanks, {name}!", "Cheers!", "Ta!", "Teamwork!"],
    strain: ["Hnnng.", "Quick!", "Your boots...", "Oof."],
    mateLifted: ["Put {name} down!", "Hey, that's {name}!", "Not {name}!", "{name}!"],
    mateBonked: ["Hard hat, {name}!", "Ouch.", "Heads up!"],
    checkIn: ["You okay, {name}?", "Need a hand?", "Still in one piece?", "Shake it off."],
    fine: ["I'm fine.", "All good.", "Ow. Yes.", "Never better."],
    mateDone: ["Nice one, {name}!", "Beauty!", "Lovely work.", "Look at that!"],
    allDone: ["Teamwork!", "We did it!", "Crew of the year!"],
    hello: ["Reporting for work!", "Morning, crew!", "Where do you want me?"],
    timber: ["Timber!", "Stand back!", "Out with the old!", "Ready? Push!"],
    wheee: ["Wheee!", "Ha!", "Beautiful.", "Again!", "Now that's a crash."],
    sweep: ["Shoo!", "Out of the way.", "Scoot.", "Who left this here?"],
    // tidying: the foreman calls it, someone puts a block back, it's done
    cleanUp: [
        "Clean-up time! Back on the pallets.",
        "What a mess. Tidy up, crew!",
        "Can't build on rubble. Clean-up!",
        "Housekeeping, everyone!",
    ],
    tidyOne: [
        "Clean as you go.",
        "Can't leave that lying about.",
        "Someone could trip on this.",
        "Back on the pallet you go.",
    ],
    allTidy: ["Nice and tidy. Back to work!", "Clean site, happy site.", "Much better. Back to it!"],
    goodEnough: ["That'll do. Back to work!", "Good enough. Building!", "Tidy enough for me."],
    palletsFull: ["Pallets are full. Build with the rest!", "No room left. Use what's lying about."],
    alreadyTidy: ["Already spotless!", "Nothing to tidy, boss.", "Clean as a whistle."],
    fullUp: ["No room for more blocks!", "We're full up.", "Where would we even put them?"],
    heldLong: ["Nice view up here.", "I'll just... hang here.", "Are we done?", "I can see my house!", "This is fine."],
    trip: ["Whoa—!", "Uh oh—", "Waaah!"],
    tripUp: ["Oopsie.", "Meant to do that.", "I'm okay!", "Nobody saw that."],
    mateTrip: ["{name}!", "Smooth, {name}.", "Again, {name}?", "Ha! Classic."],
    toss: ["Take THAT!", "Catch!", "Here's one for you!", "See how YOU like it!"],
    gasp: ["{name}! No!", "Whoa, {name}!", "Did he just...?", "Bold."],
    project: ["Next up: {what}!", "Right, crew: {what}!", "Who's ready? {what}!", "{what}, let's go!"],
    upgrade: ["Now for something better: {what}!", "In its place: {what}!", "Bigger and better: {what}!"],
    takeApart: [
        "The {what} comes down. Save the blocks!",
        "Take the {what} apart, gently. We'll use it again.",
        "The {what} has had its day. Blocks off, crew!",
    ],
    knockDown: [
        "The {what} has to go. We need the room!",
        "Down with the {what}. Something bigger's coming!",
        "Sorry, {what}. Progress!",
    ],
    cleared: ["Ground's clear!", "All gone. Room to build!", "Clear. Now the fun part."],
    reuse: ["Waste not!", "This one's going again.", "Good as new.", "Off you come."],
    bigProject: ["Big one, crew: {what}!", "Today's job: {what}!", "{what}! Hard hats on!"],
    halfway: ["Halfway there!", "Looking good!", "Keep it up!", "Getting tall!"],
    helped: ["Oh! Thanks!", "Did the giant just help?", "Not bad, giant.", "Huh. Neat.", "Hired!"],
    teaBreak: ["Tea break!", "Kettle's on!", "Break time, crew!"],
    backToWork: ["Right! Back to it.", "Break's over!", "Hats on, crew."],
    wake: ["Wha—? I'm up!", "Five more minutes...", "Not asleep! Resting my eyes."],
    nap: ["Zzz...", "Zzz... blocks...", "Zzzzz..."],
    snack: ["Nom.", "Mmm, crusts.", "Best part of the day."],
    sip: ["Ahh.", "Lovely brew.", "Proper tea."],
    wave: ["Hi!", "Hello up there!", "Hiya, giant!", "Oh, hello."],
    stretch: ["Ahh.", "Oof, my back.", "*crack*"],
    whistle: ["*whistles*", "La la la...", "Hmm hm hmm..."],
    dance: ["Wahey!", "Woo!", "Look at me go!"],
    clipboard: ["Hmm.", "On schedule.", "Says here: more blocks.", "Tick."],
    photo: ["Say blocks!", "Smile!", "One for the album.", "Gorgeous."],
    inspect: ["Hmm... level.", "Nice corner.", "Acceptable.", "Could be straighter."],
    guard: ["Not on my watch.", "Back off.", "I see you.", "Don't even."],
    countdown: ["Three...", "Two...", "One...", "GO!"],
    watchIt: ["Ooooh.", "Here it goes!", "Look at it go!"],
    giveUp: ["Never mind.", "Fine, I'll put it back.", "Later then."],
    learnt: ["Getting the hang of this!", "Ooh, I'm getting good.", "Did you see that one?"],
    two: ["Two at a time.", "Why carry one?", "Double load!"],
    wakeUp: ["{name}! Up!", "Oi, {name}! Work!", "Wakey wakey, {name}!", "{name}, blocks!"],
    stolePush: ["Hey! That was MY push!", "We had a countdown!", "...Fine. That was cool.", "Rude. But cool."],
    snapped: ["Ooh, neat.", "Right where it goes!", "You've done this before."],
};

// Fills in a mate's name, and what's being built.
export const named = (line, name = "", what = "") => line.replaceAll("{name}", name).replaceAll("{what}", what);

// A line from `list` that wasn't said lately, if there is one. `recent` is shared by the crew.
export function fresh(list, recent, random = Math.random) {
    let line = list[Math.floor(random() * list.length)];
    for (let k = 0; k < list.length && recent.includes(line); k++) line = list[(list.indexOf(line) + 1) % list.length];
    recent.push(line);
    if (recent.length > 24) recent.shift();
    return line;
}

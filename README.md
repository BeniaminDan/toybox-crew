<div align="center">

<img src="public/favicon.svg" width="72" height="72" alt="">

# Crew

A crew of tiny builders stacking blocks into towers, castles and pyramids. It would be a shame if something happened to them.

[![Play it now](https://img.shields.io/badge/Play_it_now-crew.beniamindan.com-d9774b?style=for-the-badge&labelColor=2c4f3c)](https://crew.beniamindan.com)
[![More toys](https://img.shields.io/badge/More_toys-Playground-f4efe6?style=for-the-badge&labelColor=2c4f3c)](https://beniamindan.com/playground)

<a href="https://crew.beniamindan.com"><img src=".github/demo.webp" width="800" alt="A building site seen from above. Little builders in hard hats carry orange blocks from pallets and stack them into a castle while a lorry crane unloads more"></a>

</div>

## How to play

- **Watch.** The foreman picks what to build next: towers, walls, bridges, a castle, a great pyramid, a skyscraper, twin towers, a clock tower, a lighthouse, a fortress, or a domino run they count down and knock over.
- **Tap** a block or a builder to poke it. **Drag** one to pick it up and throw it. They notice, they get cross, and if you keep it up someone throws one back.
- **Help** instead: hold a block over the spot where it goes, a white outline shows, let go and it slots in. They like that.
- Every builder has a trade. The foreman runs the site, bricklayers lay, labourers fetch, wheel the barrow between the piles and the build, and hold the ladders, and the apprentice gets better as he goes. **Crew** shows who's who and lets you have up to twelve.
- Blocks come by lorry crane, toy truck or balloon. **Tea**, **Delivery** and **Clean up** call them from the bar. When the ground gets messy, the crew stops and tidies up.
- **Place** moves the crew to a building site, a toy table or a sky island. Drag the ground to turn round, two fingers or the arrow keys to move, pinch or scroll to get closer.

## How it works

It draws itself with a small WebGL renderer written for the toy: rounded boxes, three flat tones of light and flat shadows on the ground. The blocks are real boxes in a small physics engine, so a tower falls the way it's knocked and a domino run only goes if the spacing is right. Builders walk a grid round anything in the way, take one job each so nobody stands waiting, stand on a mate's hat for a small step up and climb a ladder, slid out as far as it needs, when the build gets tall. Sounds and voices are made on the fly with Web Audio.

## Run it on your computer

You need [Node.js](https://nodejs.org). There's no build step. `npm install` only copies the shared toolbar into `public/`.

```sh
npm install
npm start   # serves public/ at http://localhost:3000
npm test
```

## License

[MIT](LICENSE). Feel free to fork it.

# Contributing

New worlds are very welcome. So are fixes, better words and reports of a phone where something
looks wrong.

## Start

You need Node 22 and a computer with a real graphics chip.

```sh
npm install
npm run dev      # builds after each change; open http://127.0.0.1:4390/examples/
npm run check    # format, types, tests and build: run it before you send a change
npm run try      # runs every look in Chromium and WebKit, and keeps pictures in .try/
npm run try:pages  # sizes, less motion, no graphics chip, many worlds, cleaning up
```

`npm run try` needs two browsers once: `npx playwright install chromium webkit`. While you work on
one world: `npm run try -- --look paper`.

## Add a world

The simplest world is one shader. It gets a map of the letters, the time, the pointer and the last
four taps, and works out the color of every pixel. Here is a whole one, letters cut out of paper:

**1. The world**, in `src/worlds/paper/createPaper.ts`:

```ts
import { coverWorld } from '../shared/CoverScene.js';
import { COVER, GRAIN, INK } from '../shared/glsl.js';

/** Letters cut out of blue paper, with a yellow light behind. A tap lets the light flare up. */
const PAPER_FRAGMENT = `${COVER}${INK}${GRAIN}
void main() {
  vec2 spot = spotAt();
  // The letters open one after another, in the order they are read.
  float open = smoothstep(0.0, 0.6, uAge - inkAt(spot).b * 1.5);
  float hole = sharp(words(spot) - (1.0 - open) * uFont * 0.1);
  float flare = 0.0;
  for (int i = 0; i < 4; i++)
    flare += exp(-uTaps[i].z * 2.0) * near(length(spot - uTaps[i].xy), uFont * 0.6);
  vec3 light = vec3(1.0, 0.72, 0.25) * (0.9 + 0.1 * sin(uTime * 2.0) + flare);
  // The paper throws a soft shadow into the hole.
  light *= 0.45 + 0.55 * smoothstep(0.0, 0.07, words(spot - uFont * 0.03) / uFont);
  vec3 paper = vec3(0.1, 0.16, 0.36) * (0.92 + 0.16 * fbm(spot * 0.08));
  colour = vec4(grain(mix(paper, light, hole)), 1.0);
}`;

export const createPaper = coverWorld({ introSeconds: 2.2, covers: { picture: PAPER_FRAGMENT } });
```

**2. Its loader**, at the end of the list in `src/worlds/createWorld.ts`, so that a page only fetches
it when it is chosen:

```ts
paper: async () => (await import('./paper/createPaper.js')).createPaper,
```

**3. Its entry**, at the end of the list in `src/looks.ts`. `outline` makes the letters bolder:

```ts
{ id: 'paper', name: 'Paper', hint: 'Tap to let the light in.', colors: ['#ffb840', '#1a295c'], outline: 6 },
```

**4. Its cursor**, a small drawing in `src/engine/cursor/tools.ts` (things you hold like a pen) or
`things.ts`. **Its sound**, if it should have one, is a line in `src/engine/touches.ts`.

**5. The number of looks** in the test of `looks` in `tests/stage.test.tsx`.

### What a shader knows

All places are in screen pixels, from the top left.

| Name                     | What it is                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `spotAt()`               | The place of this pixel                                                            |
| `words(spot)`            | How deep inside a letter a place is. Below 0: how far outside                      |
| `puff(spot)`             | The same without sharp ridges, for things that look round                          |
| `inward(spot, reach)`    | Which way is deeper into the letter                                                |
| `inkAt(spot)`            | All four: depth, number of the letter, when it is read (0 to 1), depth like `puff` |
| `sharp(depth)`           | 1 inside and 0 outside, with a smooth edge                                         |
| `uFont`                  | The size of the letters. Make everything a part of it, and it works on a phone     |
| `uScreen`, `uRatio`      | The size of the picture, and canvas pixels for each screen pixel                   |
| `uTime`, `uAge`          | Seconds since the start, and since the words began to come                         |
| `uHand`, `uSwipe`        | The pointer: x, y, and from 0 (gone) to 1. How fast it moves                       |
| `uTaps[4]`               | x, y, seconds since the tap (1000 for none), and a number from 0 to 1              |
| `chance`, `noise`, `fbm` | Numbers that look random. The same place always gets the same number               |

### Larger worlds

- **Something that glows**: draw into a picture called `scene` and let `paintWithGlow` spread the
  light. See `worlds/disco`.
- **Something that stays**, like a trail in water: a pair of pictures, each worked out from the one
  before. `worlds/sea` is short and shows it.
- **Many small things**, like popcorn or ants: a class for how they move and a shader that draws
  each of them. See `worlds/dominoes` or `worlds/ants`.

### What makes a good world

- It is a real place or a real thing, not an effect. Light, material and motion follow from that.
- The words can be read, also long ones, also on a phone, also in Hebrew. Try
  `npm run try -- --look paper --text "Congratulations|dear friend" --size 390x700`.
- A tap does something that belongs to the place.
- It runs smoothly on a phone that is a few years old.
- It is your own work, or its license allows it here. Say where anything borrowed comes from, and
  add it to `THIRD_PARTY_NOTICES.md`.

### Two traps on phones

- `pow(x, 1.5)` with an `x` that can be 0 is "not a number" on many Samsung phones, and is drawn as a
  black hole. Write `pow(max(1e-6, x), 1.5)`. A test looks for it.
- `sin` of a large number is different on each phone. Use `chance` and `noise`.

## How the code is laid out

| Folder        | What is in it                                                              |
| ------------- | -------------------------------------------------------------------------- |
| `src/`        | What people import: the function, `element.ts`, `react.tsx`, and the looks |
| `src/core/`   | One world on a page: loading, resting, fonts, plain words                  |
| `src/engine/` | One world on a canvas: frames, pointer, cursor, touch                      |
| `src/worlds/` | A folder for each world. `shared/` is what they have in common             |
| `src/glow/`   | Turning text into places, the map of the letters, and the fireworks        |
| `src/sound/`  | The soft bells                                                             |

By sending a change you agree that it is published under the MIT license of this project.

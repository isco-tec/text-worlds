# Text Worlds

**Turn your words into small living worlds.** Fireworks, a glowing sea, honey, lava, neon rain, sleepy
sloths: 54 places that write what you type, and answer when you touch them.

![Words that turn from one world into the next](docs/worlds.webp)

- One line of HTML, a React component, or a function
- No dependencies, and each world is only loaded when you use it
- The real words stay in the page, for screen readers and search engines
- Works with a mouse, a finger, and in Hebrew
- Rests off the screen, stands still for people who want less motion, and falls back to plain text

Play with all of them in the **[Text Particles playground](https://pixels.iscovici.com/gallery/text-particles-playground/)**.

## Start

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/text-worlds@0.1/dist/element.js"></script>

<h1><text-worlds look="sea">Hello</text-worlds></h1>
```

That is all. Or install it:

```sh
npm install text-worlds
```

### React and Next.js

```jsx
import { TextWorld } from 'text-worlds/react';

export const Title = () => (
  <TextWorld as="h1" look="honey" style={{ height: '70vh' }}>
    Good morning
  </TextWorld>
);
```

The server sends the plain words, and the world starts in the browser.

### JavaScript

```js
import { createTextWorld } from 'text-worlds';

const world = createTextWorld('#title', { look: 'lava' });
world.update({ look: 'ice', text: 'Cold now' });
```

### Vue, Svelte, Angular and others

Use the HTML element: `import 'text-worlds/element'`.

## All the looks

![A small picture of each look with its name](docs/looks.jpg)

<!-- looks:start -->

`glow`, `honey`, `confetti`, `candy`, `toxic`, `constellation`, `flight`, `network`, `sand`, `mandala`, `sloths`, `sea`, `starlings`, `lava`, `candles`, `neon`, `hole`, `ferro`, `lanterns`, `ice`, `popcorn`, `storm`, `dominoes`, `blossom`, `fish`, `balloons`, `beach`, `thread`, `ants`, `ink`, `city`, `globe`, `gold`, `gears`, `fireflies`, `bubbles`, `arcade`, `disco`, `glass`, `jelly`, `splat`, `slosh`, `oil`, `lamp`, `ferment`, `shrooms`, `studio`, `pigeons`, `breath`, `wave`, `life`, `graffiti`, `pinball`, `mirrors`

<!-- looks:end -->

`looks` from `text-worlds` is the same list with a name, a hint and two colors for each, for a menu of
your own.

## Options

| JavaScript and React | HTML             | What it does                                                                     | When left out    |
| -------------------- | ---------------- | -------------------------------------------------------------------------------- | ---------------- |
| `look`               | `look`           | The world                                                                        | `glow`           |
| `text`               | the words inside | The words. A line break or `<br>` starts a new line                              | those inside     |
| `fontFamily`         | `font-family`    | Any font on your page                                                            | Lacquer          |
| `fontSize`           | `font-size`      | The largest size of the letters, in pixels                                       | as large as fits |
| `lineHeight`         | `line-height`    | From one line to the next, in parts of the letters' size                         | `1`              |
| `padding`            | `padding`        | Room to leave free, in pixels. In JavaScript also `{ top, right, bottom, left }` | `0`              |
| `cursor`             | `cursor="off"`   | `false` keeps the system's cursor                                                | `true`           |
| `motion`             | `motion="still"` | `auto`, `still`, or `full` for motion even where someone asked for less          | `auto`           |
| `onStatus`           | `statuschange`   | Told when it is `waiting`, `running`, `still` or `plain`                         |                  |

`createTextWorld` returns a handle, the React component gives the same through its `ref`, and the HTML
element has the same methods:

| Method              | What it does                                                      |
| ------------------- | ----------------------------------------------------------------- |
| `tap(x, y)`         | Touches the world at a place, or in the middle                    |
| `replay()`          | Plays the opening again                                           |
| `pause()`, `play()` | Stops and goes on                                                 |
| `snapshot()`        | This moment as a canvas, large enough to share                    |
| `update(options)`   | Changes some options (only `createTextWorld`)                     |
| `destroy()`         | Stops for good and puts the element back (only `createTextWorld`) |

### Size

The words fill the element they are in, so give it a height. Without one it becomes `20rem` high. On a
phone, short words and line breaks look best.

`createTextWorld` also takes a `<canvas>` of your own, with the words in `text`.

### Sound

Every world can answer a touch with soft bells. It is off until your page turns it on, for example
with a button:

```js
import { sound } from 'text-worlds';

button.onclick = () => sound.toggle();
```

### Fonts

The worlds were made with [Lacquer](https://github.com/Lacquer-Font/Lacquer), and with
[Playpen Sans](https://github.com/TypeTogether/Playpen-Sans) for Hebrew. Both are inside the package
and only loaded when they are needed. Thick, round fonts work best. For other alphabets, name a font
of your page that has the letters.

## What it needs

- Chrome or Edge 111, Safari 16.4, Firefox 113, or newer, with a graphics chip. Everywhere else the
  plain words stay, in the style of your page.
- Up to eight worlds run at a time. More are fine, as long as they aren't all on the screen at once.
- If your site has a Content Security Policy, allow `img-src data:` for the drawn cursors. Without it
  a small light shows the place.
- Automated browsers usually have no graphics chip, so your tests will see the plain words.

## A small favor

The code is free under the MIT license: use it at work, change it, sell what you make with it. Only the
license notice has to stay in copies of the code.

If you like it, a small visible link would make me very happy. You don't have to, but it helps other
people find it:

```html
<a href="https://pixels.iscovici.com">Text by Text Worlds</a>
```

The canvas also says where it comes from, in a `data-made-with` attribute that only people who look at
the code of the page see. It sends nothing to anyone.

And if you make something with it, I would love to see it.

## Add your own world

A world can be a single shader of twenty lines. [CONTRIBUTING.md](CONTRIBUTING.md) has a whole one to
start from.

## Thanks

To the makers of Lacquer and Playpen Sans, and to David Hoskins for his
[Hash without Sine](https://www.shadertoy.com/view/4djSRW). Their licenses are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

[MIT](LICENSE) © Ori Iscovici

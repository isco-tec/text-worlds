# Text Worlds

> A small TypeScript library that turns the words in an element into an interactive WebGL2 world:
> fireworks, a glowing sea, honey, lava, neon rain and many more. No runtime dependencies. Works as a
> custom element, a React component, or a function. MIT license.

Use it for a headline, a hero section, a greeting, a birthday page, a landing page or a loading
screen where the words themselves should be alive. Not for body text.

## Install

npm install text-worlds

## HTML

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/text-worlds@0.1/dist/element.js"></script>
<h1><text-worlds look="sea">Hello</text-worlds></h1>
```

Attributes: `look`, `font-family`, `font-size` (largest, in pixels), `line-height` (1 is the size of
the letters), `padding` (pixels), `cursor="off"`, `motion="still"`. `<br>` starts a new line. It sends
a `statuschange` event. Methods: `tap(x, y)`, `replay()`, `pause()`, `play()`, `snapshot()`.

## React

```jsx
import { TextWorld } from 'text-worlds/react';

export const Title = () => (
  <TextWorld as="h1" look="sea" style={{ height: '70vh' }}>
    Hello
  </TextWorld>
);
```

Props: `as`, `look`, `fontFamily`, `fontSize`, `lineHeight`, `padding`, `cursor`, `motion`, `onStatus`,
and everything a `div` takes. The `ref` has the methods above. Works with server rendering.

## JavaScript

```js
import { createTextWorld, isSupported, looks, sound } from 'text-worlds';

const world = createTextWorld('#title', { look: 'sea', text: 'Hello' });
world.update({ look: 'lava' });
world.destroy();
```

`looks` is a list of `{ id, name, hint, colors, outline }`. `sound.toggle()` turns the sound on or off
for the whole page; it is off at the start.

## Good to know

- Give the element a height. The letters come out as large as fits.
- The real words stay in the page, for screen readers, search engines and copying.
- People who asked for less motion get a picture that stands still. Without WebGL2 or a graphics chip
  the plain words stay. Nothing has to be done for either.
- A world loads when it comes near the screen and stops when it leaves it.
- Each world is a file of its own, loaded when it is chosen.

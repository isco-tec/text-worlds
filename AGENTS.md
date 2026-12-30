# For AI coding tools

Text Worlds turns the words in an element into a small WebGL2 world. No runtime dependencies.

## Using it in a project

- HTML or any framework: `import 'text-worlds/element'`, then
  `<h1><text-worlds look="sea">Hello</text-worlds></h1>`.
- React and Next.js: `import { TextWorld } from 'text-worlds/react'`, then
  `<TextWorld as="h1" look="sea">Hello</TextWorld>`. It is a client component, and the server sends
  the plain words. `next/dynamic` with `ssr: false` is not needed and hides the words from search
  engines.
- Plain JavaScript: `const world = createTextWorld('#title', { look: 'sea' })` from `text-worlds`.
  Call `world.destroy()` when the element goes away.
- Give the element a height. Without one it becomes `20rem` high.
- `look` must be one of the ids in `llms.txt`, or in `looks` from `text-worlds`.
- Do not add a check for WebGL or for `prefers-reduced-motion`: both are handled inside.
- Do not put links or buttons inside the words. Wrap the whole element in the link instead.
- Sound is off. Turn it on only from a button: `sound.toggle()` from `text-worlds`.
- Automated browsers without a graphics chip show the plain words (`data-text-world="plain"`). This
  is not a fault.
- A small credit link to https://pixels.iscovici.com is asked for, not required. The license notice
  has to stay in copies of the code.

## Working on this repository

- `npm run check` must pass: format, types, tests and build. `npm run try -- --look <id>` shows a look
  in real browsers and keeps a picture in `.try/`. Look at the picture. `npm run try:pages` tries sizes,
  less motion, no graphics chip and cleaning up.
- How to add a world: `CONTRIBUTING.md`.
- Imports are relative and end in `.js`. No runtime dependencies.
- Each world is only reached through a dynamic import in `src/worlds/createWorld.ts`.
- In shaders, never `pow` a base that can be 0 to a power that is not whole. A test looks for it.
- Comments and texts use short sentences and simple words.

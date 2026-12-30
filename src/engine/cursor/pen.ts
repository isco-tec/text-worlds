/** A few strokes to draw small tools with, on a sheet of 48 by 48. */

const OUTLINE = '#1d1626';

export interface CursorArt {
  /** What is inside of the SVG. */
  body: string;
  /** The place that points, on the same sheet. */
  tip: readonly [x: number, y: number];
}

/** A rod, a wire or a handle. */
export const line = (path: string, colour: string, wide: number): string =>
  `<path d="${path}" fill="none" stroke="${OUTLINE}" stroke-width="${wide + 3}"/>` +
  `<path d="${path}" fill="none" stroke="${colour}" stroke-width="${wide}"/>`;

export const shape = (path: string, fill: string): string =>
  `<path d="${path}" fill="${fill}" stroke="${OUTLINE}" stroke-width="2"/>`;

/** A detail without an outline. */
export const mark = (path: string, fill: string): string => `<path d="${path}" fill="${fill}"/>`;

export const ball = (x: number, y: number, size: number, fill: string): string =>
  `<circle cx="${x}" cy="${y}" r="${size}" fill="${fill}" stroke="${OUTLINE}" stroke-width="2"/>`;

export const dot = (x: number, y: number, size: number, fill: string): string =>
  `<circle cx="${x}" cy="${y}" r="${size}" fill="${fill}"/>`;

/** Light on a rounded side. */
export const shine = (path: string, wide = 2): string =>
  `<path d="${path}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="${wide}"/>`;

/** The same detail a few times around the middle. */
export const around = (times: number, detail: string): string =>
  Array.from(
    { length: times },
    (_, i) => `<g transform="rotate(${(360 / times) * i} 24 24)">${detail}</g>`
  ).join('');

const LEAN = 45;
const MIDDLE = 24;

/** Something held like a pen: drawn upright, and leaned to the left. `top` is where it points. */
export function tool(body: string, top = 3): CursorArt {
  const shift = (MIDDLE - top) * Math.SQRT1_2;
  return {
    body: `<g transform="rotate(-${LEAN} 24 24)">${body}</g>`,
    tip: [MIDDLE - shift, MIDDLE - shift],
  };
}

/** Something that stays upright. */
export const still = (body: string, x = MIDDLE, y = MIDDLE): CursorArt => ({ body, tip: [x, y] });

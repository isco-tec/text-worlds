import type { Tile } from '../shared/layTiles.js';

export interface Stitch {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Which color of thread. */
  dye: number;
  seed: number;
  /** Half its thickness. */
  wide: number;
}

interface Cloth {
  fontSize: number;
  most: number;
  depthAt: (x: number, y: number) => number;
  letterAt: (x: number, y: number) => number;
}

const THREAD = 0.0068;
const DYES = 6;
const LEAF_DYE = 3;

/** Stitches that lie side by side across each stroke, as in a sewn name. */
export function sewLetters(joints: readonly Tile[], cloth: Cloth): Stitch[] {
  const { fontSize, most } = cloth;
  const wide = Math.max(1.1, fontSize * THREAD);
  const stitches: Stitch[] = [];
  for (let i = 0; i < joints.length - 1; i++) {
    const [a, b] = [joints[i], joints[i + 1]];
    if (a.row !== b.row) continue;
    const far = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.max(1, Math.round(far / (wide * 1.45)));
    let bend = b.way - a.way;
    bend = Math.atan2(Math.sin(bend), Math.cos(bend));
    for (let k = 0; k < count && stitches.length < most * 0.82; k++) {
      const part = k / count;
      const x = a.x + (b.x - a.x) * part;
      const y = a.y + (b.y - a.y) * part;
      stitches.push(acrossStroke(x, y, a.way + bend * part, wide, cloth));
    }
  }
  return stitches;
}

/** Goes out to both edges of the stroke, a little slanted. */
function acrossStroke(x: number, y: number, way: number, wide: number, cloth: Cloth): Stitch {
  const { fontSize, depthAt, letterAt } = cloth;
  const seed = Math.random();
  const turn = way + Math.PI / 2 + 0.2;
  const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
  const reach = (side: number): number => {
    let far = 0;
    const step = Math.max(1, fontSize * 0.006);
    while (far < fontSize * 0.095 && depthAt(x + dx * side * far, y + dy * side * far) > 0)
      far += step;
    return far + (seed - 0.5) * wide * 1.3;
  };
  const [ahead, back] = [reach(1), reach(-1)];
  const dye = letterAt(x, y) % DYES;
  return {
    x0: x - dx * back,
    y0: y - dy * back,
    x1: x + dx * ahead,
    y1: y + dy * ahead,
    dye,
    seed,
    wide,
  };
}

/** Small flowers and leaves along the inside of the hoop, where no letter is. */
export function sewFlowers(
  [midX, midY, wide, high]: readonly [number, number, number, number],
  square: number,
  unit: number,
  random: () => number,
  isTaken: (x: number, y: number) => boolean
): Stitch[] {
  const stitches: Stitch[] = [];
  const thick = 1.9 * unit;
  const line = (x0: number, y0: number, x1: number, y1: number, dye: number): void => {
    stitches.push({ x0, y0, x1, y1, dye, seed: random(), wide: thick });
  };
  const around = 26;
  for (let i = 0; i < around; i++) {
    const turn = (i / around) * Math.PI * 2 + (random() - 0.5) * 0.12;
    const out = 0.84 + (random() - 0.5) * 0.09;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const reach = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
    const x = midX + c * reach * wide * out;
    const y = midY + s * reach * high * out;
    if (isTaken(x, y)) continue;
    if (i % 3 === 1) sewLeaf(line, x, y, turn + 1.2, 15 * unit);
    else
      sewFlower(
        line,
        x,
        y,
        (i % 3 === 0 ? 14 : 9) * unit,
        [0, 2, 4, 5, 1][Math.floor(random() * 5)]
      );
  }
  return stitches;
}

type Line = (x0: number, y0: number, x1: number, y1: number, dye: number) => void;

function sewFlower(line: Line, x: number, y: number, size: number, dye: number): void {
  const petals = 5;
  for (let i = 0; i < petals; i++)
    for (let k = -2; k <= 2; k++) {
      const turn = (i / petals) * Math.PI * 2 + k * 0.17;
      const far = size * (1 - 0.07 * k * k);
      line(
        x + Math.cos(turn) * size * 0.26,
        y + Math.sin(turn) * size * 0.26,
        x + Math.cos(turn) * far,
        y + Math.sin(turn) * far,
        dye
      );
    }
  const middle = dye === 2 ? 0 : 2;
  for (let k = -1; k <= 1; k++)
    line(x - size * 0.2, y + k * size * 0.14, x + size * 0.2, y + k * size * 0.14, middle);
}

function sewLeaf(line: Line, x: number, y: number, way: number, size: number): void {
  const [dx, dy] = [Math.cos(way), Math.sin(way)];
  for (let k = 0; k < 7; k++) {
    const part = k / 6;
    const [mx, my] = [x + dx * size * (part * 2 - 1), y + dy * size * (part * 2 - 1)];
    const far = size * 0.62 * Math.sin(Math.PI * (0.12 + part * 0.8));
    [-1, 1].forEach((side) => {
      const turn = way + side * 0.8;
      line(mx, my, mx + Math.cos(turn) * far, my + Math.sin(turn) * far, LEAF_DYE);
    });
  }
}

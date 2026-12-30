import type { TextDirection } from './hebrew.js';

/** One letter, in screen pixels, in the order it is read. */
export interface Letter {
  left: number;
  top: number;
  right: number;
  bottom: number;
  line: number;
}

/** What shaders know about the words at every spot of the screen. */
export interface InkMap {
  /**
   * Four numbers for each spot, from the top left: how deep inside a letter it is (below 0: how far
   * outside), the letter nearest to it, when it is read from 0 to 1, and its depth without ridges.
   */
  data: Float32Array;
  width: number;
  height: number;
  /** Screen pixels between two spots. */
  cell: number;
  letters: readonly Letter[];
}

export interface InkSource {
  /** RGBA bytes, `detail` times the size of the screen. */
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  detail: number;
  direction: TextDirection;
  fontSize: number;
}

interface Grid {
  width: number;
  height: number;
}

/** Enough spots for sharp edges, few enough to work out while someone types. */
const MOST_SPOTS = 300_000;
const FAR = 1e10;
/** The parts of one letter, such as the dot of an "i", stand above each other. */
const SHARED_WIDTH = 0.5;

/** How much of each spot the letters cover, from 0 to 1. */
function findCover(source: InkSource, { width, height }: Grid, cell: number): Float32Array {
  const { pixels, detail } = source;
  const wide = Math.round(source.width * detail);
  const high = Math.round(source.height * detail);
  const step = cell * detail;
  const cover = new Float32Array(width * height);
  for (let row = 0; row < height; row++) {
    const top = Math.min(high - 1, Math.floor(row * step));
    const bottom = Math.min(high, Math.max(top + 1, Math.floor((row + 1) * step)));
    for (let column = 0; column < width; column++) {
      const left = Math.min(wide - 1, Math.floor(column * step));
      const right = Math.min(wide, Math.max(left + 1, Math.floor((column + 1) * step)));
      let sum = 0;
      for (let y = top; y < bottom; y++)
        for (let x = left; x < right; x++) sum += pixels[(y * wide + x) * 4 + 3];
      cover[row * width + column] = sum / ((bottom - top) * (right - left) * 255);
    }
  }
  return cover;
}

/** The lowest envelope of parabolas along one line (Felzenszwalb and Huttenlocher). */
class Line {
  private readonly values: Float64Array;
  private readonly owners: Int32Array;
  private readonly places: Int32Array;
  private readonly bounds: Float64Array;

  constructor(longest: number) {
    this.values = new Float64Array(longest);
    this.owners = new Int32Array(longest);
    this.places = new Int32Array(longest);
    this.bounds = new Float64Array(longest + 1);
  }

  spread(far: Float64Array, owner: Int32Array, start: number, step: number, length: number): void {
    const { values, owners, places, bounds } = this;
    for (let i = 0; i < length; i++) {
      values[i] = far[start + i * step];
      owners[i] = owner[start + i * step];
    }
    let last = 0;
    places[0] = 0;
    bounds[0] = -Infinity;
    bounds[1] = Infinity;
    for (let i = 1; i < length; i++) {
      let crossing = 0;
      do {
        const at = places[last];
        crossing = (values[i] - values[at] + i * i - at * at) / (i - at) / 2;
      } while (crossing <= bounds[last] && --last > -1);
      last += 1;
      places[last] = i;
      bounds[last] = crossing;
      bounds[last + 1] = Infinity;
    }
    for (let i = 0, k = 0; i < length; i++) {
      while (bounds[k + 1] < i) k += 1;
      far[start + i * step] = values[places[k]] + (i - places[k]) ** 2;
      owner[start + i * step] = owners[places[k]];
    }
  }
}

/** The squared distance of every spot to the nearest one with a 0, and which one that is. */
function spreadOut(far: Float64Array, { width, height }: Grid): Int32Array {
  const owner = Int32Array.from(far, (_, i) => i);
  const line = new Line(Math.max(width, height));
  for (let x = 0; x < width; x++) line.spread(far, owner, x, width, height);
  for (let y = 0; y < height; y++) line.spread(far, owner, y * width, 1, width);
  return owner;
}

/** Numbers the pieces of ink that hold together. 0 is no ink. */
function findPieces(cover: Float32Array, { width, height }: Grid): Int32Array {
  const pieces = new Int32Array(cover.length);
  const waiting: number[] = [];
  let count = 0;
  for (let first = 0; first < cover.length; first++) {
    if (cover[first] < 0.5 || pieces[first]) continue;
    count += 1;
    pieces[first] = count;
    waiting.push(first);
    while (waiting.length > 0) {
      const at = waiting.pop()!;
      const x = at % width;
      const y = (at - x) / width;
      const visit = (next: number, isThere: boolean): void => {
        if (!isThere || cover[next] < 0.5 || pieces[next]) return;
        pieces[next] = count;
        waiting.push(next);
      };
      visit(at - 1, x > 0);
      visit(at + 1, x < width - 1);
      visit(at - width, y > 0);
      visit(at + width, y < height - 1);
    }
  }
  return pieces;
}

/** The piece a spot belongs to. One that is only partly covered belongs to a neighbour's. */
function pieceAt(pieces: Int32Array, width: number, at: number): number {
  const around = [0, -1, 1, -width, width, -width - 1, -width + 1, width - 1, width + 1];
  return pieces[at + (around.find((step) => pieces[at + step] > 0) ?? 0)] ?? 0;
}

interface Box extends Letter {
  pieces: number[];
}

function boxPieces(pieces: Int32Array, width: number, cell: number): Box[] {
  const boxes: Box[] = [];
  pieces.forEach((piece, at) => {
    if (!piece) return;
    const x = (at % width) * cell;
    const y = Math.floor(at / width) * cell;
    const box = (boxes[piece - 1] ??= {
      left: x,
      right: x,
      top: y,
      bottom: y,
      line: 0,
      pieces: [piece],
    });
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x + cell);
    box.bottom = Math.max(box.bottom, y + cell);
  });
  return boxes;
}

const belongTogether = (a: Box, b: Box, fontSize: number): boolean => {
  const shared = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const gap = Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom);
  const narrow = Math.min(a.right - a.left, b.right - b.left);
  return shared > narrow * SHARED_WIDTH && gap < fontSize * 0.2;
};

/** Joins the parts of each letter, and puts the letters in the order they are read. */
function readLetters(boxes: readonly Box[], fontSize: number, isRightToLeft: boolean): Box[] {
  const joined = boxes.reduce<Box[]>((done, box) => {
    const mates = done.filter((other) => belongTogether(box, other, fontSize));
    const whole = mates.reduce<Box>(
      (a, b) => ({
        left: Math.min(a.left, b.left),
        right: Math.max(a.right, b.right),
        top: Math.min(a.top, b.top),
        bottom: Math.max(a.bottom, b.bottom),
        line: 0,
        pieces: [...a.pieces, ...b.pieces],
      }),
      box
    );
    return [...done.filter((other) => !mates.includes(other)), whole];
  }, []);
  const middle = ({ top, bottom }: Box): number => (top + bottom) / 2;
  let line = 0;
  let before: number | null = null;
  const inLines = [...joined]
    .sort((a, b) => middle(a) - middle(b))
    .map((box) => {
      const at = middle(box);
      if (before !== null && at - before > fontSize * 0.42) line += 1;
      before = at;
      return { ...box, line };
    });
  const side = isRightToLeft ? -1 : 1;
  return inLines.sort((a, b) => a.line - b.line || (a.left + a.right - b.left - b.right) * side);
}

/** Averages each spot with its neighbours, in both directions. */
function soften(values: Float32Array, { width, height }: Grid, reach: number): Float32Array {
  const along = (from: Float32Array, step: number, length: number, starts: number[]) => {
    const to = new Float32Array(from.length);
    for (const start of starts) {
      let sum = 0;
      for (let i = -reach; i < length; i++) {
        if (i + reach < length) sum += from[start + (i + reach) * step];
        if (i - reach > 0) sum -= from[start + (i - reach - 1) * step];
        if (i >= 0) to[start + i * step] = sum / (reach * 2 + 1);
      }
    }
    return to;
  };
  const rows = Array.from({ length: height }, (_, y) => y * width);
  const columns = Array.from({ length: width }, (_, x) => x);
  return along(along(values, 1, width, rows), width, height, columns);
}

/** Works out the map for words that were drawn out of sight. */
export function makeInkMap(source: InkSource): InkMap {
  const { fontSize, direction } = source;
  const cell = Math.max(1, Math.sqrt((source.width * source.height) / MOST_SPOTS));
  const grid = {
    width: Math.max(1, Math.ceil(source.width / cell)),
    height: Math.max(1, Math.ceil(source.height / cell)),
  };
  const cover = findCover(source, grid, cell);
  // Half covered spots are on the edge, so they tell where between two spots it runs.
  const awayFrom = (part: number): number => (part <= 0 ? FAR : Math.max(0, 0.5 - part) ** 2);
  const toInk = Float64Array.from(cover, awayFrom);
  const toGround = Float64Array.from(cover, (part) => awayFrom(1 - part));
  const nearestInk = spreadOut(toInk, grid);
  spreadOut(toGround, grid);
  const depth = Float32Array.from(toInk, (far, i) =>
    Math.max(-FAR / 1e4, (Math.sqrt(toGround[i]) - Math.sqrt(far)) * cell)
  );
  const reach = Math.max(1, Math.round((fontSize * 0.02) / cell));
  let puff = Float32Array.from(depth, (far) => Math.max(0, far));
  for (let i = 0; i < 2; i++) puff = Float32Array.from(soften(puff, grid, reach));

  const pieces = findPieces(cover, grid);
  const boxes = readLetters(boxPieces(pieces, grid.width, cell), fontSize, direction === 'rtl');
  const letterOf = new Map(boxes.flatMap((box, i) => box.pieces.map((piece) => [piece, i])));
  const data = new Float32Array(cover.length * 4);
  const isBackwards = direction === 'rtl';
  for (let i = 0; i < cover.length; i++) {
    const owner = nearestInk[i];
    const letter = letterOf.get(pieceAt(pieces, grid.width, owner)) ?? 0;
    const box = boxes[letter];
    const across = box ? ((owner % grid.width) * cell - box.left) / (box.right - box.left) : 0;
    const part = Math.min(1, Math.max(0, isBackwards ? 1 - across : across));
    data[i * 4] = depth[i];
    data[i * 4 + 1] = letter;
    data[i * 4 + 2] = boxes.length ? (letter + part) / boxes.length : 0;
    data[i * 4 + 3] = puff[i];
  }
  return {
    data,
    ...grid,
    cell,
    letters: boxes.map(({ left, right, top, bottom, line }) => ({
      left,
      right,
      top,
      bottom,
      line,
    })),
  };
}

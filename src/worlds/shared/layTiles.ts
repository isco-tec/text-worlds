import type { InkMap } from '../../glow/inkMap.js';

export interface Tile {
  x: number;
  y: number;
  /** The way its row goes. */
  way: number;
  /** The row it is in, and its place there. */
  row: number;
  place: number;
}

interface Trace {
  x: number;
  y: number;
}

/** The sharpest corner that a row still goes around. */
const SHARPEST = 1.35;
/** Rows with fewer tiles than this are left out. */
const SHORTEST = 4;

/** Finds places that are close by without looking at all of them. */
class SpotGrid {
  private readonly cells = new Map<string, number[]>();
  private readonly isUsed: Uint8Array;

  constructor(
    readonly spots: readonly Trace[],
    private readonly cell: number
  ) {
    this.isUsed = new Uint8Array(spots.length);
    spots.forEach(({ x, y }, i) => {
      const key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
      const known = this.cells.get(key);
      if (known) known.push(i);
      else this.cells.set(key, [i]);
    });
  }

  isFree(i: number): boolean {
    return this.isUsed[i] === 0;
  }

  /** The free places in the cells around here. */
  around({ x, y }: Trace): number[] {
    const column = Math.floor(x / this.cell);
    const row = Math.floor(y / this.cell);
    const found: number[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        this.cells.get(`${column + dx},${row + dy}`)?.forEach((i) => {
          if (this.isFree(i)) found.push(i);
        });
    return found;
  }

  useUp(from: Trace, wide: number): void {
    this.around(from).forEach((i) => {
      const { x, y } = this.spots[i];
      if (Math.hypot(x - from.x, y - from.y) < wide) this.isUsed[i] = 1;
    });
  }
}

/** Follows the middle of each letter's strokes, and stands tiles along them. */
export function layTiles(ink: InkMap, gap: number, most: number): Tile[] {
  const grid = new SpotGrid(findSpine(ink, gap * 0.35), gap * 1.9);
  const tiles: Tile[] = [];
  let row = 0;
  for (let i = 0; i < grid.spots.length && tiles.length < most; i++) {
    if (!grid.isFree(i)) continue;
    const start = grid.spots[i];
    grid.useUp(start, gap * 0.5);
    const ahead = walk(grid, start, null, gap);
    const back = ahead[0] ? Math.atan2(start.y - ahead[0].y, start.x - ahead[0].x) : null;
    const line = toTheEdge([...walk(grid, start, back, gap).reverse(), start, ...ahead], ink, gap);
    if (line.length < SHORTEST) continue;
    line.forEach(({ x, y }, place) => {
      const a = line[Math.max(0, place - 1)];
      const b = line[Math.min(line.length - 1, place + 1)];
      tiles.push({ x, y, way: Math.atan2(b.y - a.y, b.x - a.x), row, place });
    });
    row += 1;
  }
  return tiles.slice(0, most);
}

/** The places after this one, each a gap away from the one before it. */
function walk(grid: SpotGrid, start: Trace, startWay: number | null, gap: number): Trace[] {
  const line: Trace[] = [];
  let from = start;
  let way = startWay;
  for (let next = nextSpot(grid, from, way, gap); next; next = nextSpot(grid, from, way, gap)) {
    way = Math.atan2(next.y - from.y, next.x - from.x);
    const to = { x: from.x + Math.cos(way) * gap, y: from.y + Math.sin(way) * gap };
    grid.useUp(from, gap * 0.95);
    line.push(to);
    from = to;
  }
  grid.useUp(from, gap * 0.95);
  return line;
}

/** The middle ends a little before the letter does, so both ends go on straight. */
function toTheEdge(line: readonly Trace[], ink: InkMap, gap: number): Trace[] {
  const { data, width, height, cell } = ink;
  const isInside = ({ x, y }: Trace): boolean => {
    const [column, row] = [Math.floor(x / cell), Math.floor(y / cell)];
    if (column < 0 || row < 0 || column >= width || row >= height) return false;
    return data[(row * width + column) * 4] > gap * 0.3;
  };
  const more = (last: Trace, before: Trace): Trace[] => {
    const far = Math.hypot(last.x - before.x, last.y - before.y) / gap;
    const [dx, dy] = [(last.x - before.x) / far, (last.y - before.y) / far];
    const added = [1, 2].map((i) => ({ x: last.x + dx * i, y: last.y + dy * i }));
    const outside = added.findIndex((spot) => !isInside(spot));
    return outside < 0 ? added : added.slice(0, outside);
  };
  if (line.length < 2) return [...line];
  const end = line.length - 1;
  return [...more(line[0], line[1]).reverse(), ...line, ...more(line[end], line[end - 1])];
}

function nextSpot(grid: SpotGrid, from: Trace, way: number | null, gap: number): Trace | null {
  let best: Trace | null = null;
  let least = Infinity;
  grid.around(from).forEach((i) => {
    const spot = grid.spots[i];
    const far = Math.hypot(spot.x - from.x, spot.y - from.y);
    if (far < gap * 0.55 || far > gap * 1.9) return;
    const to = Math.atan2(spot.y - from.y, spot.x - from.x);
    const bend = way === null ? 0 : Math.abs(turnBetween(way, to));
    const cost = Math.abs(far - gap) + bend * gap * 0.55;
    if (bend < SHARPEST && cost < least) [best, least] = [spot, cost];
  });
  return best;
}

const turnBetween = (a: number, b: number): number => {
  const turn = b - a;
  return Math.atan2(Math.sin(turn), Math.cos(turn));
};

/** Half of the ways to look from a place. The other half are the opposites. */
const WAYS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
] as const;
/** How much shallower both sides of a ridge are. Along a slope, one side is deeper. */
const RIDGE_DROP = 0.4;

/** Places that are deeper in the letter than what is on both sides of them, in reading order. */
function findSpine({ data, width, height, cell }: InkMap, apart: number): Trace[] {
  const depth = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= width || y >= height ? -cell : data[(y * width + x) * 4];
  const isRidge = (x: number, y: number, here: number): boolean => {
    const look = Math.max(1, Math.round((here / cell) * 0.5));
    const least = here - RIDGE_DROP * look * cell;
    return WAYS.some(
      ([dx, dy]) =>
        depth(x + dx * look, y + dy * look) < least && depth(x - dx * look, y - dy * look) < least
    );
  };
  const deepest = new Map<string, Trace & { order: number; here: number }>();
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const here = depth(x, y);
      if (here < 1.5 * cell || !isRidge(x, y, here)) continue;
      const key = `${Math.floor((x * cell) / apart)},${Math.floor((y * cell) / apart)}`;
      if ((deepest.get(key)?.here ?? 0) >= here) continue;
      const order = data[(y * width + x) * 4 + 1] * 1e4 + x;
      deepest.set(key, { x: (x + 0.5) * cell, y: (y + 0.5) * cell, order, here });
    }
  return [...deepest.values()].sort((a, b) => a.order - b.order);
}

import type { Targets } from './ParticleField.js';

/** Cells this wide, in screen pixels, hold a few neighbouring places each. */
const CELL = 4;
const MAX_RINGS = 3;

const keyOf = (column: number, row: number): number => column * 100_000 + row;

/** For each new place, the old one closest to it. Meant for two samplings of the same words. */
export function findNearest(before: Targets, after: Targets): Uint32Array {
  const cells = new Map<number, number>();
  before.xs.forEach((x, i) =>
    cells.set(keyOf(Math.floor(x / CELL), Math.floor(before.ys[i] / CELL)), i)
  );

  const findAround = (column: number, row: number): number | null => {
    for (let ring = 0; ring <= MAX_RINGS; ring++)
      for (let dx = -ring; dx <= ring; dx++)
        for (let dy = -ring; dy <= ring; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const found = cells.get(keyOf(column + dx, row + dy));
          if (found !== undefined) return found;
        }
    return null;
  };

  return Uint32Array.from(after.xs, (x, i) => {
    const nearest = findAround(Math.floor(x / CELL), Math.floor(after.ys[i] / CELL));
    return nearest ?? Math.floor((i * before.xs.length) / after.xs.length);
  });
}

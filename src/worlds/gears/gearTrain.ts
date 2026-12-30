import type { Tile } from '../shared/layTiles.js';

export interface Gear {
  x: number;
  y: number;
  /** To the middle of its teeth. */
  size: number;
  teeth: number;
  /** 1 turns with the clock, -1 against it. */
  hand: number;
  /** Where its first tooth is when the machine stands still. */
  start: number;
  seed: number;
  order: number;
}

interface Machine {
  /** Size of a tooth: a gear is as big as half its teeth times this. */
  tooth: number;
  /** Half the width of a stroke. */
  room: number;
  random: () => number;
  readAt: (x: number, y: number) => number;
}

const FEWEST_TEETH = 9;

/** Sets gears along the strokes so that each one drives the next. */
export function buildTrain(tiles: readonly Tile[], machine: Machine): Gear[] {
  const rows = new Map<number, Tile[]>();
  tiles.forEach((tile) => rows.set(tile.row, [...(rows.get(tile.row) ?? []), tile]));
  return [...rows.values()].flatMap((row) => buildRow(row, machine));
}

function buildRow(row: readonly Tile[], machine: Machine): Gear[] {
  const { tooth, room, random, readAt } = machine;
  const gears: Gear[] = [];
  const pick = (): number => {
    const share = gears.length % 2 === 0 ? 0.92 + random() * 0.32 : 0.5 + random() * 0.34;
    return Math.max(FEWEST_TEETH, Math.round((room * share * 2) / tooth));
  };
  let teeth = pick();
  for (const { x, y } of row) {
    const last = gears[gears.length - 1];
    const size = (teeth * tooth) / 2;
    if (!last) {
      gears.push({ x, y, size, teeth, hand: 1, start: 0, seed: random(), order: readAt(x, y) });
      teeth = pick();
      continue;
    }
    const far = Math.hypot(x - last.x, y - last.y);
    if (far < last.size + size) continue;
    // Moved back onto the line, until the teeth meet.
    const way = Math.atan2(y - last.y, x - last.x);
    const gap = last.size + size;
    const spot = { x: last.x + Math.cos(way) * gap, y: last.y + Math.sin(way) * gap };
    const start = (teeth * (way + Math.PI) + last.teeth * (way - last.start) - Math.PI) / teeth;
    gears.push({
      ...spot,
      size,
      teeth,
      hand: -last.hand,
      start,
      seed: random(),
      order: readAt(x, y),
    });
    teeth = pick();
  }
  return gears;
}

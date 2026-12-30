import type { Letter } from '../../glow/inkMap.js';
import type { PoseName } from './slothPoses.js';

export interface Place {
  x: number;
  y: number;
  pose: PoseName;
}

interface Ground {
  letters: readonly Letter[];
  /** Screen pixels for one unit of a sloth. */
  unit: number;
  top: number;
  bottom: number;
  most: number;
  depthAt: (x: number, y: number) => number;
}

/** Where in a letter a sloth would like to be, in parts of its width. */
const HOLDS = [0.5, 0.35, 0.65, 0.2, 0.8];
/** Sloths need this much room between them, in their own units. */
const APART = 1.75;

/** What each pose needs: which side of a letter, how flat, and how much free room. */
const NEEDS: Record<PoseName, { isAbove: boolean; wide: number; uneven: number; room: number }> = {
  hammock: { isAbove: false, wide: 0.5, uneven: 0.24, room: 1.25 },
  nap: { isAbove: true, wide: 0.42, uneven: 0.3, room: 0.7 },
  sit: { isAbove: true, wide: 0.16, uneven: 0.14, room: 1.3 },
  hang: { isAbove: false, wide: 0.12, uneven: 0.2, room: 2.05 },
};

/** The outer edge of a letter in one column: its lowest place, or its highest. */
function edgeAt(ground: Ground, letter: Letter, x: number, isAbove: boolean): number | null {
  const { depthAt } = ground;
  const [from, to, step] = isAbove
    ? [letter.top - 4, letter.bottom, 2]
    : [letter.bottom + 4, letter.top, -2];
  for (let y = from; step > 0 ? y < to : y > to; y += step) if (depthAt(x, y) > 0) return y;
  return null;
}

function tryPose(ground: Ground, letter: Letter, pose: PoseName): Place | null {
  const { unit, depthAt } = ground;
  const { isAbove, wide, uneven, room } = NEEDS[pose];
  const away = isAbove ? -1 : 1;
  for (const hold of HOLDS) {
    const x = letter.left + (letter.right - letter.left) * hold;
    const edges = [-1, 0, 1].map((side) => edgeAt(ground, letter, x + side * wide * unit, isAbove));
    const [left, middle, right] = edges;
    if (left === null || middle === null || right === null) continue;
    if (Math.max(left, middle, right) - Math.min(left, middle, right) > uneven * unit) continue;
    const end = middle + away * room * unit;
    if (end < ground.top || end > ground.bottom) continue;
    const isFree = [0.35, 0.65, 1].every((part) =>
      [-0.4, 0, 0.4].every(
        (side) => depthAt(x + side * unit, middle + away * (0.12 + part * room) * unit) < 0
      )
    );
    if (isFree) return { x, y: middle, pose };
  }
  return null;
}

/** Finds a place for a few sloths, and as many different poses as there is room for. */
export function findPlaces(ground: Ground): Place[] {
  const { letters, unit, most } = ground;
  const places: Place[] = [];
  const used = new Set<number>();
  const order = letters.map((_, i) => i).sort((a, b) => ((a * 0.618) % 1) - ((b * 0.618) % 1));
  const wishes: PoseName[] = ['nap', 'hang', 'hammock', 'sit', 'hang', 'nap', 'sit', 'hammock'];
  for (const pose of [...wishes, ...wishes]) {
    if (places.length >= most) break;
    for (const i of order) {
      if (used.has(i)) continue;
      const place = tryPose(ground, letters[i], pose);
      if (!place) continue;
      const isClose = places.some(
        ({ x, y }) => Math.hypot(x - place.x, y - place.y) < unit * APART
      );
      if (isClose) continue;
      used.add(i);
      places.push(place);
      break;
    }
  }
  return places;
}

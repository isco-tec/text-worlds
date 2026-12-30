import { sound } from '../sound/index.js';
import type { Look } from '../looks.js';

interface Touch {
  /** A few notes, one after another. 0 is the lowest, and every fifth is an octave up. */
  notes?: readonly number[];
  /** A finger that stays down touches again every so many pixels. Left out where once is enough. */
  drag?: number;
}

const NOTE_GAP_MS = 75;

/** What a touch sounds like in each world. Some worlds play their own notes, in time with a ball. */
const TOUCHES: Partial<Record<Look, Touch>> = {
  ants: { notes: [6, 8] },
  arcade: { drag: 90 },
  balloons: { notes: [13, 9], drag: 60 },
  beach: { notes: [2, 4, 6, 4, 2] },
  blossom: { notes: [10, 12, 14, 11], drag: 80 },
  breath: { notes: [0, 3, 5, 8] },
  bubbles: { notes: [15, 18], drag: 46 },
  candles: { notes: [11, 8, 5], drag: 70 },
  city: { notes: [6, 3, 0] },
  disco: { notes: [0, 5, 7, 10, 12] },
  dominoes: { notes: [7, 8, 9, 10, 11, 12] },
  ferment: { notes: [3, 9, 14] },
  ferro: { notes: [1, 4] },
  fireflies: { notes: [14, 17], drag: 60 },
  fish: { notes: [0, 1, 0, 1] },
  gears: { notes: [4, 5, 4, 5, 9], drag: 90 },
  glass: { notes: [17, 19, 14, 11] },
  globe: { notes: [15, 17, 16, 18, 14] },
  gold: { notes: [5, 10], drag: 60 },
  graffiti: { notes: [4, 4, 7] },
  hole: { notes: [12, 9, 6, 3, 0] },
  ice: { notes: [18, 15], drag: 120 },
  ink: { notes: [8, 5], drag: 110 },
  jelly: { notes: [9, 11, 13], drag: 70 },
  lamp: { notes: [5, 8, 10] },
  lanterns: { notes: [5, 7, 10], drag: 90 },
  lava: { notes: [0, 2], drag: 70 },
  life: { notes: [10, 13, 11, 15], drag: 80 },
  mandala: { notes: [5, 7, 10, 12, 15] },
  mirrors: { notes: [12, 15, 17, 20] },
  neon: { notes: [19, 2], drag: 130 },
  oil: { notes: [6, 9, 7], drag: 110 },
  pigeons: { notes: [6, 7, 9, 7] },
  popcorn: { notes: [11, 14, 12], drag: 80 },
  sea: { notes: [8, 10, 13], drag: 100 },
  shrooms: { notes: [10, 14, 17], drag: 70 },
  slosh: { notes: [7, 9, 6], drag: 90 },
  sloths: { notes: [5, 4, 2] },
  splat: { notes: [4, 1], drag: 80 },
  starlings: { notes: [9, 12, 10] },
  storm: { notes: [0, 1, 0] },
  studio: { notes: [0, 0, 5] },
  thread: { notes: [8, 10, 12] },
  wave: { notes: [1, 3, 5, 3, 0] },
};

export const dragOf = (look: Look | undefined): number => (look && TOUCHES[look]?.drag) || Infinity;

/** One of its notes, for a finger that slides on. */
export function playSlide(look: Look | undefined, side: number): void {
  const notes = (look && TOUCHES[look]?.notes) || [];
  if (notes.length === 0) return;
  sound.note({ step: notes[Math.floor(Math.random() * notes.length)], strength: 0.3, side });
}

/** `side` is from -1 on the left to 1 on the right. */
export function playTouch(look: Look | undefined, side: number): void {
  const notes = (look && TOUCHES[look]?.notes) || [];
  if (!sound.isOn()) return;
  notes.forEach((step, i) =>
    window.setTimeout(() => sound.note({ step, strength: 0.5, side }), i * NOTE_GAP_MS)
  );
}

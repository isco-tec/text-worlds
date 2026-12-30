import type { AddBlob } from '../shared/Drips.js';

interface Stream {
  x: number;
  /** When its first and last bits of honey leave the top, in seconds. */
  from: number;
  until: number;
  /** How high the honey under it stands. It rises while the letter fills. */
  level: number;
}

/** How long a bit of honey falls before it has gone this far, in screen pixels. */
export const START_SPEED = 520;
export const GRAVITY = 2400;
export const distanceAfter = (seconds: number): number =>
  START_SPEED * seconds + (GRAVITY * seconds * seconds) / 2;

/** Half the width of a stream, for each pixel of the letters' size. */
const WIDTH = { share: 0.019, smallest: 2.2 };
/** Blobs in a stream are this many times its half width apart, and this strong. */
const GAP = 1.1;
const STRENGTH = 0.85;
/** How far a stream reaches into the honey under it, for each pixel of the letters' size. */
const OVERLAP = 0.12;

/** The opening: one unbroken stream of honey into each part of a letter. */
export class HoneyPour {
  private streams = new Map<number, Stream>();
  private top = 0;

  start(top: number): void {
    this.top = top;
    this.streams = new Map();
  }

  /** A bit of honey that will leave at `time` for a place in this column. */
  plan(column: number, x: number, time: number, targetY: number): void {
    const { from = time, until = time, level = targetY } = this.streams.get(column) ?? {};
    this.streams.set(column, {
      x,
      from: Math.min(from, time),
      until: Math.max(until, time),
      level: Math.max(level, targetY),
    });
  }

  /** One has reached its place. */
  land(column: number, y: number): void {
    const stream = this.streams.get(column);
    if (stream) stream.level = Math.min(stream.level, y);
  }

  draw(time: number, fontSize: number, add: AddBlob): void {
    const width = Math.max(WIDTH.smallest, fontSize * WIDTH.share);
    for (const { x, from, until, level } of this.streams.values()) {
      if (time < from) continue;
      const head = Math.min(level + fontSize * OVERLAP, this.top + distanceAfter(time - from));
      const tail = time > until ? this.top + distanceAfter(time - until) : this.top;
      for (let y = tail; y < head; y += width * GAP) {
        const sway = Math.sin(y * 0.021 + time * 5 + x) * width * 0.35;
        const swell = 0.92 + 0.13 * Math.sin(y * 0.034 - time * 11 + x * 3);
        // It spreads out where it lands.
        const spread = 1 + 0.9 * Math.max(0, 1 - (head - y) / (width * 5)) ** 2;
        add(x + sway, y, width * swell * spread, STRENGTH);
      }
    }
  }
}

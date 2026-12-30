import { FIREWORK_COLOURS, type Light } from './glowColours.js';
import { FORMED_AFTER, type Area } from './GlowField.js';

interface Spot {
  x: number;
  y: number;
}

export interface ShowStep {
  /** Seconds, on the same clock as `restart`. */
  time: number;
  /** The part of the element that is left for the words, inside its padding. */
  area: Area;
  pointer: Spot | null;
  hasWords: boolean;
}

export interface ShowLaunch extends Spot {
  colour: Light;
}

/** Around the edges of the free area, so the words stay readable. */
const VOLLEY = [
  { x: 0.14, y: 0.12 },
  { x: 0.87, y: 0.42 },
  { x: 0.12, y: 0.6 },
  { x: 0.84, y: 0.9 },
  { x: 0.5, y: 0.06 },
] as const;
const VOLLEY_GAP = 0.2;
const STRAY = 0.12;
/** Between one volley and the next, in seconds. */
const REST = { shortest: 5, longest: 9 };
/** After the words have formed. */
const AFTER_OPENING = 0.4;
/** Quiet time after the pointer last moved, and after it leaves. */
const AFTER_MOVE = 2;
const AFTER_POINTER = 0.5;

const stray = (): number => (Math.random() - 0.5) * STRAY;

/** Decides when and where fireworks go off around the words. */
export class FireworkShow {
  private nextVolley: number = FORMED_AFTER + AFTER_OPENING;
  private waiting: Array<ShowLaunch & { at: number }> = [];
  private lastSpot: Spot | null = null;
  private quietUntil = 0;

  /** Begins again, for words that are only now being launched. */
  restart(time: number): void {
    this.nextVolley = time + FORMED_AFTER + AFTER_OPENING;
    this.quietUntil = 0;
    this.waiting = [];
  }

  /** The fireworks that go off now. */
  step({ time, area, pointer, hasWords }: ShowStep): ShowLaunch[] {
    const { lastSpot } = this;
    // A mouse left lying on the page is not playing with the words.
    const isMoving = pointer?.x !== lastSpot?.x || pointer?.y !== lastSpot?.y;
    if (pointer && isMoving) this.quietUntil = time + AFTER_MOVE;
    else if (isMoving || !hasWords) this.quietUntil = time + AFTER_POINTER;
    this.lastSpot = pointer && { x: pointer.x, y: pointer.y };

    if (time >= Math.max(this.nextVolley, this.quietUntil)) {
      this.waiting = VOLLEY.map(({ x, y }, i) => ({
        x: area.left + (x + stray()) * area.width,
        y: area.top + (y + stray()) * area.height,
        colour: FIREWORK_COLOURS[(i + 2) % FIREWORK_COLOURS.length],
        at: time + i * VOLLEY_GAP,
      }));
      this.nextVolley = time + REST.shortest + Math.random() * (REST.longest - REST.shortest);
    }
    const launches = this.waiting.filter(({ at }) => at <= time);
    this.waiting = this.waiting.filter(({ at }) => at > time);
    return launches;
  }
}

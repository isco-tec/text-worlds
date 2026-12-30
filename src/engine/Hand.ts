import type { Look } from '../looks.js';
import { Cursor } from './cursor/Cursor.js';
import { dragOf, playSlide, playTouch } from './touches.js';

export interface HandPlace {
  x: number;
  y: number;
  /** A finger is already on the place it touches, so nothing is drawn there. */
  isFinger?: boolean;
  /** The button, or the finger, is down. */
  isPressed?: boolean;
}

/** The visitor's mouse or finger: where it is, what it holds, and what it touches on its way. */
export class Hand {
  place: HandPlace | null = null;
  readonly cursor = new Cursor();
  private look: Look | undefined;
  private touchedAt: HandPlace | null = null;

  constructor(private readonly answer: (x: number, y: number) => void) {}

  setLook(look: Look | undefined): void {
    this.look = look;
    this.cursor.setLook(look);
  }

  /** `width` is that of the screen, to place the sound. */
  move(place: HandPlace | null, width: number): void {
    this.place = place;
    if (!place) this.cursor.leave();
    if (!place?.isPressed) this.touchedAt = null;
    const from = this.touchedAt;
    if (!place || !from) return;
    if (Math.hypot(place.x - from.x, place.y - from.y) < dragOf(this.look)) return;
    this.touchedAt = place;
    playSlide(this.look, (place.x / width) * 2 - 1);
    this.answer(place.x, place.y);
  }

  press(x: number, y: number, width: number): void {
    this.touchedAt = { x, y };
    this.cursor.press();
    playTouch(this.look, (x / width) * 2 - 1);
    this.answer(x, y);
  }

  draw(ctx: CanvasRenderingContext2D, elapsedMs: number, isBare: boolean): void {
    if (!this.place || (this.place.isFinger && !isBare)) return;
    this.cursor.draw(ctx, this.place, Math.min(0.05, elapsedMs / 1000), isBare);
  }
}

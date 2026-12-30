import type { Look } from '../../looks.js';
import { drawGlow } from './drawGlow.js';
import type { CursorArt } from './pen.js';

/** On the screen, for a sheet of 48. */
const SIZE = 54;
const SHEET = 48;
/** Full turns lean this far, and at this speed in pixels per second. */
const MOST_LEAN = 0.5;
const LEAN_PER_SPEED = 0.00042;
const SPRING = { pull: 210, drag: 15 };

interface Place {
  x: number;
  y: number;
}

/** A spring that swings back to where it should be. */
interface Swing {
  now: number;
  speed: number;
}

function swing({ now, speed }: Swing, goal: number, seconds: number): Swing {
  const next = (speed + (goal - now) * SPRING.pull * seconds) * Math.exp(-SPRING.drag * seconds);
  return { now: now + next * seconds, speed: next };
}

function pictureOf({ body }: CursorArt): HTMLImageElement {
  const picture = new Image();
  const size = SIZE * 3;
  picture.src = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-3 -3 54 54" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`
  )}`;
  return picture;
}

/** The thing in the visitor's hand. It leans when it moves, and gives in when it is pressed. */
export class Cursor {
  private art: CursorArt | null = null;
  private picture: HTMLImageElement | null = null;
  private wanted: Look | undefined;
  private isMissing = false;
  private before: Place | null = null;
  private lean: Swing = { now: 0, speed: 0 };
  private squash: Swing = { now: 0, speed: 0 };

  /** Worlds without a thing of their own here draw their pointer themselves. */
  setLook(look: Look | undefined): void {
    this.wanted = look;
    this.art = null;
    this.picture = null;
    this.isMissing = false;
    if (!look) return;
    import('./art.js').then(
      ({ findArt }) => {
        const art = this.wanted === look ? findArt(look) : undefined;
        if (!art) return;
        this.art = art;
        this.picture = pictureOf(art);
        // Some pages forbid pictures made on the spot.
        this.picture.onerror = () => {
          this.isMissing = this.wanted === look;
        };
      },
      // The page works without it, and a plain light still shows the place.
      () => {
        this.isMissing = this.wanted === look;
      }
    );
  }

  press(): void {
    this.squash = { ...this.squash, speed: this.squash.speed + 11 };
  }

  /** `isBare` is for looks where nothing else shows the pointer. */
  draw(ctx: CanvasRenderingContext2D, place: Place, seconds: number, isBare: boolean): void {
    const { art, picture } = this;
    if (!art || !picture?.complete || picture.naturalWidth === 0) {
      if (isBare || this.isMissing) drawGlow(ctx, place);
      return;
    }
    const speed = this.before && seconds > 0 ? (place.x - this.before.x) / seconds : 0;
    const goal = Math.max(-MOST_LEAN, Math.min(MOST_LEAN, speed * LEAN_PER_SPEED));
    this.before = { ...place };
    this.lean = swing(this.lean, goal, seconds);
    this.squash = swing(this.squash, 0, seconds);
    const scale = SIZE / SHEET;
    const [tipX, tipY] = art.tip;
    ctx.save();
    ctx.translate(place.x, place.y);
    ctx.rotate(this.lean.now - this.squash.now * 0.5);
    ctx.scale(scale * (1 - this.squash.now * 0.35), scale * (1 - this.squash.now * 0.35));
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 9;
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 5;
    ctx.drawImage(picture, -tipX - 3, -tipY - 3, SIZE, SIZE);
    ctx.restore();
  }

  /** The pointer left. It must not lean when it comes back somewhere else. */
  leave(): void {
    this.before = null;
  }
}

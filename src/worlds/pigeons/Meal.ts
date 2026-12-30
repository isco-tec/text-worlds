import { Rows } from '../shared/Rows.js';

interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  seed: number;
  /** Where on the roof it comes to lie. */
  floor: number;
  /** Seconds since it lies there, or 0 while it falls. */
  lies: number;
}

const MOST_CRUMBS = 90;
const EACH_THROW = 11;
/** Nobody waits for the last crumbs forever. */
const LASTS_SECONDS = 9;

/** Bread that someone threw: it falls onto the roof, lies there, and is eaten. */
export class Meal {
  readonly rows = new Rows<4>(4, MOST_CRUMBS);
  private crumbs: readonly Crumb[] = [];

  get isServed(): boolean {
    return this.crumbs.length > 0;
  }

  /** `unit` is about the size of a pigeon. The roof goes from `top` to `bottom`. */
  serve(x: number, y: number, unit: number, roof: { top: number; bottom: number }): void {
    const thrown = Array.from({ length: EACH_THROW }, (): Crumb => {
      const seed = Math.random();
      return {
        x,
        y,
        vx: (Math.random() - 0.5) * unit * 15,
        vy: -unit * (3 + 7 * Math.random()),
        size: unit * (0.13 + 0.12 * Math.random()),
        seed,
        floor: roof.top + (roof.bottom - roof.top) * Math.random(),
        lies: 0,
      };
    });
    this.crumbs = [...thrown, ...this.crumbs].slice(0, MOST_CRUMBS);
  }

  /** Some crumb on the roof for a hungry pigeon. The same `seed` finds the same one again. */
  find(seed: number): Readonly<{ x: number; floor: number }> | null {
    const { crumbs } = this;
    return crumbs[Math.floor(seed * crumbs.length)] ?? null;
  }

  /** Someone pecks here, and the nearest crumb gets smaller. */
  peck(x: number, unit: number, seconds: number): void {
    this.crumbs = this.crumbs
      .map((crumb) =>
        crumb.lies > 0 && Math.abs(crumb.x - x) < unit
          ? { ...crumb, size: crumb.size - unit * 0.035 * seconds }
          : crumb
      )
      .filter(({ size }) => size > unit * 0.06);
  }

  step(seconds: number, unit: number, width: number): void {
    const fall = unit * 34;
    this.crumbs = this.crumbs
      .map((crumb) => {
        if (crumb.lies > 0) return { ...crumb, lies: crumb.lies + seconds };
        const vy = crumb.vy + fall * seconds;
        const y = crumb.y + vy * seconds;
        const x = Math.min(width - unit, Math.max(unit, crumb.x + crumb.vx * seconds));
        if (y < crumb.floor) return { ...crumb, x, y, vy };
        // It hops once, and then it lies still.
        return vy > unit * 9
          ? { ...crumb, x, y: crumb.floor, vx: crumb.vx * 0.4, vy: -vy * 0.28 }
          : { ...crumb, x, y: crumb.floor, lies: 0.001 };
      })
      .filter(({ lies }) => lies < LASTS_SECONDS);
    this.rows.clear();
    this.crumbs.forEach(({ x, y, size, seed }) => this.rows.add(x, y, size, seed));
  }
}

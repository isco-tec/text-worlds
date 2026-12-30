/** Draws one round bit of liquid. */
export type AddBlob = (x: number, y: number, radius: number, weight?: number) => void;
/** For blobs in a row, which add up. */
export const IN_A_ROW = 0.45;

interface Drip {
  /** Where it hangs from. */
  x: number;
  y: number;
  /** Half the width of its thick end. */
  radius: number;
  /** How long it gets before the drop lets go. */
  reach: number;
  length: number;
  speed: number;
  age: number;
  /** Seconds since the drop let go. */
  fallen: number;
  /** A dollop on the wall, which gets smaller while it runs down. 0 for a drip from a letter. */
  dollop: number;
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface Edge {
  x: number;
  y: number;
}

const GRAVITY = 1500;
const MOST = { drips: 22, drops: 60 };
/** Seconds between two drips. */
const PAUSE = { shortest: 0.15, longest: 0.7 };
/** How long what is left of a drip takes to go back into the letter. */
const SHRINK_TIME = 0.7;
const MOST_IN_THREAD = 140;
const between = (from: number, to: number): number => from + Math.random() * (to - from);

/** Finds places at the bottom of the letters, where liquid can hang. */
export function findEdges(xs: Float32Array, ys: Float32Array, spacing: number): Edge[] {
  const cell = Math.max(1, spacing * 1.6);
  const key = (column: number, row: number): number => row * 100_000 + column;
  const filled = new Set(
    Array.from(xs, (x, i) => key(Math.floor(x / cell), Math.floor(ys[i] / cell)))
  );
  const isEmptyBelow = (x: number, y: number): boolean => {
    const column = Math.floor(x / cell);
    const row = Math.floor(y / cell);
    return [1, 2, 3, 4].every((step) => !filled.has(key(column, row + step)));
  };
  return Array.from(xs, (x, i) => ({ x, y: ys[i] })).filter(({ x, y }) => isEmptyBelow(x, y));
}

/** Liquid on its way down: slow drips that let go, and small drops that fly off. */
export class Drips {
  private drips: Drip[] = [];
  private drops: Drop[] = [];
  private edges: Edge[] = [];
  private fontSize = 1;
  private untilNext = 0;

  setEdges(edges: Edge[], fontSize: number): void {
    this.edges = edges;
    this.fontSize = fontSize;
    this.drips = this.drips.filter(({ dollop }) => dollop > 0);
  }

  /** Throws a few small drops, mostly upwards or along a direction. */
  splash(x: number, y: number, count: number, toX = 0, toY = -1): void {
    const unit = this.unit;
    const added = Array.from({ length: count }, () => ({
      x,
      y,
      vx: (toX * between(20, 260) + between(-190, 190)) * unit,
      vy: (toY * between(80, 420) + between(-90, 60)) * unit,
      radius: between(2.6, 7) * unit,
    }));
    this.drops = [...this.drops, ...added].slice(-MOST.drops);
  }

  /** A spoonful on the wall. */
  dollop(x: number, y: number): void {
    const radius = 26 * this.unit;
    this.add({ x, y, radius: radius * 0.42, reach: radius * between(5, 9), dollop: radius });
  }

  step(seconds: number, isFlowing: boolean, height: number): void {
    this.untilNext -= seconds;
    if (isFlowing && this.untilNext <= 0 && this.edges.length > 0) this.startDrip();
    for (const drip of this.drips) this.run(drip, seconds);
    for (const drop of this.drops) {
      drop.vy += GRAVITY * seconds;
      drop.x += drop.vx * seconds;
      drop.y += drop.vy * seconds;
    }
    this.drips = this.drips.filter(
      ({ fallen, y, length }) => fallen < SHRINK_TIME || y + length < height + 60
    );
    this.drops = this.drops.filter(({ y }) => y < height + 60);
  }

  draw(add: AddBlob): void {
    for (const drip of this.drips) this.drawDrip(drip, add);
    for (const { x, y, vy, radius } of this.drops) {
      add(x, y, radius);
      add(x, y - Math.min(radius * 1.4, vy * 0.008), radius * 0.7);
    }
  }

  private get unit(): number {
    return Math.min(1.3, 0.45 + this.fontSize / 420);
  }

  private startDrip(): void {
    this.untilNext = between(PAUSE.shortest, PAUSE.longest);
    // The lowest of a few, because liquid runs to the lowest point before it hangs.
    const near = Array.from(
      { length: 3 },
      () => this.edges[Math.floor(Math.random() * this.edges.length)]
    );
    const edge = near.reduce((low, next) => (next.y > low.y ? next : low));
    const isTaken = this.drips.some(({ x }) => Math.abs(x - edge.x) < this.fontSize * 0.09);
    if (isTaken || this.drips.length >= MOST.drips) return;
    const radius = this.fontSize * between(0.018, 0.034) + 1.2;
    this.add({ ...edge, radius, reach: this.fontSize * between(0.14, 0.8) + 14, dollop: 0 });
  }

  private add(drip: Pick<Drip, 'x' | 'y' | 'radius' | 'reach' | 'dollop'>): void {
    this.drips = [...this.drips, { ...drip, length: 0, speed: 0, age: 0, fallen: 0 }].slice(
      -MOST.drips
    );
  }

  /** Slow and slower at first, then the drop is too heavy and lets go. */
  private run(drip: Drip, seconds: number): void {
    drip.age += seconds;
    if (drip.fallen > 0 || drip.length >= drip.reach) {
      drip.fallen += seconds;
      drip.speed += GRAVITY * Math.min(1, drip.fallen * 3) * seconds;
    } else {
      const done = drip.length / drip.reach;
      drip.speed = drip.reach * (0.05 + 0.2 * Math.sin(Math.PI * Math.min(1, done * 0.8 + 0.1)));
    }
    drip.length += drip.speed * seconds;
  }

  private drawDrip(drip: Drip, add: AddBlob): void {
    const { x, y, radius, reach, length, fallen, dollop, age } = drip;
    const grown = Math.min(1, length / (reach * 0.5));
    const left = Math.max(0, 1 - fallen / SHRINK_TIME);
    if (dollop > 0 && left > 0) {
      const size = dollop * Math.min(1, age * 9) * (1 - 0.45 * grown) * left ** 0.5;
      add(x, y, size);
      add(x - size * 0.5, y + size * 0.12, size * 0.72);
      add(x + size * 0.46, y + size * 0.2, size * 0.66);
    }
    // The thread. Once the drop has gone, what is left of it creeps back up.
    const threadLength = fallen > 0 ? reach * left : length;
    // Close enough together that the thinnest part is still one line, and not beads.
    const gap = radius * 0.42;
    const steps = Math.min(MOST_IN_THREAD, Math.floor(threadLength / gap));
    for (let i = 0; i <= steps; i++) {
      const at = i / Math.max(1, steps);
      const base = Math.max(0, 1 - at * 4) * 0.75;
      const thin = 0.62 - 0.22 * grown * Math.sin(Math.PI * at);
      add(x, y + i * gap, radius * (thin + base) * (0.35 + 0.65 * left), 0.62);
    }
    if (fallen > 0 && left > 0) add(x, y + threadLength, radius * 0.85 * left);
    const bulb = radius * (0.7 + 0.62 * grown);
    add(x, y + length, bulb);
    add(x, y + length - bulb * 0.8, bulb * 0.72);
  }
}

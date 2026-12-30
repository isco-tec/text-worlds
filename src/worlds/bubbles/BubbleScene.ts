import type { TextTargets } from '../../glow/sampleTargets.js';
import type { Sampling } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { SHOW_FRAGMENT } from '../shared/glsl.js';
import { InkScene } from '../shared/InkScene.js';
import { PIECE_VERTEX, Pieces } from '../shared/Pieces.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { BUBBLE_FRAGMENT, BUBBLE_VERTEX, DROP_FRAGMENT, GARDEN_FRAGMENT } from './bubbleShaders.js';

interface Bubble {
  /** Its place in the words. */
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  seed: number;
  /** When it is blown. */
  bornAt: number;
  /** How much it wobbles now. */
  wobble: number;
}

const MOST_BUBBLES = 900;
const MOST_FREE = 26;
const BLOW = { first: 0.1, lasts: 2.6 };
/** Tries to fit bubbles of falling size between the ones that are already there. */
const PACKING = { biggest: 0.07, smallest: 0.017, overlap: 0.86 };

/** Soap bubbles that are blown in and stick together as words. The finger bursts them. */
export class BubbleScene extends InkScene {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(3.5, fontSize * 0.017),
    jitter: 0.9,
    most: 5000,
    isInked: true,
  };
  protected readonly introSeconds = 4.6;
  private bubbles: Bubble[] = [];
  private readonly rows = new Rows<8>(8, MOST_BUBBLES + MOST_FREE);
  private readonly drops = new Pieces({ most: 420, gravity: 420, air: 2.4, fades: 0.3 });

  static create(size: WorldSize): BubbleScene | null {
    const painter = Easel.create({
      targets: { garden: { scale: 3, isPlain: true } },
      covers: { garden: GARDEN_FRAGMENT, show: SHOW_FRAGMENT },
      crowds: {
        bubbles: { vertex: BUBBLE_VERTEX, fragment: BUBBLE_FRAGMENT },
        drops: { vertex: PIECE_VERTEX, fragment: DROP_FRAGMENT },
      },
    });
    return painter && new BubbleScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean, targets: TextTargets): void {
    const { age } = this;
    const placed = this.pack(targets);
    const { first, lasts } = isNew ? BLOW : { first: 0, lasts: 0.7 };
    this.bubbles = placed.map(({ x, y, size }, i) => ({
      homeX: x,
      homeY: y,
      ...this.blownAt(y),
      size,
      seed: Math.random(),
      bornAt: age + first + ((i * 0.618) % 1) * lasts,
      wobble: 0.2,
    }));
  }

  /** Big ones first, then smaller and smaller ones in what is left. */
  private pack({ xs, ys }: TextTargets): Array<{ x: number; y: number; size: number }> {
    const { fontSize } = this;
    const biggest = fontSize * PACKING.biggest;
    const placed: Array<{ x: number; y: number; size: number }> = [];
    const cells = new Map<string, number[]>();
    const keyOf = (x: number, y: number): string =>
      `${Math.floor(x / biggest / 2)},${Math.floor(y / biggest / 2)}`;
    const roomAt = (x: number, y: number): number => {
      let room = Math.min(biggest, this.depthAt(x, y) + fontSize * 0.012);
      for (let dx = -1; dx <= 1; dx++)
        for (let dy = -1; dy <= 1; dy++)
          cells.get(keyOf(x + dx * biggest * 2, y + dy * biggest * 2))?.forEach((i) => {
            const other = placed[i];
            room = Math.min(
              room,
              Math.hypot(other.x - x, other.y - y) - other.size * PACKING.overlap
            );
          });
      return room;
    };
    for (const share of [0.72, 0.5, 0.34, 0.24])
      for (let i = 0; i < xs.length && placed.length < MOST_BUBBLES; i++) {
        const size = roomAt(xs[i], ys[i]);
        if (size < Math.max(fontSize * PACKING.smallest, biggest * share)) continue;
        const key = keyOf(xs[i], ys[i]);
        cells.set(key, [...(cells.get(key) ?? []), placed.length]);
        placed.push({ x: xs[i], y: ys[i], size });
      }
    return placed;
  }

  private blownAt(homeY: number): Pick<Bubble, 'x' | 'y' | 'vx' | 'vy'> {
    const { height } = this.field.size;
    return {
      x: -40,
      y: homeY * 0.4 + height * (0.45 + Math.random() * 0.2),
      vx: 500 + Math.random() * 700,
      vy: (Math.random() - 0.6) * 300,
    };
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.pop(x, y, this.fontSize * 0.36);
  }

  private pop(x: number, y: number, reach: number): void {
    const { age, drops, unit } = this;
    this.bubbles.forEach((bubble) => {
      const far = Math.hypot(bubble.x - x, bubble.y - y);
      if (age < bubble.bornAt || far > reach + bubble.size * 0.5) {
        // The ones around it shake.
        if (far < reach * 2.4) bubble.wobble = Math.max(bubble.wobble, 0.16);
        return;
      }
      drops.throw({
        x: bubble.x,
        y: bubble.y,
        count: 6,
        speed: 190 * unit,
        spread: bubble.size,
        size: [1.2 * unit, 3 * unit],
        lasts: [0.25, 0.7],
      });
      Object.assign(bubble, this.blownAt(bubble.homeY), {
        bornAt: age + 0.7 + Math.random() * 1.6,
        wobble: 0.2,
      });
    });
  }

  protected advance(seconds: number): void {
    const { hand, rows, age, drops } = this;
    if (hand.presence > 0.5 && Math.hypot(hand.vx, hand.vy) > 90)
      this.pop(hand.x, hand.y, this.fontSize * 0.045);
    rows.clear();
    this.addFree();
    const drag = Math.exp(-3.4 * seconds);
    for (const bubble of this.bubbles) {
      const since = age - bubble.bornAt;
      if (since < 0) continue;
      this.float(bubble, since, seconds, drag);
      const grown = Math.min(1, since / 0.35);
      const shake = bubble.wobble * Math.sin(age * 17 + bubble.seed * 40) * 0.6;
      rows.add(
        bubble.x,
        bubble.y,
        bubble.size * grown,
        bubble.seed,
        shake,
        bubble.seed * 6 + age * 0.4,
        0
      );
    }
    drops.step(seconds, this.field.size.height);
  }

  private float(bubble: Bubble, since: number, seconds: number, drag: number): void {
    const { time, fontSize } = this;
    const pull = Math.min(1, Math.max(0, since - 0.25) / 1.5) * 15;
    const sway = Math.sin(time * 0.9 + bubble.homeX / (fontSize * 0.7)) * fontSize * 0.007;
    const drift = Math.sin(time * 1.7 + bubble.seed * 50) * fontSize * 0.0035;
    bubble.vx = (bubble.vx + (bubble.homeX + drift - bubble.x) * pull * seconds) * drag;
    bubble.vy = (bubble.vy + (bubble.homeY + sway - bubble.y) * pull * seconds) * drag;
    bubble.x += bubble.vx * seconds;
    bubble.y += bubble.vy * seconds;
    bubble.wobble *= Math.exp(-1.9 * seconds);
  }

  /** Bubbles that only pass by. */
  private addFree(): void {
    const { width, height } = this.field.size;
    for (let i = 0; i < MOST_FREE; i++) {
      const seed = (i * 0.618) % 1;
      const t = (this.time * (0.018 + 0.02 * seed) + i * 0.137) % 1;
      const x = ((i * 0.377) % 1) * width + Math.sin(this.time * 0.4 + i) * 34;
      const y = height * (1.1 - 1.25 * t);
      const size = (7 + 34 * seed * seed) * this.unit;
      this.rows.add(x, y, size, seed, 0.03 * Math.sin(this.time * 2 + i), i, 0);
    }
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, drops } = this;
    painter.cover('garden', { to: 'garden' });
    painter.cover('show', { from: { uScene: 'garden' } });
    painter.quads('bubbles', rows, { mix: 'over', isOnTop: true });
    painter.quads('drops', drops.rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

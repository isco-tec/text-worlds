import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { FERRO_FRAGMENT, SPIKE_FRAGMENT, SPIKE_VERTEX } from './ferroShaders.js';

interface Spike {
  x: number;
  y: number;
  /** Shorter near the edge of a letter. */
  full: number;
  seed: number;
  /** When it is read, from 0 to 1. */
  order: number;
}

const MOST_SPIKES = 2600;
const TALL = 0.19;
/** When the spikes start to rise, and how long that takes from the first letter to the last. */
const RISE = { at: 1.7, lasts: 1.1, each: 0.7 };

/** Magnetic liquid in a white studio. Its spikes follow the finger, and a tap makes them jump. */
export class FerroScene extends InkScene {
  protected readonly introSeconds = RISE.at + RISE.lasts + RISE.each;
  private spikes: readonly Spike[] = [];
  private readonly rows = new Rows<8>(8, MOST_SPIKES);

  static create(size: WorldSize): FerroScene | null {
    const painter = Easel.create({
      covers: { pool: FERRO_FRAGMENT },
      crowds: { spikes: { vertex: SPIKE_VERTEX, fragment: SPIKE_FRAGMENT } },
    });
    return painter && new FerroScene(size, painter);
  }

  private get gap(): number {
    return Math.max(6, this.fontSize * 0.054);
  }

  protected override lettersChanged(): void {
    const { gap } = this;
    const { width, height } = this.field.size;
    const found: Spike[] = [];
    // Every other row is moved by half a step: spikes push each other into this pattern.
    for (let row = 0, y = gap; y < height; row++, y += gap * 0.72)
      for (let column = 0; column * gap < width; column++) {
        const x = (column + (row % 2) * 0.5) * gap + (Math.random() - 0.5) * gap * 0.22;
        const depth = this.depthAt(x, y) / this.fontSize;
        if (depth < 0.008) continue;
        const full = 0.34 + 0.66 * Math.min(1, depth / 0.045);
        found.push({ x, y, full, seed: Math.random(), order: this.readAt(x, y) });
      }
    this.spikes = found.slice(0, MOST_SPIKES);
  }

  protected advance(): void {
    const { rows, spikes, fontSize, gap, hand, age, time } = this;
    rows.clear();
    const reach = fontSize * 0.42;
    for (const { x, y, full, seed, order } of spikes) {
      const grown = Math.min(1, Math.max(0, (age - RISE.at - order * RISE.lasts) / RISE.each));
      if (grown === 0) continue;
      const dx = hand.x - x;
      const dy = hand.y - y;
      const pull = Math.exp(-(dx * dx + dy * dy) / (reach * reach)) * hand.presence;
      const breath = 0.88 + 0.12 * Math.sin(time * 1.7 + x * 0.012 + seed);
      // A quick start that swings a little too far, as a spring does.
      const spring = 1 - Math.exp(-5 * grown) * Math.cos(grown * 9);
      const tall = TALL * fontSize * full * breath * spring * (1 + pull * 0.95 + this.jump(x, y));
      const lean = (pull * 1.5) / reach;
      rows.add(x, y, Math.max(0, tall), gap * 0.6, dx * lean, dy * lean * 0.7, seed);
    }
  }

  /** How much a tap makes a spike jump. It runs outwards, and swings before it settles. */
  private jump(x: number, y: number): number {
    return this.taps.reduce((sum, tap) => {
      if (tap.age > 2.5) return sum;
      const far = Math.hypot(tap.x - x, tap.y - y) / this.fontSize;
      const since = tap.age - far * 0.42;
      return since < 0 ? sum : sum + Math.exp(-since * 3.2) * Math.sin(since * 13) * 1.7;
    }, 0);
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.cover('pool');
    painter.quads('spikes', rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

import type { Sampling } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import {
  CINEMA_FRAGMENT,
  CORN_FRAGMENT,
  CORN_VERTEX,
  POT_FRAGMENT,
  POT_VERTEX,
} from './popcornShaders.js';
import { PAN_DEPTH, PopcornField } from './PopcornField.js';

const MOST_PIECES = 1500;
const MOST_EXTRA = 300;
/** Corn that stays in the pan. */
const PILE = 150;
const PILE_POPS = { first: 1.6, lasts: 2.6 };

/** Corn that pops out of a pan and into words, on a cinema counter. */
export class PopcornScene extends InkScene<PopcornField> {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(4.5, fontSize * 0.034),
    jitter: 0.9,
    most: MOST_PIECES,
  };
  /** Pieces lower than this above the opening are still partly in the pan. */
  private static readonly NEAR_PAN = 14;
  protected readonly introSeconds = 5.2;
  private readonly rows = new Rows<8>(8, MOST_PIECES + MOST_EXTRA);
  /** What is in the pan, or on its way out of it. The front of the pan hides its lower part. */
  private readonly panRows = new Rows<8>(8, MOST_PIECES + MOST_EXTRA + PILE);
  private readonly pot = new Rows<4>(4, 1);
  private readonly pile = Array.from({ length: PILE }, (_, i) => {
    const turn = Math.random() * Math.PI * 2;
    const out = Math.sqrt(Math.random()) * 0.9;
    const back = i / PILE;
    const deep = Math.sqrt(1 - out * out * Math.cos(turn) ** 2) * (back * 2 - 1);
    return { x: Math.cos(turn) * out, y: deep * 0.85, seed: Math.random(), turn: turn * 3 };
  });
  private heat = 0;

  static create(size: WorldSize): PopcornScene | null {
    const painter = Easel.create({
      covers: { cinema: CINEMA_FRAGMENT },
      crowds: {
        corn: { vertex: CORN_VERTEX, fragment: CORN_FRAGMENT },
        pot: { vertex: POT_VERTEX, fragment: POT_FRAGMENT },
      },
    });
    return painter && new PopcornScene(size, painter, new PopcornField(size));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.field.explode(x, y, this.unit);
    this.heat = 1;
  }

  protected advance(seconds: number): void {
    const { field } = this;
    field.setArea(this.area);
    field.tick(seconds, this.pointer);
    this.rows.clear();
    this.panRows.clear();
    this.fillPan();
    const waiting = this.showWords();
    this.showExtras();
    const goal = waiting > 0 ? 1 : 0.35;
    this.heat += (goal - this.heat) * Math.min(1, seconds * 1.5);
  }

  /** Kernels at first. They pop as well, and stay there as a heap. */
  private fillPan(): void {
    const { field, panRows, pile, age, time, heat, unit } = this;
    const { x, y, wide } = field.pan;
    pile.forEach((one) => {
      const popped = (age - PILE_POPS.first - one.seed * PILE_POPS.lasts) / 0.15;
      const puff = Math.min(1, Math.max(0, popped));
      const shake = Math.abs(Math.sin(time * (9 + one.seed * 8) + one.seed * 60)) * heat * 5 * unit;
      // The heap is higher in the middle.
      const heap = puff * wide * 0.13 * (1 - one.x * one.x) * (0.62 - 0.55 * one.y);
      const size = wide * (0.05 + 0.045 * puff);
      const lies = y + one.y * wide * PAN_DEPTH - heap - shake;
      panRows.add(x + one.x * wide * 0.9, lies, size, one.turn, one.seed, puff);
    });
  }

  /** Returns how many still wait in the pan. */
  private showWords(): number {
    const { field, rows, panRows, spacing } = this;
    const size = spacing * 0.8;
    const kernel = field.pan.wide * 0.042;
    let waiting = 0;
    for (let i = 0; i < field.count; i++) {
      const [x, y, turn, seed, puff] = [
        field.x[i],
        field.y[i],
        field.turn[i],
        field.seed[i],
        field.puff[i],
      ];
      if (field.isKernel(i)) {
        waiting += 1;
        panRows.add(x, y, kernel, turn, seed, puff);
        continue;
      }
      const jolt = 1 + 0.45 * Math.sin(Math.min(1, puff) * Math.PI);
      const grown = size * (0.82 + 0.4 * seed) * jolt;
      const wide = field.isHome(i) ? grown : Math.max(kernel, grown * (0.6 + 0.4 * field.rise(y)));
      const isInPan = !field.isHome(i) && y > field.pan.y - PopcornScene.NEAR_PAN;
      (isInPan ? panRows : rows).add(x, y, wide, turn, seed, puff);
    }
    return waiting;
  }

  private showExtras(): void {
    const { field, rows, panRows, spacing } = this;
    const { pan } = field;
    field.extras.forEach(({ x, y, vy, size, turn, seed }) => {
      const isInside = Math.abs(x - pan.x) < pan.wide * 0.95;
      const isBehind = isInside && y > pan.y - PopcornScene.NEAR_PAN;
      // What falls back into the pan is gone in the heap.
      if (isBehind && vy > 0 && y > pan.y + pan.wide * 0.12) return;
      const wide = Math.max(pan.wide * 0.075, spacing * 1.05 * (0.6 + 0.4 * field.rise(y))) * size;
      (isBehind ? panRows : rows).add(x, y, wide, turn, seed, 1);
    });
  }

  private showCorn(rows: Rows<8>): void {
    const { painter } = this;
    painter.quads('corn', rows, { mix: 'over', isOnTop: true, dials: { uShadow: 1 } });
    painter.quads('corn', rows, {
      mix: 'over',
      isOnTop: true,
      isSent: true,
      dials: { uShadow: 0 },
    });
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, panRows, pot, field, heat } = this;
    const { x, y, wide } = field.pan;
    painter.cover('cinema', { dials: { uPan: new Float32Array([x, y, wide, heat]) } });
    this.showCorn(panRows);
    pot.clear();
    pot.add(x, y, wide, heat);
    painter.quads('pot', pot, { mix: 'over', isOnTop: true });
    this.showCorn(rows);
    return painter.canvas;
  }
}

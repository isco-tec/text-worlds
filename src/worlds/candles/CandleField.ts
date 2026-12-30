import type { Targets } from '../../glow/ParticleField.js';
import { DustField } from '../shared/DustField.js';

/** Seconds it takes one flame to catch from the one before it, all along the words. */
const LIGHTING = { waits: 0.7, lasts: 2.6 };
/** Seconds a candle stays dark after it was blown out. */
const DARK = { least: 1.3, most: 1.7 };

export interface Puff {
  x: number;
  y: number;
  age: number;
  seed: number;
}

const PUFF_SECONDS = 2.6;
const MOST_PUFFS = 700;

/** Candles that stand in the letters. Each is lit, or has just been blown out. */
export class CandleField extends DustField {
  seed: Float32Array = new Float32Array();
  /** From 0, out, to 1, burning. */
  flame: Float32Array = new Float32Array();
  puffs: readonly Puff[] = [];
  private lightAt: Float32Array = new Float32Array();
  private time = 0;

  /** The order in which candles stand from the back to the front. */
  order: Int32Array = new Int32Array();

  plant(targets: Targets, isNew: boolean, whenRead: (x: number, y: number) => number): void {
    super.setTargets(targets);
    this.x.set(targets.xs);
    this.y.set(targets.ys);
    const { count } = this;
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.flame = new Float32Array(count);
    const since = this.time + (isNew ? LIGHTING.waits : 0);
    const lasts = isNew ? LIGHTING.lasts : 0.5;
    this.lightAt = Float32Array.from(
      { length: count },
      (_, i) => since + whenRead(targets.xs[i], targets.ys[i]) * lasts
    );
    this.order = Int32Array.from({ length: count }, (_, i) => i).sort(
      (a, b) => targets.ys[a] - targets.ys[b]
    );
  }

  /** Blows out what is near. The candles at the edge light up again first. */
  blow(x: number, y: number, reach: number): void {
    const blown: Puff[] = [];
    for (let i = 0; i < this.count; i++) {
      const far = Math.hypot(this.targetX[i] - x, this.targetY[i] - y);
      if (far > reach * (0.75 + 0.35 * this.seed[i])) continue;
      const wasLit = this.flame[i] > 0.4;
      this.lightAt[i] = Math.max(
        this.lightAt[i],
        this.time + DARK.least + (1 - far / reach) * DARK.most + this.seed[i] * 0.4
      );
      if (!wasLit) continue;
      this.flame[i] = 0;
      for (let k = 0; k < 4; k++)
        blown.push({ x: this.targetX[i], y: this.targetY[i], age: -k * 0.12, seed: Math.random() });
    }
    this.puffs = [...blown, ...this.puffs].slice(0, MOST_PUFFS);
  }

  tick(seconds: number): void {
    this.time += seconds;
    for (let i = 0; i < this.count; i++) {
      const isLit = this.time >= this.lightAt[i];
      this.flame[i] = isLit ? Math.min(1, this.flame[i] + seconds * 3.4) : 0;
    }
    this.puffs = this.puffs
      .map((puff) => ({ ...puff, age: puff.age + seconds }))
      .filter(({ age }) => age < PUFF_SECONDS);
  }

  /** How far each puff has come, from 0 to 1. */
  static progress(puff: Puff): number {
    return Math.max(0, puff.age / PUFF_SECONDS);
  }
}

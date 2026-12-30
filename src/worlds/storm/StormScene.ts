import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { STORM_FRAGMENT } from './stormShaders.js';

const GLOW = [0.035, 0.18];
/** Pieces of the main stroke, and of all its branches together. */
const TRUNK = 13;
const TWIGS = 11;
/** Seconds between two strikes that come on their own. */
const REST = { least: 4, more: 4 };

/** Letters of cloud over a wet plain. Lightning strikes where someone taps, and runs through the words. */
export class StormScene extends InkScene {
  protected readonly introSeconds = 3.8;
  private readonly bolts = new Float32Array((TRUNK + TWIGS) * 4);
  private struck = { x: 0, y: 0, age: 1000 };
  private next = 6;

  static create(size: WorldSize): StormScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 1.25 } },
      covers: {
        storm: STORM_FRAGMENT,
        finish: finishShader({ glow: [0.3, 0.32], corners: 0.4 }),
      },
      glow: GLOW,
    });
    return painter && new StormScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.strike(x, y);
  }

  private strike(x: number, y: number): void {
    this.struck = { x, y, age: 0 };
    this.next = REST.least + Math.random() * REST.more;
    let x0 = x + (Math.random() - 0.5) * this.field.size.width * 0.35;
    let y0 = -20;
    const startX = x0;
    for (let i = 0; i < TRUNK; i++) {
      const part = (i + 1) / TRUNK;
      const wild = (1 - part) * this.fontSize * 0.2;
      const x1 = startX + (x - startX) * part + (Math.random() - 0.5) * wild;
      const y1 = -20 + (y + 20) * part;
      this.bolts.set([x0, y0, x1, y1], i * 4);
      [x0, y0] = [x1, y1];
    }
    this.branch();
  }

  /** Branches leave the main stroke on their way down, and end in the air. */
  private branch(): void {
    const { bolts, fontSize } = this;
    let from = 0;
    for (let i = 0; i < TWIGS; i++) {
      const isNew = i % 3 === 0;
      if (isNew) from = Math.floor(Math.random() * (TRUNK - 3)) + 1;
      const start = (isNew ? from : TRUNK + i - 1) * 4;
      const [x0, y0] = isNew
        ? [bolts[start], bolts[start + 1]]
        : [bolts[start + 2], bolts[start + 3]];
      const side = i % 2 === 0 ? 1 : -1;
      const x1 = x0 + side * fontSize * (0.05 + Math.random() * 0.13);
      bolts.set([x0, y0, x1, y0 + fontSize * (0.06 + Math.random() * 0.12)], (TRUNK + i) * 4);
    }
  }

  protected advance(seconds: number): void {
    this.struck = { ...this.struck, age: this.struck.age + seconds };
    this.next -= seconds;
    if (this.next > 0 || this.letters.length === 0 || this.age < this.introSeconds) return;
    const { left, right, top } = this.letters[Math.floor(Math.random() * this.letters.length)];
    this.strike((left + right) / 2, top + this.fontSize * 0.04);
  }

  protected override dials(): Dials {
    const { x, y, age } = this.struck;
    // The stroke comes down in a moment, and then flashes twice more.
    const flash =
      Math.exp(-age * 9) +
      0.8 * Math.exp(-Math.abs(age - 0.13) * 26) +
      0.35 * Math.exp(-Math.abs(age - 0.27) * 20);
    const shown = age > 1 ? 0 : TRUNK + TWIGS;
    return {
      ...super.dials(),
      uBolts: this.bolts,
      uBoltCount: shown,
      uFlash: age > 1 ? 0 : flash,
      uDim: Math.max(0, Math.min(1, age * 4) * Math.exp(-Math.max(0, age - 0.3) * 1.2)),
      uStruck: [x, y],
      uSince: Math.min(age, 60),
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('storm', { to: 'scene' });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

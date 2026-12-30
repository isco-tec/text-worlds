import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { BREATH_FRAGMENT } from './breathShaders.js';

const GLOW = [0.024, 0.1, 0.4];
/** Seconds of breathing in and out. A deep breath takes longer. */
const BREATH = { in: 3.8, out: 5.4, deeper: 0.45 };

/** A figure of light that breathes slowly. Hold the screen to breathe deeper with it. */
export class BreathScene extends InkScene {
  protected readonly introSeconds = 4.4;
  /** From 0 to 1 while breathing in, from 1 to 2 while breathing out. */
  private phase = 0;
  private full = 0;
  private flow = 0;
  private deep = 0;

  static create(size: WorldSize): BreathScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        breath: BREATH_FRAGMENT,
        finish: finishShader({ glow: [0.18, 0.2, 0.24], exposure: 1.3, corners: 0.4 }),
      },
      glow: GLOW,
    });
    return painter && new BreathScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.deep = Math.min(1, this.deep + 0.4);
  }

  protected advance(seconds: number): void {
    const goal = this.hand.presence > 0.5 ? 1 : 0;
    this.deep += (goal - this.deep) * Math.min(1, seconds * (goal > this.deep ? 0.7 : 0.35));
    const slower = 1 + BREATH.deeper * this.deep;
    const isIn = this.phase < 1;
    this.phase = (this.phase + seconds / ((isIn ? BREATH.in : BREATH.out) * slower)) % 2;
    const share = this.phase < 1 ? this.phase : 2 - this.phase;
    this.full = (0.5 - 0.5 * Math.cos(share * Math.PI)) * (0.82 + 0.35 * this.deep);
    this.flow += seconds * (isIn ? 0.22 : 0.85);
  }

  protected override dials(): Dials {
    return { ...super.dials(), uBreath: this.full, uFlow: this.flow, uDeep: this.deep };
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('breath', { to: 'scene' });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

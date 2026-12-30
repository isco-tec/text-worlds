import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { DISCO_FRAGMENT } from './discoShaders.js';

const GLOW = [0.02, 0.09, 0.36];
/** Beats for each second. */
const TEMPO = 2;
const SPIN = { calm: 0.55, wild: 6.5 };
const HUE_STEP = 0.17;

/** Letters of small mirrors on a dance floor. A tap drops the beat. */
export class DiscoScene extends InkScene {
  protected readonly introSeconds = 2.9;
  private spin = 0;
  private wild = 0;
  private hue = 0;
  private hueGoal = 0;

  static create(size: WorldSize): DiscoScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        disco: DISCO_FRAGMENT,
        finish: finishShader({ glow: [0.3, 0.26, 0.24], exposure: 1.1, corners: 0.4 }),
      },
      glow: GLOW,
    });
    return painter && new DiscoScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.wild = 1;
    this.hueGoal += HUE_STEP;
  }

  protected advance(seconds: number): void {
    this.wild *= Math.exp(-1.1 * seconds);
    this.spin += (SPIN.calm + SPIN.wild * this.wild) * seconds;
    this.hue += (this.hueGoal - this.hue) * Math.min(1, seconds * 5);
  }

  protected override dials(): Dials {
    const beat = (this.time * TEMPO) % 1;
    return {
      ...super.dials(),
      uSpin: this.spin,
      uDrop: this.taps[0]?.age ?? 100,
      uBeat: Math.exp(-beat * 5),
      uHue: this.hue,
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('disco', { to: 'scene' });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

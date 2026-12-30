import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { STUDIO_FRAGMENT } from './studioShaders.js';

const GLOW = [0.018, 0.07, 0.28];
const TEMPO = 1.9;

/** Words as sound waves on the screen of a studio. A tap drops a kick through all of it. */
export class StudioScene extends InkScene {
  protected readonly introSeconds = 3.2;
  private loud = 0;
  private turned = 0;

  static create(size: WorldSize): StudioScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        studio: STUDIO_FRAGMENT,
        finish: finishShader({ glow: [0.42, 0.34, 0.3], exposure: 1.3, corners: 0.35 }),
      },
      glow: GLOW,
    });
    return painter && new StudioScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.loud = 1;
  }

  protected advance(seconds: number): void {
    this.loud *= Math.exp(-2.1 * seconds);
    this.turned += (1.5 + 7 * this.loud) * seconds;
  }

  protected override dials(): Dials {
    const beat = (this.time * TEMPO) % 1;
    return {
      ...super.dials(),
      uBeat: Math.exp(-beat * 4),
      uKick: this.taps[0]?.age ?? 100,
      uLoud: this.loud,
      uTurned: this.turned,
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('studio', { to: 'scene' });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

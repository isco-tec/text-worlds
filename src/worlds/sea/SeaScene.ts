import { Easel } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { SEA_FRAGMENT, WAKE_FRAGMENT } from './seaShaders.js';

const GLOW = [0.035, 0.15];

/** Night waves full of living light, which also writes the words. */
export class SeaScene extends InkScene {
  protected readonly introSeconds = 3.8;

  static create(size: WorldSize): SeaScene | null {
    const painter = Easel.create({
      targets: { wake: { scale: 3, isPair: true }, scene: { scale: 'sharp' } },
      covers: {
        wake: WAKE_FRAGMENT,
        sea: SEA_FRAGMENT,
        finish: finishShader({ glow: [0.4, 0.42], corners: 0.32 }),
      },
      glow: GLOW,
    });
    return painter && new SeaScene(size, painter);
  }

  protected advance(): void {
    // The light in the water is worked out in `stir`, once the shaders know this moment.
  }

  protected override stir(seconds: number): void {
    this.painter.cover('wake', {
      to: 'wake',
      from: { uWake: 'wake' },
      dials: { uSeconds: seconds },
    });
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('sea', { to: 'scene', from: { uWake: 'wake' } });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

import type { Dials } from '../shared/Easel.js';
import { Easel } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { FIGURES, MANDALA_FRAGMENT } from './mandalaShaders.js';

const GLOW = [0.035, 0.16];
const FIRST_OPENS_AT = 1.1;
const OPEN_SECONDS = 1.7;

/** Fine gold figures that open from the middle, and words where their lines meet. */
export class MandalaScene extends InkScene {
  protected readonly introSeconds = 4.6;
  private figure = 0;
  /** Nothing before the first one. */
  private figureBefore = -1;
  private openAge = -FIRST_OPENS_AT;

  static create(size: WorldSize): MandalaScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        figures: MANDALA_FRAGMENT,
        finish: finishShader({ glow: [0.35, 0.3], corners: 0.4 }),
      },
      glow: GLOW,
    });
    return painter && new MandalaScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    if (this.openAge < OPEN_SECONDS * 0.5) return;
    this.figureBefore = this.figure;
    this.figure = (this.figure + 1) % FIGURES;
    this.openAge = 0;
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!isNew) return;
    this.figure = 0;
    this.figureBefore = -1;
    this.openAge = -FIRST_OPENS_AT;
  }

  protected advance(seconds: number): void {
    this.openAge += seconds;
  }

  protected override dials(): Dials {
    const open = Math.min(1, Math.max(0, this.openAge / OPEN_SECONDS));
    return {
      ...super.dials(),
      uFigure: this.figure,
      uFigureBefore: this.figureBefore,
      uOpen: 1 - (1 - open) ** 2.4,
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('figures', { to: 'scene' });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

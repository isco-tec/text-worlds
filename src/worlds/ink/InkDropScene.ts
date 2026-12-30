import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { DRIFT_FRAGMENT, WATER_FRAGMENT } from './inkShaders.js';

const LONGEST_STEP = 0.034;

/** Ink in still water. It holds in the words, and every tap lets another drop fall. */
export class InkDropScene extends InkScene {
  protected readonly introSeconds = 4;
  private step = 0;

  static create(size: WorldSize): InkDropScene | null {
    const painter = Easel.create({
      targets: { dye: { scale: 1.6, isPair: true } },
      covers: { drift: DRIFT_FRAGMENT, water: WATER_FRAGMENT },
    });
    return painter && new InkDropScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (isNew) this.painter.wipe('dye');
  }

  protected advance(seconds: number): void {
    this.step = Math.min(LONGEST_STEP, seconds);
  }

  protected override stir(): void {
    if (this.step === 0) return;
    this.painter.cover('drift', { to: 'dye', from: { uDye: 'dye' }, dials: { uStep: this.step } });
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('water', { from: { uDye: 'dye' } });
    return painter.canvas;
  }
}

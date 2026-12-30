import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { WAVE_FRAGMENT } from './waveShaders.js';

/** The first wave is already breaking when we come. */
const START = 0.55;
/** A new tap waits until the water is clear enough to break again. */
const REST = 1.6;

/** Words in the wall of a big wave, seen from inside of it. A tap makes it break. */
export class WaveScene extends InkScene {
  protected readonly introSeconds = 2.9;
  private broke = START;

  static create(size: WorldSize): WaveScene | null {
    const painter = Easel.create({ covers: { wave: WAVE_FRAGMENT } });
    return painter && new WaveScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (isNew) this.broke = START;
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    if (this.broke < REST) return;
    this.broke = 0;
  }

  protected advance(seconds: number): void {
    this.broke += seconds;
  }

  protected override dials(): Dials {
    return { ...super.dials(), uBreak: this.broke };
  }

  protected paint(): HTMLCanvasElement {
    this.painter.cover('wave');
    return this.painter.canvas;
  }
}

import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { FALL_FRAGMENT, SPACE_FRAGMENT } from './holeShaders.js';

const GLOW = [0.04, 0.2, 0.6];
const INTRO = { waits: 0.5, lasts: 3 };
/** Seconds for the words to fall in, to stay in, and to come out. */
const FALL = { in: 1.7, dark: 0.35, out: 2.2 };
const WHIRL = 5.2;

const smooth = (t: number): number => {
  const part = Math.min(1, Math.max(0, t));
  return part * part * (3 - 2 * part);
};

/** A black hole behind the words, with bent stars and a disk of hot gas. */
export class HoleScene extends InkScene {
  protected readonly introSeconds = INTRO.waits + INTRO.lasts;
  /** Seconds since the words were last pulled in. */
  private fallAge = 1000;

  static create(size: WorldSize): HoleScene | null {
    const painter = Easel.create({
      targets: { space: { scale: 2 }, scene: { scale: 'sharp' } },
      covers: {
        space: SPACE_FRAGMENT,
        fall: FALL_FRAGMENT,
        finish: finishShader({ glow: [0.34, 0.3, 0.24], corners: 0.35 }),
      },
      glow: GLOW,
    });
    return painter && new HoleScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    if (this.fallAge > FALL.in && this.age > this.introSeconds - 1) this.fallAge = 0;
  }

  protected advance(seconds: number): void {
    this.fallAge += seconds;
  }

  protected override dials(): Dials {
    const { area, fallAge, age } = this;
    const isComing = fallAge > FALL.in + FALL.dark;
    const goes = (fallAge / FALL.in) ** 1.6;
    const comes = 1 - smooth((fallAge - FALL.in - FALL.dark) / FALL.out);
    const fall = isComing ? comes : smooth(goes);
    const intro = 1 - smooth((age - INTRO.waits) / INTRO.lasts);
    const pull = Math.max(fall, intro);
    return {
      ...super.dials(),
      uHole: [area.left + area.width / 2, area.top + area.height / 2],
      uPull: pull,
      // Out again on the other side: the same turn, the other way around.
      uWhirl: isComing || intro > 0 ? -WHIRL * pull : WHIRL * pull,
      uFeed: Math.max(0, 1 - Math.abs(fallAge - FALL.in) / 0.8) * 0.9,
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('space', { to: 'space' });
    painter.cover('fall', { to: 'scene', from: { uSpace: 'space' } });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

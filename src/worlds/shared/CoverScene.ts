import type { WorldMaker } from '../createWorld.js';
import { Easel, type EaselPlan } from './Easel.js';
import { finishFrom } from './finish.js';
import { InkScene } from './InkScene.js';
import type { WorldSize } from './WorldScene.js';

interface CoverPlan extends EaselPlan {
  /** Seconds until the words are there. */
  introSeconds: number;
  /** Draws one moment. Left out for a world of one shader called `picture`. */
  paint?: (painter: Easel) => void;
}

/** A world that shaders draw on their own, from the map of the letters, the time and the taps. */
class CoverScene extends InkScene {
  protected readonly introSeconds: number;

  constructor(
    size: WorldSize,
    painter: Easel,
    private readonly plan: CoverPlan
  ) {
    super(size, painter);
    this.introSeconds = plan.introSeconds;
  }

  protected advance(): void {
    // Everything that moves is in the shaders.
  }

  protected paint(): HTMLCanvasElement {
    const { painter, plan } = this;
    if (plan.paint) plan.paint(painter);
    else painter.cover('picture');
    return painter.canvas;
  }
}

export const coverWorld =
  (plan: CoverPlan): WorldMaker =>
  (size) => {
    const painter = Easel.create(plan);
    return painter && new CoverScene(size, painter, plan);
  };

/** Draws `scene`, spreads its light, and finishes it. */
export const paintWithGlow =
  (glows: number) =>
  (painter: Easel): void => {
    painter.cover('scene', { to: 'scene' });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', glows) });
  };

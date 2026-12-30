import type { Sampling, WorldStep } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { finishFrom } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { FireflyField } from './FireflyField.js';
import { FLY_FRAGMENT, FLY_VERTEX, FOREST_FRAGMENT } from './forestShaders.js';

const GLOW = [0.022, 0.1, 0.38];
const MOST_FLIES = 1400;
const LOST_FLIES = 46;

/** Fireflies in a forest at dusk. They go dark when something scares them. */
export class FireflyScene extends InkScene<FireflyField> {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(4.5, fontSize * 0.03),
    jitter: 0.85,
    most: MOST_FLIES,
  };
  protected readonly introSeconds = 4;
  private readonly rows = new Rows<8>(8, MOST_FLIES + LOST_FLIES);

  static create(size: WorldSize): FireflyScene | null {
    const painter = Easel.create({
      targets: { lights: { scale: 'sharp' } },
      covers: { forest: FOREST_FRAGMENT },
      crowds: { flies: { vertex: FLY_VERTEX, fragment: FLY_FRAGMENT } },
      glow: GLOW,
    });
    return painter && new FireflyScene(size, painter, new FireflyField(size));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.field.scare(x, y);
  }

  protected override move(seconds: number, step: WorldStep): void {
    this.field.setWorld(this.fontSize);
    this.field.step(step.elapsedMs, step.pointer);
    super.move(seconds, step);
  }

  protected advance(): void {
    const { field, rows, spacing } = this;
    rows.clear();
    this.addLost();
    for (let i = 0; i < field.count; i++) {
      const way = Math.atan2(field.vy[i], field.vx[i]);
      const size = spacing * (0.95 + 0.5 * field.seed[i]);
      rows.add(field.x[i], field.y[i], size, field.light[i], way, field.seed[i]);
    }
  }

  /** A few that never join, far between the trees. */
  private addLost(): void {
    const { width, height } = this.field.size;
    for (let i = 0; i < LOST_FLIES; i++) {
      const seed = (i * 0.618) % 1;
      const t = this.time * (0.05 + 0.05 * seed) + i * 2.4;
      const x = (0.5 + 0.55 * Math.sin(t * 1.3 + i)) * width;
      const y = (0.62 + 0.24 * Math.sin(t * 1.9 + i * 1.7)) * height;
      const light = Math.max(0, Math.sin(this.time * (0.8 + seed) + i * 5)) ** 3 * 0.8;
      this.rows.add(x, y, (5 + 8 * seed) * this.unit, light, t, seed);
    }
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.quads('flies', rows, { to: 'lights', mix: 'over' });
    painter.spreadGlow('lights');
    const { uScene: uLights, ...glow } = finishFrom('lights', GLOW.length);
    painter.cover('forest', { from: { uLights, ...glow } });
    return painter.canvas;
  }
}

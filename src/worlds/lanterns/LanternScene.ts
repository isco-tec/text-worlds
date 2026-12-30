import type { Sampling } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { finishFrom } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { LanternField } from './LanternField.js';
import { LAKE_FRAGMENT, LANTERN_FRAGMENT, LANTERN_VERTEX, SHORE } from './lanternShaders.js';

const GLOW = [0.04, 0.16, 0.5];
const MOST_LANTERNS = 900;
const MOST_LOOSE = 170;

/** Paper lanterns over a mountain lake, that rise from the water into words. */
export class LanternScene extends InkScene<LanternField> {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(5, fontSize * 0.04),
    jitter: 0.55,
    most: MOST_LANTERNS,
  };
  protected readonly introSeconds = 5;
  private readonly rows = new Rows<8>(8, MOST_LANTERNS + MOST_LOOSE);

  static create(size: WorldSize): LanternScene | null {
    const painter = Easel.create({
      targets: { lights: { scale: 'sharp' } },
      covers: { lake: LAKE_FRAGMENT },
      crowds: { lanterns: { vertex: LANTERN_VERTEX, fragment: LANTERN_FRAGMENT } },
      glow: GLOW,
    });
    return painter && new LanternScene(size, painter, new LanternField(size));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.field.letGo(x, y);
  }

  protected advance(seconds: number): void {
    const { field, rows, spacing, time } = this;
    field.setWorld(this.area, field.size.height * SHORE);
    field.tick(seconds, this.pointer);
    rows.clear();
    const size = spacing * 0.56;
    [...field.loose]
      .sort((a, b) => a.near - b.near)
      .forEach(({ x, y, near, seed, age }) => {
        if (age <= 0) return;
        const swing = Math.sin(time * 0.8 + seed * 20) * 0.12;
        const wide = Math.max(1.6, near * (near > 0.66 ? size * 1.5 : 17 * this.unit));
        rows.add(x, y, wide, swing, seed, Math.min(1, age * 2) * (0.45 + 0.5 * Math.min(1, near)));
      });
    for (let i = 0; i < field.count; i++) {
      const seed = field.seed[i];
      const part = field.risen(i);
      const swing = Math.sin(time * 0.9 + seed * 25) * 0.1;
      if (part > 0)
        rows.add(
          field.x[i],
          field.y[i],
          size * (0.55 + 0.45 * part) * (0.88 + 0.24 * seed),
          swing,
          seed,
          1
        );
    }
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.quads('lanterns', rows, { to: 'lights', mix: 'over' });
    painter.spreadGlow('lights');
    const { uScene: uLights, ...glow } = finishFrom('lights', GLOW.length);
    painter.cover('lake', { from: { uLights, ...glow } });
    return painter.canvas;
  }
}

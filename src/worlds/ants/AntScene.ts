import type { Sampling, WorldStep } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { AntField, COOKIE_SECONDS } from './AntField.js';
import { ANT_FRAGMENT, ANT_VERTEX, PICNIC_FRAGMENT } from './antShaders.js';

const MOST_ANTS = 1200;

/** Ants on a picnic cloth, that walk into words. A tap drops a cookie. */
export class AntScene extends InkScene<AntField> {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(5, fontSize * 0.031),
    jitter: 0.6,
    most: MOST_ANTS,
  };
  protected readonly introSeconds = 5;
  private readonly rows = new Rows<8>(8, MOST_ANTS);

  static create(size: WorldSize): AntScene | null {
    const painter = Easel.create({
      covers: { picnic: PICNIC_FRAGMENT },
      crowds: { ants: { vertex: ANT_VERTEX, fragment: ANT_FRAGMENT } },
    });
    return painter && new AntScene(size, painter, new AntField(size));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.field.drop(x, y, this.fontSize * 0.2);
  }

  protected override move(seconds: number, step: WorldStep): void {
    this.field.setWorld(this.area, this.unit);
    this.field.step(step.elapsedMs, step.pointer);
    super.move(seconds, step);
  }

  protected advance(): void {
    const { field, rows, spacing } = this;
    rows.clear();
    for (let i = 0; i < field.count; i++) {
      const size = spacing * (0.68 + 0.16 * field.seed[i]);
      rows.add(
        field.x[i],
        field.y[i],
        size,
        field.way[i],
        field.seed[i],
        field.walked[i],
        field.crumbOf(i)
      );
    }
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, field } = this;
    const { x, y, size, age } = field.cookie ?? { x: 0, y: 0, size: 1, age: -1 };
    const eaten = Math.min(1, Math.max(0, (age - 1.6) / (COOKIE_SECONDS - 2.4)));
    painter.cover('picnic', {
      dials: { uCookie: new Float32Array([x, y, size, age]), uEaten: eaten },
    });
    painter.quads('ants', rows, { mix: 'over', isOnTop: true, dials: { uShadow: 1 } });
    painter.quads('ants', rows, {
      mix: 'over',
      isOnTop: true,
      isSent: true,
      dials: { uShadow: 0 },
    });
    return painter.canvas;
  }
}

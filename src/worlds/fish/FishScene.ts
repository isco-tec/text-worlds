import type { Sampling, WorldStep } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { FishField } from './FishField.js';
import { FISH_FRAGMENT, FISH_VERTEX, REEF_FRAGMENT, SHARK_FRAGMENT } from './fishShaders.js';

const MOST_FISH = 1300;

/** Silver fish over a reef, that school into words and open up for a shark. */
export class FishScene extends InkScene<FishField> {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(5, fontSize * 0.031),
    jitter: 0.75,
    most: MOST_FISH,
  };
  protected readonly introSeconds = 5;
  private readonly rows = new Rows<8>(8, MOST_FISH);
  private readonly sharks = new Rows<8>(8, 1);

  static create(size: WorldSize): FishScene | null {
    const painter = Easel.create({
      covers: { reef: REEF_FRAGMENT },
      crowds: {
        fish: { vertex: FISH_VERTEX, fragment: FISH_FRAGMENT },
        shark: { vertex: FISH_VERTEX, fragment: SHARK_FRAGMENT },
      },
    });
    return painter && new FishScene(size, painter, new FishField(size));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.field.pass(x, y);
  }

  protected override move(seconds: number, step: WorldStep): void {
    this.field.setWorld(this.area, this.fontSize);
    this.field.step(step.elapsedMs, step.pointer);
    super.move(seconds, step);
  }

  protected advance(): void {
    const { field, rows, sharks, spacing, fontSize, time } = this;
    rows.clear();
    for (let i = 0; i < field.count; i++) {
      const side = field.side[i];
      const way = side >= 0 ? field.way[i] : Math.PI - field.way[i];
      const long = spacing * (1.08 + 0.4 * field.seed[i]);
      rows.add(
        field.x[i],
        field.y[i],
        long,
        way,
        field.seed[i],
        side,
        field.beat[i],
        field.flash[i]
      );
    }
    sharks.clear();
    const { sharkAt } = field;
    if (!sharkAt) return;
    const way = sharkAt.from > 0 ? 0.05 : Math.PI - 0.05;
    sharks.add(sharkAt.x, sharkAt.y, fontSize * 1.15, way, 0, 1, -time * 5, 0);
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, sharks } = this;
    painter.cover('reef');
    painter.quads('fish', rows, { mix: 'over', isOnTop: true });
    if (sharks.count > 0) painter.quads('shark', sharks, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

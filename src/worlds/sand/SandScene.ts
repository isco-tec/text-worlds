import { sound } from '../../sound/index.js';
import type { Sampling, WorldStep } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { SandField, TONES } from './SandField.js';
import { GRAIN_FRAGMENT, GRAIN_VERTEX, PLATE_FRAGMENT } from './sandShaders.js';

const MOST_GRAINS = 22_000;

/** Sand that dances on a steel plate. A note moves it into the figure of that note. */
export class SandScene extends InkScene<SandField> {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(1.5, fontSize * 0.0088),
    jitter: 1,
    most: MOST_GRAINS,
  };
  protected readonly introSeconds = 3;
  private readonly grains = new Rows<4>(4, MOST_GRAINS);

  static create(size: WorldSize): SandScene | null {
    const painter = Easel.create({
      covers: { plate: PLATE_FRAGMENT },
      crowds: { grains: { vertex: GRAIN_VERTEX, fragment: GRAIN_FRAGMENT } },
    });
    return painter && new SandScene(size, painter, new SandField(size));
  }

  /** The higher the tap, the higher the note. */
  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { width, height } = this.field.size;
    const pitch = Math.min(0.999, Math.max(0, 1 - y / height));
    this.field.play(TONES[Math.floor(pitch * TONES.length)]);
    sound.note({ step: Math.round(pitch * 16), strength: 0.9, side: (x / width) * 2 - 1 });
  }

  protected override move(seconds: number, step: WorldStep): void {
    this.field.step(step.elapsedMs, step.pointer);
    super.move(seconds, step);
  }

  protected advance(): void {
    const { grains, field } = this;
    grains.clear();
    for (let i = 0; i < field.count; i++)
      grains.add(field.x[i], field.y[i], field.lift[i], field.seed[i]);
  }

  protected paint(): HTMLCanvasElement {
    const { painter, field, grains } = this;
    const { across, down } = field.shape;
    painter.cover('plate', { dials: { uTone: [across, down], uHum: field.hum } });
    const uSize = Math.max(1.8, this.spacing * 1.5);
    painter.points('grains', grains, { mix: 'over', isOnTop: true, dials: { uSize, uShadow: 1 } });
    painter.points('grains', grains, {
      mix: 'over',
      isOnTop: true,
      isSent: true,
      dials: { uSize, uShadow: 0 },
    });
    return painter.canvas;
  }
}

import type { Sampling, WorldStep } from '../TextWorld.js';
import { growTree, makeRandom, STROKE_VERTEX, type Stroke } from '../shared/branches.js';
import { Easel } from '../shared/Easel.js';
import { SHOW_FRAGMENT } from '../shared/glsl.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { DIVE_SECONDS, StarlingField } from './StarlingField.js';
import { BIRD_FRAGMENT, BIRD_VERTEX, DUSK_FRAGMENT, TREE_FRAGMENT } from './starlingShaders.js';

const MOST_BIRDS = 7000;
const MOST_STROKES = 2600;
/** Bare trees along the field: where each stands, and how tall it is, in parts of the screen. */
const TREES = [
  { at: 0.07, tall: 0.2 },
  { at: 0.17, tall: 0.12 },
  { at: 0.86, tall: 0.14 },
  { at: 0.955, tall: 0.25 },
];

/** Thousands of starlings over a winter field, folding into words. */
export class StarlingScene extends InkScene<StarlingField> {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(2.4, fontSize * 0.0155),
    jitter: 1,
    most: MOST_BIRDS,
  };
  protected readonly introSeconds = 5.4;
  private readonly birds = new Rows<8>(8, MOST_BIRDS + 1);
  private readonly wood = new Rows<8>(8, MOST_STROKES);
  private woodFor = '';

  static create(size: WorldSize): StarlingScene | null {
    const painter = Easel.create({
      targets: { dusk: { scale: 1.5, isPlain: true } },
      covers: { dusk: DUSK_FRAGMENT, show: SHOW_FRAGMENT },
      crowds: {
        trees: { vertex: STROKE_VERTEX, fragment: TREE_FRAGMENT },
        birds: { vertex: BIRD_VERTEX, fragment: BIRD_FRAGMENT },
      },
    });
    return painter && new StarlingScene(size, painter, new StarlingField(size));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.field.startDive(x, y);
  }

  protected override move(seconds: number, step: WorldStep): void {
    this.field.setWorld(this.area, this.fontSize);
    this.field.step(step.elapsedMs, step.pointer);
    super.move(seconds, step);
  }

  protected advance(): void {
    this.plantTrees();
    const { birds, field, spacing, time } = this;
    birds.clear();
    const size = Math.max(2.6, spacing * 1.12);
    for (let i = 0; i < field.count; i++) {
      const seed = field.seed[i];
      const vx = field.vx[i] + Math.cos(time * 0.7 + seed * 2) * 30;
      const vy = field.vy[i] + Math.sin(time * 0.9 + seed * 5) * 22;
      const beat = time * (13 + seed * 7) + seed * 50;
      birds.add(
        field.x[i],
        field.y[i],
        size * (0.75 + seed * 0.55),
        Math.atan2(vy, vx),
        beat,
        seed * 0.35
      );
    }
    const { hawk } = field;
    if (hawk && hawk.age < DIVE_SECONDS)
      birds.add(hawk.x, hawk.y, this.fontSize * 0.17, hawk.way, 1.2 + Math.sin(hawk.age * 9) * 0.4);
  }

  private plantTrees(): void {
    const { width, height } = this.field.size;
    const key = `${width}x${height}`;
    if (key === this.woodFor) return;
    this.woodFor = key;
    const random = makeRandom(0.37);
    this.wood.clear();
    TREES.flatMap(({ at, tall }): Stroke[] =>
      growTree({
        x: at * width,
        y: height * 0.89,
        way: -Math.PI / 2,
        length: height * tall * 0.42,
        width: height * tall * 0.022,
        forks: 6,
        random,
        spread: 0.42,
      })
    ).forEach(({ x0, y0, x1, y1, w0, w1, depth, seed }) =>
      this.wood.add(x0, y0, x1, y1, w0, w1, depth, seed)
    );
  }

  protected paint(): HTMLCanvasElement {
    const { painter, wood, birds } = this;
    painter.cover('dusk', { to: 'dusk' });
    painter.cover('show', { from: { uScene: 'dusk' } });
    painter.quads('trees', wood, { mix: 'over', isOnTop: true });
    painter.quads('birds', birds, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

import type { TextTargets } from '../../glow/sampleTargets.js';
import type { Sampling } from '../TextWorld.js';
import { makeRandom, STROKE_VERTEX } from '../shared/branches.js';
import { Easel } from '../shared/Easel.js';
import { SHOW_FRAGMENT } from '../shared/glsl.js';
import { InkScene } from '../shared/InkScene.js';
import { PIECE_VERTEX, Pieces } from '../shared/Pieces.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { layTiles } from '../shared/layTiles.js';
import {
  BARK_FRAGMENT,
  FLOWER_FRAGMENT,
  FLOWER_VERTEX,
  PETAL_FRAGMENT,
  SPRING_FRAGMENT,
} from './blossomShaders.js';

interface Flower {
  x: number;
  y: number;
  size: number;
  turn: number;
  tip: number;
  seed: number;
  opensAt: number;
}

interface Limb {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  wide: number;
  seed: number;
  growsAt: number;
}

const MOST_FLOWERS = 1500;
const MOST_LIMBS = 900;
const MOST_PETALS = 420;
const GROW = { first: 0.25, lasts: 1.9 };
const OPEN_SECONDS = 0.8;
const PETALS_PER_SECOND = 5;

/** Branches along the letters, full of cherry flowers. A tap brings a wind. */
export class BlossomScene extends InkScene {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(5, fontSize * 0.036),
    jitter: 0.95,
    most: MOST_FLOWERS,
    isInked: true,
  };
  protected readonly introSeconds = 4.4;
  private flowers: Flower[] = [];
  private limbs: readonly Limb[] = [];
  private readonly flowerRows = new Rows<8>(8, MOST_FLOWERS);
  private readonly limbRows = new Rows<8>(8, MOST_LIMBS);
  private readonly petals = new Pieces({ most: MOST_PETALS, gravity: 46, air: 0.7, fades: 1 });
  private due = 0;
  private wind = 0;

  static create(size: WorldSize): BlossomScene | null {
    const painter = Easel.create({
      targets: { spring: { scale: 1.5, isPlain: true } },
      covers: { spring: SPRING_FRAGMENT, show: SHOW_FRAGMENT },
      crowds: {
        bark: { vertex: STROKE_VERTEX, fragment: BARK_FRAGMENT },
        flowers: { vertex: FLOWER_VERTEX, fragment: FLOWER_FRAGMENT },
        petals: { vertex: PIECE_VERTEX, fragment: PETAL_FRAGMENT },
      },
    });
    return painter && new BlossomScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean, targets: TextTargets): void {
    if (!this.ink) return;
    const { fontSize, age } = this;
    const random = makeRandom(0.42);
    const late = isNew ? 1 : 0.2;
    const gap = fontSize * 0.04;
    const joints = layTiles(this.ink, gap, MOST_LIMBS);
    const when = (x: number, y: number): number =>
      age + late * (GROW.first + GROW.lasts * this.readAt(x, y));
    this.limbs = joints.flatMap((joint, i): Limb[] => {
      const next = joints[i + 1];
      if (!next || next.row !== joint.row) return [];
      const wide = fontSize * (0.011 + 0.008 * random());
      return [
        {
          x0: joint.x,
          y0: joint.y,
          x1: next.x,
          y1: next.y,
          wide,
          seed: random(),
          growsAt: when(joint.x, joint.y),
        },
      ];
    });
    const flowers = Array.from(targets.xs, (x, i): Flower => {
      const y = targets.ys[i];
      return {
        x,
        y,
        size: fontSize * (0.03 + 0.026 * random()),
        turn: random() * 6.28,
        tip: random() * 6.28,
        seed: random(),
        opensAt: when(x, y) + late * (0.5 + random() * 1.1),
      };
    });
    // The ones behind are darker.
    this.flowers = flowers.sort((a, b) => a.seed - b.seed);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.wind = 1;
    this.shake(x, y, this.fontSize * 0.62, 1);
  }

  /** Takes the petals of the flowers near here. New ones open after a while. */
  private shake(x: number, y: number, reach: number, share: number): void {
    const { age, unit } = this;
    this.flowers.forEach((flower) => {
      const far = Math.hypot(flower.x - x, flower.y - y);
      if (far > reach || age < flower.opensAt + OPEN_SECONDS || Math.random() > share) return;
      flower.opensAt = age + 1.4 + Math.random() * 2.2;
      this.petals.throw({
        x: flower.x,
        y: flower.y,
        count: 2,
        speed: 260 * unit,
        lift: 60 * unit,
        spread: flower.size,
        size: [4.5 * unit, 9 * unit],
        lasts: [2.5, 5],
      });
    });
  }

  protected advance(seconds: number): void {
    const { hand, petals, field, unit } = this;
    this.wind *= Math.exp(-0.75 * seconds);
    const speed = Math.hypot(hand.vx, hand.vy);
    if (hand.presence > 0.5 && speed > 260) this.shake(hand.x, hand.y, this.fontSize * 0.12, 0.3);
    this.due += seconds * PETALS_PER_SECOND;
    for (; this.due >= 1; this.due -= 1) {
      const from = this.flowers[Math.floor(Math.random() * this.flowers.length)];
      if (!from || this.age < from.opensAt + 1) continue;
      petals.throw({
        x: from.x,
        y: from.y,
        count: 1,
        speed: 20,
        size: [4 * unit, 8 * unit],
        lasts: [5, 9],
      });
    }
    const gust = (90 + 900 * this.wind) * unit * (1 + 0.5 * Math.sin(this.time * 1.7));
    petals.blow(gust * seconds, Math.sin(this.time * 2.3) * 40 * unit * seconds);
    petals.step(seconds, field.size.height);
    this.drawTree();
  }

  private drawTree(): void {
    const { age, time, wind, limbRows, flowerRows } = this;
    limbRows.clear();
    this.limbs.forEach(({ x0, y0, x1, y1, wide, seed, growsAt }) => {
      const grown = Math.min(1, Math.max(0, (age - growsAt) / 0.35));
      if (grown === 0) return;
      const thick = wide * (0.4 + 0.6 * Math.min(1, (age - growsAt) / 1.4));
      limbRows.add(
        x0,
        y0,
        x0 + (x1 - x0) * grown,
        y0 + (y1 - y0) * grown,
        thick,
        thick * 0.96,
        1,
        seed
      );
    });
    flowerRows.clear();
    this.flowers.forEach(({ x, y, size, turn, tip, seed, opensAt }) => {
      const part = Math.min(1, Math.max(0, (age - opensAt) / OPEN_SECONDS));
      if (part === 0) return;
      const sway = Math.sin(time * 1.2 + x * 0.013 + seed * 2) * (0.8 + wind * 7);
      const open = 1 - (1 - part) ** 3;
      flowerRows.add(x + sway, y + sway * 0.3, size, turn + sway * 0.03, seed, open, tip);
    });
  }

  protected paint(): HTMLCanvasElement {
    const { painter, limbRows, flowerRows, petals } = this;
    painter.cover('spring', { to: 'spring' });
    painter.cover('show', { from: { uScene: 'spring' } });
    painter.quads('bark', limbRows, { mix: 'over', isOnTop: true });
    painter.quads('flowers', flowerRows, { mix: 'over', isOnTop: true });
    painter.quads('petals', petals.rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

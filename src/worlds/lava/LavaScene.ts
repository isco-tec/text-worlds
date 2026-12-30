import type { TextTargets } from '../../glow/sampleTargets.js';
import { Easel } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { EMBER_FRAGMENT, EMBER_VERTEX, ROCK_FRAGMENT } from './lavaShaders.js';

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  /** Seconds left, and how many it had. */
  left: number;
  life: number;
  seed: number;
  isLump: boolean;
}

const GLOW = [0.03, 0.14, 0.45];
const MOST_BITS = 420;
const EMBERS_PER_SECOND = 26;
const GRAVITY = 1350;

/** Molten rock in the shape of words, under a crust that cracks. A tap erupts. */
export class LavaScene extends InkScene {
  protected readonly introSeconds = 4;
  private bits: readonly Bit[] = [];
  private readonly rows = new Rows<8>(8, MOST_BITS);
  private places: TextTargets | null = null;
  private due = 0;

  static create(size: WorldSize): LavaScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        rock: ROCK_FRAGMENT,
        finish: finishShader({ glow: [0.3, 0.24, 0.2], exposure: 0.95, corners: 0.5 }),
      },
      crowds: { embers: { vertex: EMBER_VERTEX, fragment: EMBER_FRAGMENT } },
      glow: GLOW,
    });
    return painter && new LavaScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { unit } = this;
    const thrown = Array.from({ length: 110 }, (_, i): Bit => {
      const isLump = i % 3 === 0;
      const way = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const speed = (260 + Math.random() ** 0.6 * 900) * unit;
      const life = 0.9 + Math.random() * 1.7;
      return {
        x: x + (Math.random() - 0.5) * 24 * unit,
        y,
        vx: Math.cos(way) * speed * 0.75,
        vy: Math.sin(way) * speed,
        size: (isLump ? 3 + Math.random() ** 2 * 8 : 3 + Math.random() * 4) * unit,
        left: life,
        life,
        seed: Math.random(),
        isLump,
      };
    });
    this.bits = [...thrown, ...this.bits].slice(0, MOST_BITS);
  }

  protected override lettersChanged(_isNew: boolean, targets: TextTargets): void {
    this.places = targets;
  }

  protected advance(seconds: number): void {
    this.due += seconds * EMBERS_PER_SECOND * Math.min(1, this.age / 3);
    const rising = Array.from({ length: Math.floor(this.due) }, () => this.ember());
    this.due %= 1;
    this.bits = [...this.bits, ...rising]
      .slice(-MOST_BITS)
      .map((bit) => fly(bit, seconds, this.time, this.unit))
      .filter(({ left }) => left > 0);
    this.rows.clear();
    this.bits.forEach(({ x, y, vx, vy, size, left, life, seed, isLump }) => {
      const heat = Math.min(1, (left / life) * 1.5);
      this.rows.add(x, y, size, heat, vx, vy, seed, isLump ? 1 : 0);
    });
  }

  private ember(): Bit {
    const { xs, ys } = this.places ?? { xs: [0], ys: [0] };
    const from = Math.floor(Math.random() * xs.length);
    const life = 1.6 + Math.random() * 3;
    return {
      x: xs[from] ?? 0,
      y: ys[from] ?? 0,
      vx: 0,
      vy: -40 * this.unit,
      size: (1.6 + Math.random() * 2.4) * this.unit,
      left: life,
      life,
      seed: Math.random(),
      isLump: false,
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.cover('rock', { to: 'scene' });
    painter.quads('embers', rows, { to: 'scene', mix: 'over', isOnTop: true });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

/** Lumps fall back down. Embers are carried up by the hot air. */
function fly(bit: Bit, seconds: number, time: number, unit: number): Bit {
  const { x, y, vx, vy, seed, isLump, life } = bit;
  const isEmber = !isLump && life > 1.55;
  const sway = Math.sin(time * (1.4 + seed * 2) + seed * 40) * 46 * unit;
  const next = isEmber
    ? {
        vx: vx + (sway - vx) * 2 * seconds,
        vy: vy + (-85 * unit * (0.5 + seed) - vy) * 1.5 * seconds,
      }
    : { vx: vx * (1 - 0.5 * seconds), vy: vy + GRAVITY * unit * seconds };
  return {
    ...bit,
    ...next,
    x: x + next.vx * seconds,
    y: y + next.vy * seconds,
    left: bit.left - seconds,
  };
}

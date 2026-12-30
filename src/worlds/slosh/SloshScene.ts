import type { Letter } from '../../glow/inkMap.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { PIECE_VERTEX, Pieces } from '../shared/Pieces.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { SLOSH_FRAGMENT, SPLASH_FRAGMENT } from './sloshShaders.js';

interface Glass {
  /** How steep the top is, and how fast that changes. */
  tilt: number;
  tiltSpeed: number;
  /** The heavy layers below swing slower. */
  low: number;
  lowSpeed: number;
  fill: number;
  mixed: number;
  shake: number;
  foam: number;
  pouredAt: number;
}

const POUR = { first: 0.5, lasts: 1.5, each: 1.3 };
const SPRING = { top: 95, topDrag: 1.7, low: 46, lowDrag: 1.25 };
const STEEPEST = 1.5;
const ROWS = 3;
const SHELVES = 4;

/** Letters of glass with colored drinks in layers. They swing, splash, mix, and part again. */
export class SloshScene extends InkScene {
  protected readonly introSeconds = POUR.first + POUR.lasts + POUR.each;
  private glasses: readonly Glass[] = [];
  private readonly drops = new Pieces({ most: 260, gravity: 1500, air: 0.3 });

  static create(size: WorldSize): SloshScene | null {
    const painter = Easel.create({
      covers: { slosh: SLOSH_FRAGMENT },
      crowds: { drops: { vertex: PIECE_VERTEX, fragment: SPLASH_FRAGMENT } },
    });
    return painter && new SloshScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    const { letters, age } = this;
    this.glasses = letters.map((_, i): Glass => {
      const known = isNew ? undefined : this.glasses[i];
      if (known) return { ...known, tiltSpeed: known.tiltSpeed + 1.5 };
      const pouredAt = isNew
        ? POUR.first + (i / Math.max(1, letters.length - 1)) * POUR.lasts
        : age;
      return {
        tilt: 0,
        tiltSpeed: 0,
        low: 0,
        lowSpeed: 0,
        fill: 0,
        mixed: 0,
        shake: 0,
        foam: 0,
        pouredAt,
      };
    });
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { fontSize, unit } = this;
    this.glasses = this.glasses.map((glass, i) => {
      const { left, right, top, bottom } = this.letters[i];
      const middle = (left + right) / 2;
      const far = Math.hypot(
        Math.max(0, Math.abs(middle - x) - (right - left) / 2),
        Math.max(0, top - y, y - bottom)
      );
      const near = Math.exp(-far / (fontSize * 0.75));
      if (near < 0.08 || glass.fill < 0.2) return glass;
      const side = middle >= x ? 1 : -1;
      const push = side * near * 21;
      const surface = bottom - (bottom - top) * glass.fill;
      const splash = {
        speed: 420 * unit * near,
        lift: 520 * unit * near,
        spread: (right - left) * 0.3,
      };
      const count = Math.round(16 * near);
      this.drops.throw({
        x: middle,
        y: surface,
        count,
        size: [2.5 * unit, 8 * unit],
        lasts: [0.7, 1.3],
        ...splash,
      });
      return {
        ...glass,
        tiltSpeed: glass.tiltSpeed + push,
        lowSpeed: glass.lowSpeed + push * 0.7,
        mixed: Math.min(1, glass.mixed + near * 1.1),
        shake: Math.min(1.6, glass.shake + near * 1.5),
        foam: Math.min(1, glass.foam + near),
      };
    });
  }

  protected advance(seconds: number): void {
    const { hand, letters } = this;
    this.glasses = this.glasses.map((glass, i) => {
      const { left, right, top, bottom } = letters[i];
      const isTouched =
        hand.presence > 0.4 && hand.x > left && hand.x < right && hand.y > top && hand.y < bottom;
      const push = isTouched ? (hand.vx / this.fontSize) * 26 : 0;
      return this.swing(glass, push, seconds);
    });
    this.drops.step(seconds, this.field.size.height);
  }

  private swing(glass: Glass, push: number, seconds: number): Glass {
    const { age } = this;
    const poured = Math.min(1, Math.max(0, (age - glass.pouredAt) / POUR.each));
    const isPouring = poured > 0 && poured < 1;
    const stir = isPouring ? Math.sin(age * 9) * 7 : 0;
    const tiltSpeed =
      (glass.tiltSpeed + (push + stir - glass.tilt * SPRING.top) * seconds) *
      Math.exp(-SPRING.topDrag * seconds);
    const lowSpeed =
      (glass.lowSpeed + (push * 0.6 - glass.low * SPRING.low) * seconds) *
      Math.exp(-SPRING.lowDrag * seconds);
    const limit = (value: number): number => Math.max(-STEEPEST, Math.min(STEEPEST, value));
    const shaken = Math.min(1, Math.abs(push) * 0.012);
    return {
      ...glass,
      tilt: limit(glass.tilt + tiltSpeed * seconds),
      tiltSpeed,
      low: limit(glass.low + lowSpeed * seconds),
      lowSpeed,
      fill: poured * (2 - poured) * 0.93,
      mixed: Math.max(glass.mixed * Math.exp(-0.55 * seconds), isPouring ? 0.22 : 0),
      shake: Math.max(glass.shake * Math.exp(-1.5 * seconds), isPouring ? 0.55 : shaken),
      foam: Math.max(glass.foam * Math.exp(-0.5 * seconds), isPouring ? 0.75 : 0),
    };
  }

  protected override dials(): Dials {
    const { glasses, letters, painter, age } = this;
    const many = Math.max(1, glasses.length);
    const data = new Float32Array(many * ROWS * 4);
    glasses.forEach(({ tilt, low, fill, mixed, shake, foam, pouredAt }, i) => {
      const { left, right, top, bottom } = letters[i];
      const poured = (age - pouredAt) / POUR.each;
      const stream = poured > -0.12 && poured < 1 ? Math.min(1, (1 - poured) * 8) : 0;
      data.set([tilt, low, fill, mixed], i * 4);
      data.set([left, right, top, bottom], (many + i) * 4);
      data.set([shake, foam, this.mouthOf(letters[i]), stream], (many * 2 + i) * 4);
    });
    painter.setPicture('glasses', data, many, ROWS);
    return { ...super.dials(), uShelves: this.shelves() };
  }

  /** The highest place of a letter, which the drink is poured into. */
  private mouthOf({ left, right, top }: Letter): number {
    const { fontSize } = this;
    for (let step = 1; step < 12; step++)
      for (let x = left; x < right; x += 4)
        if (this.depthAt(x, top + step * 0.02 * fontSize) > fontSize * 0.02) return x;
    return (left + right) / 2;
  }

  /** The lowest edge of each line, from the last line up. */
  private shelves(): Float32Array {
    const lines = new Map<number, number>();
    this.letters.forEach(({ line, bottom }) =>
      lines.set(line, Math.max(lines.get(line) ?? 0, bottom))
    );
    const found = [...lines.values()].sort((a, b) => b - a).slice(0, SHELVES);
    return new Float32Array(SHELVES).map((_, i) => found[i] ?? 0);
  }

  protected paint(): HTMLCanvasElement {
    const { painter, drops } = this;
    painter.cover('slosh', { from: { uGlasses: 'glasses' } });
    painter.quads('drops', drops.rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

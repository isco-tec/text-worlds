import { makeRandom } from '../shared/branches.js';
import { Easel } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { layTiles } from '../shared/layTiles.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import {
  MOSS_FRAGMENT,
  SHROOM_FRAGMENT,
  SHROOM_VERTEX,
  SPORE_FRAGMENT,
  SPORE_VERTEX,
} from './shroomShaders.js';

interface Shroom {
  x: number;
  y: number;
  size: number;
  seed: number;
  letter: number;
  bornAt: number;
  bend: number;
  bendSpeed: number;
  /** How much brighter it is than usual. */
  joy: number;
}

interface Spore {
  x: number;
  y: number;
  vx: number;
  vy: number;
  seed: number;
  left: number;
}

const GLOW = [0.02, 0.09, 0.34];
const MOST_SHROOMS = 1300;
const MOST_SPORES = 420;
const GROW = { first: 0.7, lasts: 2, each: 1.1 };
const CALM_SPORES = 16;

/** Mushrooms that shine in the dark and grow on letters of moss. */
export class ShroomScene extends InkScene {
  protected readonly introSeconds = GROW.first + GROW.lasts + GROW.each;
  private shrooms: Shroom[] = [];
  private spores: readonly Spore[] = [];
  private due = 0;
  private readonly shroomRows = new Rows<8>(8, MOST_SHROOMS);
  private readonly sporeRows = new Rows<8>(8, MOST_SPORES);

  static create(size: WorldSize): ShroomScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        moss: MOSS_FRAGMENT,
        finish: finishShader({ glow: [0.3, 0.34, 0.36], exposure: 1.3, corners: 0.5 }),
      },
      crowds: {
        shrooms: { vertex: SHROOM_VERTEX, fragment: SHROOM_FRAGMENT },
        spores: { vertex: SPORE_VERTEX, fragment: SPORE_FRAGMENT },
      },
      glow: GLOW,
    });
    return painter && new ShroomScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink) return;
    const { fontSize, age } = this;
    const random = makeRandom(0.41);
    const places = layTiles(this.ink, fontSize * 0.034, MOST_SHROOMS)
      .map(({ x, y }) => ({
        x: x + (random() - 0.5) * fontSize * 0.085,
        y: y + (random() - 0.5) * fontSize * 0.085 + fontSize * 0.022,
      }))
      .filter(({ x, y }) => this.depthAt(x, y) > -fontSize * 0.006)
      .sort((a, b) => a.y - b.y);
    this.shrooms = places.map(({ x, y }): Shroom => {
      const seed = random();
      const order = this.readAt(x, y);
      const start = isNew ? GROW.first + order * GROW.lasts : age + seed * 0.4;
      // Many small ones, and here and there a big one.
      const size = fontSize * (0.034 + 0.042 * seed ** 2);
      const letter = Math.round(this.letterAt(x, y));
      return {
        x,
        y,
        size,
        seed,
        letter,
        bornAt: start + random() * 0.4,
        bend: 0,
        bendSpeed: 0,
        joy: 0,
      };
    });
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { fontSize, age, unit } = this;
    const reach = fontSize * 0.6;
    this.shrooms.forEach((shroom) => {
      const far = Math.hypot(shroom.x - x, shroom.y - y) + 1;
      const near = Math.exp(-far / reach);
      shroom.bendSpeed += (Math.sign(shroom.x - x) || 1) * near * 26;
      shroom.joy = Math.max(shroom.joy, near * 1.8);
      // The nearest ones are gone in a cloud, and new ones grow there.
      if (far < fontSize * 0.2) shroom.bornAt = age + 0.8 + (far / reach) * 1.6 + shroom.seed * 0.7;
    });
    const cloud = Array.from({ length: 190 }, (): Spore => {
      const way = Math.random() * Math.PI * 2;
      const fast = (60 + 380 * Math.random()) * unit;
      const seed = Math.random();
      return {
        x,
        y,
        vx: Math.cos(way) * fast,
        vy: Math.sin(way) * fast,
        seed,
        left: 2.2 + seed * 2.6,
      };
    });
    this.spores = [...cloud, ...this.spores].slice(0, MOST_SPORES);
  }

  protected advance(seconds: number): void {
    const { shroomRows, hand, fontSize, age, time } = this;
    const reach = fontSize * 0.24;
    shroomRows.clear();
    for (const shroom of this.shrooms) {
      const grown = Math.min(1, Math.max(0, (age - shroom.bornAt) / GROW.each));
      if (grown <= 0) continue;
      const far = Math.hypot(shroom.x - hand.x, shroom.y - hand.y);
      const near = Math.max(0, 1 - far / reach) * hand.presence;
      const push = (hand.vx / fontSize) * near * 22;
      shroom.bendSpeed =
        (shroom.bendSpeed + (push - shroom.bend * 90) * seconds) * Math.exp(-3.2 * seconds);
      shroom.bend = Math.max(-0.9, Math.min(0.9, shroom.bend + shroom.bendSpeed * seconds));
      shroom.joy = Math.max(shroom.joy * Math.exp(-0.9 * seconds), near * 0.8);
      const pop = 1 - (1 - grown) ** 3 * Math.cos(grown * 5);
      const pulse =
        0.72 + 0.28 * Math.sin(time * 1.3 - shroom.x / (fontSize * 0.45) + shroom.seed * 1.5);
      const { x, y, size, bend, seed, joy, letter } = shroom;
      shroomRows.add(
        x,
        y,
        size,
        bend + (seed - 0.5) * 0.35,
        pop,
        seed,
        pulse + joy,
        letter + (seed > 0.9 ? 2 : 0)
      );
    }
    this.moveSpores(seconds);
  }

  private moveSpores(seconds: number): void {
    const { shrooms, unit, time, sporeRows } = this;
    this.due += CALM_SPORES * seconds;
    const born: Spore[] = [];
    for (; this.due >= 1; this.due -= 1) {
      const from = shrooms[Math.floor(Math.random() * shrooms.length)];
      const seed = Math.random();
      if (from)
        born.push({
          x: from.x,
          y: from.y - from.size * 1.4,
          vx: 0,
          vy: -20 * unit,
          seed,
          left: 3 + 3 * seed,
        });
    }
    const drag = Math.exp(-1.7 * seconds);
    this.spores = [...born, ...this.spores]
      .slice(0, MOST_SPORES)
      .map((spore) => {
        const vx =
          (spore.vx +
            Math.sin(time * 1.1 + spore.seed * 40 + spore.y * 0.012) * 40 * unit * seconds) *
          drag;
        const vy = (spore.vy - 34 * unit * seconds) * drag;
        return {
          ...spore,
          vx,
          vy,
          x: spore.x + vx * seconds,
          y: spore.y + vy * seconds,
          left: spore.left - seconds,
        };
      })
      .filter(({ left }) => left > 0);
    sporeRows.clear();
    this.spores.forEach(({ x, y, seed, left }) =>
      sporeRows.add(
        x,
        y,
        (4 + 7 * seed) * unit,
        Math.min(1, left) * (0.6 + 0.4 * Math.sin(time * 4 + seed * 60)),
        seed
      )
    );
  }

  protected paint(): HTMLCanvasElement {
    const { painter, shroomRows, sporeRows } = this;
    painter.cover('moss', { to: 'scene' });
    painter.quads('shrooms', shroomRows, { to: 'scene', mix: 'over', isOnTop: true });
    painter.quads('spores', sporeRows, { to: 'scene', isOnTop: true });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

import type { WorldStep } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { layTiles } from '../shared/layTiles.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { DEEP_FRAGMENT, JELLY_FRAGMENT, JELLY_VERTEX } from './jellyShaders.js';

interface Jelly {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where it is in opening and closing. */
  pump: number;
  seed: number;
  letter: number;
  bornAt: number;
  /** How scared it is, from 0 to 1. */
  fear: number;
}

const GLOW = [0.02, 0.09, 0.34];
const MOST_JELLIES = 1100;
const RISE = { first: 0.1, lasts: 1.6 };
const GAP = 0.074;
const BELL = 0.056;

/** Jellyfish that shine in the deep sea. A tap scares them away, and they drift back. */
export class JellyScene extends InkScene {
  protected readonly introSeconds = 4.4;
  private jellies: Jelly[] = [];
  private readonly rows = new Rows<8>(8, MOST_JELLIES);

  static create(size: WorldSize): JellyScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        deep: DEEP_FRAGMENT,
        finish: finishShader({ glow: [0.26, 0.3, 0.3], exposure: 1.6, corners: 0.5 }),
      },
      crowds: { jellies: { vertex: JELLY_VERTEX, fragment: JELLY_FRAGMENT } },
      glow: GLOW,
    });
    return painter && new JellyScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink) return;
    const { age, fontSize } = this;
    const { height } = this.field.size;
    const before = this.jellies;
    // The lower ones are in front, so that they cover the threads of those above.
    const places = [...layTiles(this.ink, fontSize * GAP, MOST_JELLIES)].sort((a, b) => a.y - b.y);
    this.jellies = places.map(({ x, y }, i): Jelly => {
      const seed = Math.random();
      const known =
        before.length > 0 ? before[Math.floor((i / places.length) * before.length)] : null;
      const from = known ?? {
        x: x + (seed - 0.5) * fontSize * 0.9,
        y: height + fontSize * (0.3 + Math.random() * 0.9),
        vx: 0,
        vy: 0,
        pump: seed * 6.28,
        fear: 0,
      };
      const { x: startX, y: startY, vx, vy, pump, fear } = from;
      const bornAt = isNew ? RISE.first + seed * RISE.lasts : age;
      const letter = Math.round(this.letterAt(x, y));
      return { homeX: x, homeY: y, x: startX, y: startY, vx, vy, pump, seed, letter, bornAt, fear };
    });
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const reach = this.fontSize * 0.85;
    this.jellies.forEach((jelly) => {
      const far = Math.hypot(jelly.x - x, jelly.y - y) + 1;
      if (far > reach) return;
      const near = 1 - far / reach;
      const push = near * this.fontSize * (2.6 + jelly.seed * 2.4);
      jelly.vx += ((jelly.x - x) / far) * push;
      jelly.vy += ((jelly.y - y) / far) * push - push * 0.35;
      jelly.fear = Math.max(jelly.fear, 0.35 + near * 0.65);
    });
  }

  protected override move(seconds: number, step: WorldStep): void {
    const { pointer } = step;
    if (pointer) this.shy(pointer.x, pointer.y, pointer.radius * 0.7, seconds);
    super.move(seconds, step);
  }

  private shy(x: number, y: number, reach: number, seconds: number): void {
    this.jellies.forEach((jelly) => {
      const far = Math.hypot(jelly.x - x, jelly.y - y) + 1;
      if (far > reach) return;
      const push = (1 - far / reach) * this.fontSize * 7 * seconds;
      jelly.vx += ((jelly.x - x) / far) * push;
      jelly.vy += ((jelly.y - y) / far) * push;
      jelly.fear = Math.max(jelly.fear, 0.25);
    });
  }

  protected advance(seconds: number): void {
    const { rows, fontSize, age } = this;
    rows.clear();
    for (const jelly of this.jellies) {
      const since = age - jelly.bornAt;
      if (since < 0) continue;
      this.swim(jelly, seconds);
      const lean = Math.max(-0.7, Math.min(0.7, jelly.vx / (fontSize * 1.5)));
      const size = fontSize * BELL * (0.94 + 0.16 * jelly.seed);
      const breath = 0.86 + 0.14 * Math.sin(this.time * 1.1 + jelly.homeX / fontSize);
      const light = Math.min(1, since) * (breath + jelly.fear * 0.8);
      rows.add(jelly.x, jelly.y, size, lean, jelly.pump, jelly.seed, light, jelly.letter);
    }
  }

  /** Each time it closes, it shoots up a little. In between it sinks. */
  private swim(jelly: Jelly, seconds: number): void {
    const { fontSize, time } = this;
    const { homeX, homeY, seed } = jelly;
    const away = Math.hypot(homeX - jelly.x, homeY - jelly.y) / fontSize;
    jelly.fear *= Math.exp(-0.75 * seconds);
    jelly.pump += seconds * (2.5 + seed + Math.min(4, away * 3.5) + jelly.fear * 7);
    const thrust = Math.max(0, Math.cos(jelly.pump));
    const sway = Math.sin(time * 0.6 + homeX / (fontSize * 0.8)) * fontSize * 0.012;
    const goalX = homeX + sway;
    const goalY = homeY + Math.sin(jelly.pump) * fontSize * 0.007;
    const calm = 1 - Math.min(0.92, jelly.fear * 1.3);
    // Far from home it swims in strokes, and only near it does it settle.
    const stroke = away > 0.25 ? 0.35 + 1.5 * thrust : 1;
    const pull = (away > 0.25 ? 3.4 / Math.max(0.6, away) : 11) * stroke * calm;
    const drag = Math.exp(-(away > 0.25 ? 2 : 4.6) * seconds);
    jelly.vx = (jelly.vx + (goalX - jelly.x) * pull * seconds) * drag;
    jelly.vy = (jelly.vy + (goalY - jelly.y) * pull * seconds) * drag;
    jelly.x += jelly.vx * seconds;
    jelly.y += jelly.vy * seconds;
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.cover('deep', { to: 'scene' });
    painter.quads('jellies', rows, { to: 'scene', mix: 'over', isOnTop: true });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

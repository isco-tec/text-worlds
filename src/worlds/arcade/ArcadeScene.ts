import { sound } from '../../sound/index.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { GAME_FRAGMENT, TUBE_FRAGMENT } from './arcadeShaders.js';

interface Hole {
  x: number;
  y: number;
  age: number;
  seed: number;
}

const GLOW = [0.02, 0.08, 0.32];
const HOLES = 8;
const LONG_AGO = 1000;
/** The words come down in steps, from side to side, as the invaders do. */
const MARCH = { steps: 26, each: 0.105 };
const SHOT_SPEED = 1500;
const POINTS = 40;

/** Words of blocks on an old arcade screen. A ship shoots at whatever is tapped. */
export class ArcadeScene extends InkScene {
  protected readonly introSeconds = MARCH.steps * MARCH.each;
  private holes: readonly Hole[] = [];
  private shot: { x: number; y: number; goalY: number } | null = null;
  private waiting: ReadonlyArray<{ x: number; y: number }> = [];
  private ship = -1;
  private score = 0;

  static create(size: WorldSize): ArcadeScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: { game: GAME_FRAGMENT, tube: TUBE_FRAGMENT },
      glow: GLOW,
    });
    return painter && new ArcadeScene(size, painter);
  }

  private get pixel(): number {
    return Math.max(2.5, Math.round(this.fontSize * 0.0185 * 2) / 2);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.waiting = [...this.waiting, { x, y }].slice(-3);
  }

  protected advance(seconds: number): void {
    const { width, height } = this.field.size;
    this.holes = this.holes.map((hole) => ({ ...hole, age: hole.age + seconds }));
    if (this.ship < 0) this.ship = width / 2;
    const goal =
      this.waiting[0]?.x ??
      (this.hand.presence > 0.3 ? this.hand.x : width * (0.5 + 0.3 * Math.sin(this.time * 0.4)));
    const reach = seconds * width * 1.5;
    this.ship += Math.max(-reach, Math.min(reach, goal - this.ship));
    const next = this.waiting[0];
    if (next && !this.shot && Math.abs(next.x - this.ship) < this.pixel * 2) {
      this.shot = { x: next.x, y: height - this.pixel * 14, goalY: next.y };
      this.waiting = this.waiting.slice(1);
      sound.note({ step: 14, strength: 0.4, side: (next.x / width) * 2 - 1 });
    }
    this.fly(seconds);
  }

  /** The shot goes up until it meets a block, or the place that was tapped. */
  private fly(seconds: number): void {
    const { shot, pixel } = this;
    if (!shot) return;
    const steps = Math.ceil((SHOT_SPEED * seconds) / pixel);
    let { y } = shot;
    for (let i = 0; i < steps; i++) {
      y -= pixel;
      const isBlock = this.depthAt(shot.x, y) > 0 && !this.isHole(shot.x, y);
      if (!isBlock && y > shot.goalY && y > 0) continue;
      this.holes = [{ x: shot.x, y, age: 0, seed: Math.random() }, ...this.holes].slice(0, HOLES);
      if (isBlock) this.score += POINTS;
      this.shot = null;
      sound.note({ step: 3, strength: 0.7, side: 0 });
      return;
    }
    this.shot = { ...shot, y };
  }

  private isHole(x: number, y: number): boolean {
    return this.holes.some(
      (hole) => hole.age < 1.3 && Math.hypot(hole.x - x, hole.y - y) < this.pixel * 6
    );
  }

  protected override dials(): Dials {
    const { shot, holes, pixel } = this;
    const uHoles = new Float32Array(HOLES * 4);
    for (let i = 0; i < HOLES; i++) {
      const { x, y, age, seed } = holes[i] ?? { x: 0, y: 0, age: LONG_AGO, seed: 0 };
      uHoles.set([x, y, age, seed], i * 4);
    }
    const left = Math.max(0, MARCH.steps - Math.floor(this.age / MARCH.each));
    const side = Math.abs(((left + 6) % 12) - 6) * (left > 0 ? 1 : 0);
    const hover = left === 0 ? (Math.floor(this.time * 1.2) % 2) * pixel : 0;
    return {
      ...super.dials(),
      uPixel: pixel,
      uScore: this.score,
      uShip: this.ship,
      uMarch: this.time * 2.2,
      uShot: new Float32Array([shot?.x ?? 0, shot?.y ?? 0, shot ? 1 : 0, 0]),
      uHoles,
      uShift: [side * pixel * 5, -Math.ceil(left / 2) * pixel * 9 + hover],
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('game', { to: 'scene' });
    painter.spreadGlow('scene');
    painter.cover('tube', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

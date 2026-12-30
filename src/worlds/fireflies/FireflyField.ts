import type { Pointer, Targets } from '../../glow/ParticleField.js';
import { DustField } from '../shared/DustField.js';

const COME = { first: 0.2, lasts: 1.5 };
const DARK_SECONDS = 1.5;
/** How bright they stay between two blinks. */
const EMBER = 0.34;

/** Fireflies: each has its own small path near its place, and they blink in waves. */
export class FireflyField extends DustField {
  seed: Float32Array = new Float32Array();
  light: Float32Array = new Float32Array();
  private fontSize = 1;
  private time = 0;
  private startsAt: Float32Array = new Float32Array();
  /** Until when each one is too scared to shine. */
  private darkUntil: Float32Array = new Float32Array();

  setWorld(fontSize: number): void {
    this.fontSize = fontSize;
  }

  override setTargets(targets: Targets): void {
    const isNew = this.count === 0;
    super.setTargets(targets);
    const { count } = this;
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.light = new Float32Array(count);
    this.darkUntil = new Float32Array(count);
    this.startsAt = Float32Array.from(
      { length: count },
      () => this.time + (isNew ? COME.first + Math.random() * COME.lasts : 0)
    );
  }

  /** Out of the grass. */
  protected override placeAround(i: number): void {
    const { width, height } = this.bounds;
    this.x[i] = this.targetX[i] * 0.7 + Math.random() * width * 0.3;
    this.y[i] = height * (0.86 + Math.random() * 0.16);
  }

  scare(x: number, y: number): void {
    const reach = this.fontSize * 0.75;
    for (let i = 0; i < this.count; i++) {
      const [dx, dy] = [this.x[i] - x, this.y[i] - y];
      const far = Math.hypot(dx, dy) + 1;
      if (far > reach) continue;
      const push = (1 - far / reach) * this.fontSize * (3.4 + this.seed[i] * 3);
      this.vx[i] += (dx / far) * push;
      this.vy[i] += (dy / far) * push - push * 0.3;
      this.darkUntil[i] = this.time + 0.25 + (1 - far / reach) * DARK_SECONDS + this.seed[i] * 1.6;
    }
  }

  protected override advance(seconds: number, pointer: Pointer | null): void {
    this.time += seconds;
    const { seed, time, fontSize, targetX, targetY, vx, vy } = this;
    const drag = Math.exp(-3.2 * seconds);
    for (let i = 0; i < this.count; i++) {
      const since = time - this.startsAt[i];
      if (since < 0) continue;
      const loop = time * (0.7 + seed[i] * 0.9) + seed[i] * 60;
      const round = fontSize * (0.006 + 0.012 * seed[i]);
      const goalX = targetX[i] + Math.sin(loop) * round + Math.sin(loop * 2.3) * round * 0.4;
      const goalY = targetY[i] + Math.cos(loop * 1.4) * round;
      const isHome = this.darkUntil[i] < time;
      // Slow at first, as if each one is still looking for its way.
      const pull = Math.min(1, since / 1.8) * (isHome ? 9 : 1.6);
      const wander = Math.max(0, 1 - since / 2.4) * fontSize * 1.4;
      vx[i] = (vx[i] + ((goalX - this.x[i]) * pull + Math.sin(loop * 3) * wander) * seconds) * drag;
      vy[i] =
        (vy[i] + ((goalY - this.y[i]) * pull + Math.cos(loop * 2.6) * wander) * seconds) * drag;
      if (pointer) this.shy(i, pointer, seconds);
      this.x[i] += vx[i] * seconds;
      this.y[i] += vy[i] * seconds;
      this.blink(i, seconds, since, isHome);
    }
  }

  private shy(i: number, { x, y, radius }: Pointer, seconds: number): void {
    const [dx, dy] = [this.x[i] - x, this.y[i] - y];
    const far = Math.hypot(dx, dy) + 1;
    if (far > radius * 0.8) return;
    const push = (1 - far / (radius * 0.8)) * 2600 * seconds;
    this.vx[i] += (dx / far) * push;
    this.vy[i] += (dy / far) * push;
  }

  private blink(i: number, seconds: number, since: number, isHome: boolean): void {
    const { seed, time, fontSize, targetX, targetY } = this;
    const wave =
      time * 0.42 - targetX[i] / (fontSize * 2.6) - targetY[i] / (fontSize * 5) + seed[i] * 0.16;
    const beat = wave - Math.floor(wave);
    const flash = Math.min(1, beat / 0.06) * Math.exp(-Math.max(0, beat - 0.06) * 5.5);
    const steady = EMBER + 0.14 * Math.sin(time * 3 + seed[i] * 70);
    const goal = isHome ? (steady + flash) * Math.min(1, since / 1.2) : 0;
    this.light[i] +=
      (goal - this.light[i]) * Math.min(1, seconds * (goal < this.light[i] ? 7 : 12));
  }
}

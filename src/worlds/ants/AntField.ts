import type { Area } from '../../glow/GlowField.js';
import type { Pointer, Targets } from '../../glow/ParticleField.js';
import { DustField } from '../shared/DustField.js';

const COME = { first: 0.1, lasts: 2.7 };
/** Screen pixels per second, at full letter size. */
const PACE = { walk: 420, flee: 640 };
const TURN_SPEED = 9;
export const COOKIE_SECONDS = 6.5;
const TRAILS = 4;

/** Ants that come in along trails, and stand in the shape of words. */
export class AntField extends DustField {
  seed: Float32Array = new Float32Array();
  way: Float32Array = new Float32Array();
  walked: Float32Array = new Float32Array();
  cookie: { x: number; y: number; size: number; age: number } | null = null;
  private area: Area = { left: 0, top: 0, ...this.bounds };
  private unit = 1;
  private time = 0;
  private startsAt: Float32Array = new Float32Array();
  private scaredUntil: Float32Array = new Float32Array();

  setWorld(area: Area, unit: number): void {
    this.area = area;
    this.unit = unit;
  }

  drop(x: number, y: number, size: number): void {
    this.cookie = { x, y, size, age: 0 };
    for (let i = 0; i < this.count; i++) {
      const far = Math.hypot(this.x[i] - x, this.y[i] - y);
      if (far < size * 3) this.scaredUntil[i] = this.time + 0.55 + this.seed[i] * 0.5;
    }
  }

  override setTargets(targets: Targets): void {
    const isNew = this.count === 0;
    super.setTargets(targets);
    const { count } = this;
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.walked = Float32Array.from({ length: count }, () => Math.random() * 9);
    this.way = Float32Array.from({ length: count }, () => Math.random() * 6);
    this.scaredUntil = new Float32Array(count);
    this.startsAt = Float32Array.from({ length: count }, (_, i) =>
      isNew ? this.time + COME.first + (i / count) * COME.lasts + this.seed[i] * 0.2 : this.time
    );
  }

  /** They come from the corners, in lines. */
  protected override placeAround(i: number): void {
    const { width, height } = this.bounds;
    const trail = i % TRAILS;
    this.x[i] = trail % 2 === 0 ? -30 : width + 30;
    this.y[i] = height * (trail < 2 ? 0.12 : 0.9) + (Math.random() - 0.5) * 26;
  }

  protected override advance(seconds: number, pointer: Pointer | null): void {
    this.time += seconds;
    if (this.cookie) {
      this.cookie = { ...this.cookie, age: this.cookie.age + seconds };
      if (this.cookie.age > COOKIE_SECONDS) this.cookie = null;
    }
    for (let i = 0; i < this.count; i++)
      if (this.time > this.startsAt[i]) this.walk(i, seconds, pointer);
  }

  private walk(i: number, seconds: number, pointer: Pointer | null): void {
    const { seed, time, unit, way } = this;
    const isScared = time < this.scaredUntil[i];
    const [goalX, goalY] = this.goalOf(i);
    let dx = goalX - this.x[i];
    let dy = goalY - this.y[i];
    const far = Math.hypot(dx, dy);
    let pace = Math.min(PACE.walk * (0.8 + 0.5 * seed[i]) * unit * (far > 300 ? 1.5 : 1), far * 7);
    if (isScared && this.cookie) {
      [dx, dy] = [this.x[i] - this.cookie.x, this.y[i] - this.cookie.y];
      pace = PACE.flee * unit;
    }
    if (pointer) {
      const [px, py] = [this.x[i] - pointer.x, this.y[i] - pointer.y];
      const near = Math.hypot(px, py);
      if (near < pointer.radius * 0.7) {
        [dx, dy] = [px, py];
        pace = PACE.flee * unit * (1.2 - near / pointer.radius);
      }
    }
    // Nobody walks in a straight line.
    const wander = Math.sin(time * 5 + seed[i] * 40) * 0.42 * Math.min(1, far / 60);
    const isResting = pace < 9;
    const goal = isResting ? this.restWay(i) : Math.atan2(dy, dx) + wander;
    const turn = Math.atan2(Math.sin(goal - way[i]), Math.cos(goal - way[i]));
    way[i] += turn * Math.min(1, seconds * (isResting ? 2.5 : TURN_SPEED));
    if (isResting) {
      this.walked[i] += seconds * 2.4 * Math.max(0, Math.sin(time * 0.9 + seed[i] * 50));
      return;
    }
    // It lands on its place even when it still looks another way.
    const straight = Math.max(0, 1 - far / 30);
    const [wx, wy] = [Math.cos(way[i]), Math.sin(way[i])];
    const [sx, sy] = [dx / (Math.hypot(dx, dy) + 1e-3), dy / (Math.hypot(dx, dy) + 1e-3)];
    const step = pace * seconds;
    this.x[i] += (wx + (sx - wx) * straight) * step;
    this.y[i] += (wy + (sy - wy) * straight) * step;
    this.walked[i] += (step / unit) * 0.5;
  }

  private restWay(i: number): number {
    const { seed, time } = this;
    return seed[i] * 6.28 + Math.sin(time * 0.5 + seed[i] * 30) * 0.5;
  }

  /** Its place in the words, or a place around the cookie. */
  private goalOf(i: number): [number, number] {
    const { cookie, seed, targetX, targetY } = this;
    const isHungry = cookie && cookie.age > 0.9 + seed[i] && cookie.age < COOKIE_SECONDS - 1.2;
    if (!cookie || !isHungry || !this.isNearCookie(i)) return [targetX[i], targetY[i]];
    const turn = seed[i] * 40 + this.time * 0.25;
    const out = cookie.size * (0.75 + 0.75 * ((seed[i] * 7) % 1));
    return [cookie.x + Math.cos(turn) * out, cookie.y + Math.sin(turn) * out];
  }

  private isNearCookie(i: number): boolean {
    const { cookie, targetX, targetY } = this;
    if (!cookie) return false;
    return Math.hypot(targetX[i] - cookie.x, targetY[i] - cookie.y) < cookie.size * 5;
  }

  /** They carry a crumb after they ate, and until they put it down. */
  crumbOf(i: number): number {
    const { cookie, seed } = this;
    if (cookie && cookie.age > 3 && this.isNearCookie(i)) return 0.9;
    return seed[i] > 0.72 ? 0.55 + seed[i] * 0.45 : 0;
  }
}

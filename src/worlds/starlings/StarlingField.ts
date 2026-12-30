import type { Area } from '../../glow/GlowField.js';
import type { Pointer, Targets } from '../../glow/ParticleField.js';
import { DustField } from '../shared/DustField.js';

/** Seconds the flock plays in the sky before it turns into words. */
const PLAY_SECONDS = 2.7;
const GATHER_SECONDS = 1.7;
const PULL = { flock: 26, home: 20 };
const DRAG = 6.2;
const FASTEST = 1500;
/** How long the hawk is on the screen. */
export const DIVE_SECONDS = 1.5;
const HAWK_REACH = 0.85;

/** Birds that fly as one body: each follows the bird in front of it, a moment later. */
export class StarlingField extends DustField {
  seed: Float32Array = new Float32Array();
  /** Places in the flock, which is round: three numbers for each bird. */
  private place: Float32Array = new Float32Array();
  private area: Area = { left: 0, top: 0, ...this.bounds };
  private fontSize = 1;
  private time = 0;
  private age = 0;
  /** Seconds since the last time the flock was scattered. */
  private scare: Float32Array = new Float32Array();
  private dive: { x: number; y: number; age: number; side: number } | null = null;

  setWorld(area: Area, fontSize: number): void {
    this.area = area;
    this.fontSize = fontSize;
  }

  /** Where the hawk is, while it dives. */
  get hawk(): { x: number; y: number; way: number; age: number } | null {
    if (!this.dive) return null;
    const { x, y, age, side } = this.dive;
    const t = age / DIVE_SECONDS;
    const at = (part: number): [number, number] => [
      x + side * (part - 0.42) * this.bounds.width * 0.85,
      y - Math.abs(part - 0.42) ** 1.5 * this.bounds.height * 2.4,
    ];
    const [hx, hy] = at(t);
    const [nx, ny] = at(t + 0.01);
    return { x: hx, y: hy, way: Math.atan2(ny - hy, nx - hx), age };
  }

  startDive(x: number, y: number): void {
    if (this.dive && this.dive.age < 0.5) return;
    this.dive = { x, y, age: 0, side: Math.random() < 0.5 ? -1 : 1 };
  }

  override setTargets(targets: Targets): void {
    const before = { count: this.count, seed: this.seed, place: this.place, scare: this.scare };
    super.setTargets(targets);
    const { count } = this;
    const from = (i: number): number => Math.floor((i * before.count) / count);
    if (before.count === 0) this.age = 0;
    this.seed = Float32Array.from(
      { length: count },
      (_, i) => before.seed[from(i)] ?? Math.random()
    );
    this.scare = Float32Array.from({ length: count }, (_, i) => before.scare[from(i)] ?? 0);
    this.place = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const turn = Math.random() * Math.PI * 2;
      const out = Math.sqrt(Math.random());
      this.place.set([Math.cos(turn) * out, Math.sin(turn) * out, Math.random() * 2 - 1], i * 3);
    }
  }

  protected override placeAround(i: number): void {
    this.x[i] = -80 - Math.random() * this.bounds.width * 0.5;
    this.y[i] = this.bounds.height * (0.2 + Math.random() * 0.25);
  }

  protected override advance(seconds: number, pointer: Pointer | null): void {
    this.time += seconds;
    this.age += seconds;
    if (this.dive) {
      this.dive.age += seconds;
      if (this.dive.age > DIVE_SECONDS) this.dive = null;
    }
    const { hawk } = this;
    const drag = Math.exp(-DRAG * seconds);
    for (let i = 0; i < this.count; i++) {
      if (hawk) this.flee(i, hawk.x, hawk.y, this.fontSize * HAWK_REACH, 1, seconds);
      if (pointer) this.flee(i, pointer.x, pointer.y, pointer.radius * 0.95, 0.35, seconds);
      this.steer(i, seconds);
      this.vx[i] *= drag;
      this.vy[i] *= drag;
      const speed = Math.hypot(this.vx[i], this.vy[i]);
      const most = speed > FASTEST ? FASTEST / speed : 1;
      this.x[i] += this.vx[i] * most * seconds;
      this.y[i] += this.vy[i] * most * seconds;
      this.scare[i] = Math.max(0, this.scare[i] - seconds * 0.55);
    }
  }

  private steer(i: number, seconds: number): void {
    const seed = this.seed[i];
    const joins = (this.age - PLAY_SECONDS - seed * 1.1) / GATHER_SECONDS;
    const home = Math.min(1, Math.max(0, joins)) * (1 - Math.min(1, this.scare[i] * 1.6));
    let x = 0;
    let y = 0;
    if (home < 1) [x, y] = this.inFlock(i);
    if (home > 0) {
      // Nobody hangs still in the air: small rounds, in waves that run through the words.
      const { targetX, targetY, time, fontSize } = this;
      const turn = time * (2.2 + seed) + seed * 40;
      const sway = Math.sin(time * 1.1 + targetX[i] / (fontSize * 0.5)) * fontSize * 0.008;
      const round = fontSize * (0.004 + 0.007 * seed);
      x += (targetX[i] + Math.cos(turn) * round + sway - x) * home;
      y += (targetY[i] + Math.sin(turn * 1.3) * round + sway * 0.6 - y) * home;
    }
    const pull = (PULL.flock + (PULL.home - PULL.flock) * home) * seconds;
    this.vx[i] += (x - this.x[i]) * pull;
    this.vy[i] += (y - this.y[i]) * pull;
  }

  /** The flock's body: a round cloud that is stretched, twisted and folded as it goes. */
  private inFlock(i: number): [number, number] {
    const { area, place, time, age, fontSize } = this;
    const [px, py, pz] = [place[i * 3], place[i * 3 + 1], place[i * 3 + 2]];
    const t = time - pz * 0.55 - px * 0.22;
    const enter = Math.min(1, age / 1.9);
    const midX = area.left + area.width * (0.5 + 0.23 * Math.sin(t * 0.9));
    const midY = area.top + area.height * (0.42 + 0.17 * Math.sin(t * 1.37 + 1));
    const size = fontSize * (0.62 + 0.2 * Math.sin(t * 1.9));
    const fold = Math.sin(px * 2.4 + t * 2.1) * 0.6;
    const turn = t * 0.8 + pz * 1.5 + fold;
    const long = size * (1.35 + 0.5 * Math.sin(t * 1.3 + 2));
    const x = px * long * Math.cos(turn) - (py * 0.5 + fold * 0.6) * size * Math.sin(turn);
    const y = px * long * Math.sin(turn) * 0.62 + (py * 0.5 + fold * 0.6) * size * Math.cos(turn);
    const from = -area.width * 0.6 * (1 - enter) ** 2;
    return [midX + x + from, midY + y];
  }

  private flee(
    i: number,
    x: number,
    y: number,
    reach: number,
    power: number,
    seconds: number
  ): void {
    const dx = this.x[i] - x;
    const dy = this.y[i] - y;
    const far = Math.hypot(dx, dy);
    if (far > reach || far < 0.01) return;
    const push = (1 - far / reach) * power;
    this.vx[i] += ((dx / far) * 11000 - dy * 14) * push * seconds;
    this.vy[i] += ((dy / far) * 11000 + dx * 14) * push * seconds;
    if (power > 0.5) this.scare[i] = Math.min(1.25, this.scare[i] + push * seconds * 13);
  }
}

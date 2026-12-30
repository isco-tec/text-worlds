import type { Area } from '../../glow/GlowField.js';
import type { Pointer, Targets } from '../../glow/ParticleField.js';
import { DustField } from '../shared/DustField.js';

const SWIM_SECONDS = 2;
const GATHER_SECONDS = 1.5;
export const PASS_SECONDS = 2.6;
const PULL = 15;
const DRAG = 5;

/** A school of fish that swims in, turns, and holds in the words. */
export class FishField extends DustField {
  seed: Float32Array = new Float32Array();
  way: Float32Array = new Float32Array();
  /** How much of its side is seen: 1 swims to the right, -1 to the left. */
  side: Float32Array = new Float32Array();
  flash: Float32Array = new Float32Array();
  beat: Float32Array = new Float32Array();
  shark: { x: number; y: number; age: number; from: number } | null = null;
  private place: Float32Array = new Float32Array();
  private scare: Float32Array = new Float32Array();
  private area: Area = { left: 0, top: 0, ...this.bounds };
  private fontSize = 1;
  private time = 0;
  private age = 0;

  setWorld(area: Area, fontSize: number): void {
    this.area = area;
    this.fontSize = fontSize;
  }

  pass(x: number, y: number): void {
    if (this.shark && this.shark.age < PASS_SECONDS * 0.6) return;
    const from = Math.random() < 0.5 ? -1 : 1;
    this.shark = { x, y, age: 0, from };
  }

  get sharkAt(): { x: number; y: number; from: number; age: number } | null {
    if (!this.shark) return null;
    const { x, y, age, from } = this.shark;
    const part = age / PASS_SECONDS - 0.42;
    const { width, height } = this.bounds;
    return {
      x: x + from * -part * (width + this.fontSize * 4) * 1.15,
      y: y + part * part * height * 0.5 * (y > height / 2 ? 1 : -1),
      from: -from,
      age,
    };
  }

  override setTargets(targets: Targets): void {
    const isNew = this.count === 0;
    super.setTargets(targets);
    const { count } = this;
    if (isNew) this.age = 0;
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.scare = new Float32Array(count);
    this.flash = new Float32Array(count);
    this.beat = Float32Array.from({ length: count }, () => Math.random() * 6);
    this.way = new Float32Array(count);
    this.side = new Float32Array(count).fill(1);
    this.place = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const turn = Math.random() * Math.PI * 2;
      const out = Math.sqrt(Math.random());
      this.place.set([Math.cos(turn) * out, Math.sin(turn) * out], i * 2);
    }
  }

  protected override placeAround(i: number): void {
    this.x[i] = -100 - Math.random() * this.bounds.width * 0.4;
    this.y[i] = this.bounds.height * (0.35 + Math.random() * 0.3);
  }

  protected override advance(seconds: number, pointer: Pointer | null): void {
    this.time += seconds;
    this.age += seconds;
    if (this.shark) this.shark = { ...this.shark, age: this.shark.age + seconds };
    if (this.shark && this.shark.age > PASS_SECONDS) this.shark = null;
    const { sharkAt } = this;
    const drag = Math.exp(-DRAG * seconds);
    for (let i = 0; i < this.count; i++) {
      if (sharkAt) this.flee(i, sharkAt.x, sharkAt.y, this.fontSize * 1.15, 1, seconds);
      if (pointer) this.flee(i, pointer.x, pointer.y, pointer.radius, 0.45, seconds);
      this.swim(i, seconds, drag);
    }
  }

  private swim(i: number, seconds: number, drag: number): void {
    const { seed, time, fontSize, targetX, targetY, vx, vy } = this;
    const part = (this.age - SWIM_SECONDS - seed[i] * 1.3) / GATHER_SECONDS;
    const home = Math.min(1, Math.max(0, part)) * (1 - Math.min(1, this.scare[i] * 1.5));
    let [x, y] = home < 1 ? this.inSchool(i) : [0, 0];
    // The words sway a little, as if a current went through them.
    const sway = Math.sin(time * 0.9 + targetX[i] / (fontSize * 0.55)) * fontSize * 0.011;
    x +=
      (targetX[i] + sway * 0.7 + Math.sin(time * 1.4 + seed[i] * 30) * fontSize * 0.005 - x) * home;
    y += (targetY[i] + sway - y) * home;
    vx[i] = (vx[i] + (x - this.x[i]) * PULL * seconds) * drag;
    vy[i] = (vy[i] + (y - this.y[i]) * PULL * seconds) * drag;
    this.x[i] += vx[i] * seconds * 4;
    this.y[i] += vy[i] * seconds * 4;
    this.scare[i] = Math.max(0, this.scare[i] - seconds * 0.6);
    this.face(i, seconds, home);
  }

  /** At home they all face the same way, and turn around together in a wave now and then. */
  private face(i: number, seconds: number, home: number): void {
    const { vx, vy, targetX, area, time } = this;
    const speed = Math.hypot(vx[i], vy[i]) * 4;
    const across = (targetX[i] - area.left) / Math.max(1, area.width);
    const round = (time - across * 1.1 - this.seed[i] * 0.25) / 6.5;
    const isRight = Math.floor(round) % 2 === 0;
    const moving = Math.min(1, speed / 130) * (1 - home * 0.75);
    const goal = moving > 0.35 ? Math.sign(vx[i]) || 1 : isRight ? 1 : -1;
    const before = this.side[i];
    this.side[i] += (goal - before) * Math.min(1, seconds * 6.5);
    this.flash[i] *= Math.exp(-4 * seconds);
    if (before * goal < 0) this.flash[i] = 0.9;
    const tilt =
      moving > 0.35 ? Math.atan2(vy[i], Math.abs(vx[i])) : Math.sin(time + this.seed[i] * 9) * 0.07;
    this.way[i] += (Math.max(-1.1, Math.min(1.1, tilt)) - this.way[i]) * Math.min(1, seconds * 7);
    this.beat[i] -= seconds * (5 + Math.min(16, speed * 0.05) + this.seed[i] * 2);
  }

  private inSchool(i: number): [number, number] {
    const { area, place, age, fontSize } = this;
    const [px, py] = [place[i * 2], place[i * 2 + 1]];
    const t = this.time - px * 0.35;
    const enter = Math.min(1, age / 1.6);
    const midX = area.left + area.width * (0.5 + 0.28 * Math.sin(t * 0.95));
    const midY = area.top + area.height * (0.5 + 0.2 * Math.sin(t * 1.5 + 0.6));
    const long = fontSize * (1.15 + 0.3 * Math.sin(t * 1.2));
    const thick = fontSize * (0.42 + 0.12 * Math.sin(t * 1.9 + 1));
    const curl = Math.sin(px * 2.3 + t * 1.3) * fontSize * 0.3;
    const from = -area.width * 0.8 * (1 - enter) ** 2;
    return [midX + px * long + from, midY + py * thick + curl];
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
    const push = (1 - far / reach) * power * seconds;
    this.vx[i] += (dx / far) * 4200 * push;
    this.vy[i] += (dy / far) * 6200 * push;
    if (power > 0.5) this.scare[i] = Math.min(1.1, this.scare[i] + push * 14);
  }
}

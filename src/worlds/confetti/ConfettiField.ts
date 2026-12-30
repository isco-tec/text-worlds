import type { Area } from '../../glow/GlowField.js';
import { findNearest } from '../../glow/nearest.js';
import {
  MAX_FRAME_MS,
  ParticleField,
  type Pointer,
  type Targets,
} from '../../glow/ParticleField.js';

/** When the last pieces have reached the words, in seconds. */
export const FORMED_AFTER = 3.6;
/** Air stops paper quickly, and then it only drifts down. Per second. */
const AIR = 2.3;
const GRAVITY = 330;
const HOME = { pull: 34, drag: 6.4 };
/** Seconds a piece spends in the air before it looks for its place. */
const FLIGHT = { shortest: 0.9, longest: 1.5, byPlace: 0.9 };
const SECOND_CANNON_AFTER = 0.22;
/** A finger that goes by makes wind. How far it reaches, for each pixel of the letters' size. */
const WIND = { reach: 0.42, smallest: 46, lift: 0.35, push: 5.2, spin: 0.05 };
const POP = { reach: 1.5, speed: 1150 };
/** How quickly paper that was blown away remembers its place, per second. */
const CALM = 0.85;

/** Paper in the shape of words. Each piece tumbles on its way and settles slightly askew. */
export class ConfettiField extends ParticleField {
  /** Three turns for each piece, one after another. */
  turn: Float32Array = new Float32Array();
  seed: Float32Array = new Float32Array();
  private spin: Float32Array = new Float32Array();
  private rest: Float32Array = new Float32Array();
  /** From 0, in its place, to 1, blown away. */
  private stir: Float32Array = new Float32Array();
  private homeAt: Float32Array = new Float32Array();
  private bornAt: Float32Array = new Float32Array();
  private area: Area = { left: 0, top: 0, ...this.bounds };
  private time = 0;
  private fontSize = 1;
  private isRightToLeft = false;
  private finger: { x: number; y: number } | null = null;

  get isFormed(): boolean {
    return this.time >= FORMED_AFTER;
  }

  get seconds(): number {
    return this.time;
  }

  isBorn(i: number): boolean {
    return this.time >= this.bornAt[i];
  }

  setArea(area: Area): void {
    this.area = area;
  }

  setLetters(fontSize: number, isRightToLeft: boolean): void {
    this.fontSize = fontSize;
    this.isRightToLeft = isRightToLeft;
  }

  /** The two cannons, at the bottom corners of the free part of the screen. */
  get cannons(): ReadonlyArray<{ x: number; y: number; at: number }> {
    const { left, width } = this.area;
    const y = this.bounds.height + 10;
    return [
      { x: left - 10, y, at: 0 },
      { x: left + width + 10, y, at: SECOND_CANNON_AFTER },
    ];
  }

  override setTargets(targets: Targets, isSameText = false): void {
    const before = { ...this };
    const count = targets.xs.length;
    super.setTargets(targets);
    const random = (size: number, spread: number): Float32Array =>
      Float32Array.from({ length: size }, () => (Math.random() - 0.5) * 2 * spread);
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.rest = random(count * 3, 0.5).map((turn, i) => (i % 3 === 2 ? turn * 6.3 : turn));
    this.turn = random(count * 3, Math.PI);
    this.spin = random(count * 3, 9);
    this.stir = new Float32Array(count);
    this.homeAt = new Float32Array(count);
    this.bornAt = new Float32Array(count);
    if (before.count === 0) return this.load();

    const nearest = isSameText
      ? findNearest({ xs: before.targetX, ys: before.targetY }, targets)
      : null;
    for (let i = 0; i < count; i++) {
      const from = nearest?.[i] ?? Math.floor((i * before.count) / count);
      this.bornAt[i] = before.bornAt[from];
      this.homeAt[i] = before.homeAt[from];
      if (nearest) {
        this.x[i] = targets.xs[i] + before.x[from] - before.targetX[from];
        this.y[i] = targets.ys[i] + before.y[from] - before.targetY[from];
      } else this.stir[i] = 0.35;
    }
  }

  override settle(): void {
    super.settle();
    this.turn.set(this.rest);
    this.stir.fill(0);
    this.time = Math.max(this.time, FORMED_AFTER);
  }

  override isStill(): boolean {
    return false;
  }

  /** A popper goes off here and blows the paper around it away. */
  burst(x: number, y: number): void {
    const reach = Math.max(120, this.fontSize * POP.reach);
    for (let i = 0; i < this.count; i++) {
      const dx = this.x[i] - x;
      const dy = this.y[i] - y;
      const distance = Math.hypot(dx, dy) + 1;
      if (distance > reach) continue;
      const power = (1 - distance / reach) ** 1.5 * (0.6 + 0.8 * this.seed[i]);
      this.vx[i] += (dx / distance) * POP.speed * power;
      this.vy[i] += (dy / distance - 0.55) * POP.speed * power;
      this.stir[i] = Math.max(this.stir[i], Math.min(1, power * 1.6));
    }
  }

  override step(elapsedMs: number, pointer: Pointer | null): void {
    const seconds = Math.min(elapsedMs, MAX_FRAME_MS) / 1000;
    if (seconds <= 0) return;
    this.time += seconds;
    this.blow(pointer, seconds);
    const steps = Math.ceil(seconds / 0.012);
    for (let step = 0; step < steps; step++) this.drift(seconds / steps);
  }

  private drift(seconds: number): void {
    const { x, y, vx, vy, targetX, targetY, turn, spin, rest, stir, seed, time } = this;
    const air = Math.exp(-AIR * seconds);
    const calm = Math.exp(-CALM * seconds);
    for (let i = 0; i < this.count; i++) {
      if (time < this.bornAt[i]) continue;
      const looking = Math.min(1, Math.max(0, (time - this.homeAt[i]) * 1.4));
      stir[i] *= calm;
      const home = looking * (1 - stir[i]) ** 2;
      // Paper slides from side to side as it falls.
      const flutter = Math.sin(time * (3 + seed[i] * 4) + seed[i] * 80) * 260 * (1 - home);
      const ax = flutter + (targetX[i] - x[i]) * HOME.pull * home;
      const ay = GRAVITY * (1 - home) + (targetY[i] - y[i]) * HOME.pull * home;
      const drag = air * Math.exp(-HOME.drag * home * seconds);
      vx[i] = (vx[i] + ax * seconds) * drag;
      vy[i] = (vy[i] + ay * seconds) * drag;
      x[i] += vx[i] * seconds;
      y[i] += vy[i] * seconds;

      const away = Math.min(1, (Math.abs(targetX[i] - x[i]) + Math.abs(targetY[i] - y[i])) / 90);
      const still = home * (1 - away);
      const quiver = Math.sin(time * 1.3 + seed[i] * 50) * 0.22;
      for (let axis = 0; axis < 3; axis++) {
        const at = i * 3 + axis;
        turn[at] += spin[at] * seconds * (1 - still);
        // The nearest turn that looks like its place, so it never unwinds.
        const goal = rest[at] + quiver * (axis === 2 ? 0.2 : 1);
        const wound = turn[at] - goal;
        const off = wound - Math.round(wound / (2 * Math.PI)) * 2 * Math.PI;
        turn[at] -= off * Math.min(1, seconds * 7 * still);
      }
    }
  }

  private blow(pointer: Pointer | null, seconds: number): void {
    const last = this.finger ?? pointer;
    this.finger = pointer && { x: pointer.x, y: pointer.y };
    if (!pointer || !last) return;
    const moveX = Math.max(-2600, Math.min(2600, (pointer.x - last.x) / seconds));
    const moveY = Math.max(-2600, Math.min(2600, (pointer.y - last.y) / seconds));
    const speed = Math.hypot(moveX, moveY);
    const reach = Math.max(WIND.smallest, this.fontSize * WIND.reach);
    for (let i = 0; i < this.count; i++) {
      const dx = this.x[i] - pointer.x;
      const dy = this.y[i] - pointer.y;
      const distance = Math.hypot(dx, dy) + 1;
      if (distance > reach) continue;
      const near = (1 - distance / reach) ** 2;
      const wild = 0.5 + this.seed[i];
      this.vx[i] += (moveX * WIND.push * near * wild + (dx / distance) * 900 * near) * seconds;
      this.vy[i] +=
        ((moveY - speed * WIND.lift) * WIND.push * near * wild + (dy / distance) * 900 * near) *
        seconds;
      this.stir[i] = Math.min(1, this.stir[i] + near * (0.25 + speed * 0.0042) * seconds * 9);
      for (let axis = 0; axis < 3; axis++)
        this.turn[i * 3 + axis] += near * speed * WIND.spin * seconds * (this.seed[i] - 0.5) * 6;
    }
  }

  /** Puts every piece in a cannon, aimed to come down near its place. */
  private load(): void {
    this.time = 0;
    const { area, cannons, targetX, targetY } = this;
    const from = targetX.reduce((a, b) => Math.min(a, b), Infinity);
    const size = Math.max(1, targetX.reduce((a, b) => Math.max(a, b), 0) - from);
    for (let i = 0; i < this.count; i++) {
      const cannon = cannons[i % 2];
      const fromLeft = (targetX[i] - from) / size;
      const place = this.isRightToLeft ? 1 - fromLeft : fromLeft;
      this.x[i] = cannon.x;
      this.y[i] = cannon.y;
      this.bornAt[i] = cannon.at + Math.random() ** 2 * 0.35;
      const flight = FLIGHT.shortest + Math.random() * (FLIGHT.longest - FLIGHT.shortest);
      this.homeAt[i] = this.bornAt[i] + flight + place * FLIGHT.byPlace;
      // In still air, speed divided by drag is how far a piece gets.
      const aimX = targetX[i] + (Math.random() - 0.5) * area.width * 0.55;
      const aimY = targetY[i] - (0.12 + Math.random() * 0.5) * this.bounds.height;
      this.vx[i] = (aimX - cannon.x) * AIR;
      this.vy[i] = (aimY - cannon.y) * AIR;
    }
  }
}

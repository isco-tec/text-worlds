import type { Area } from '../../glow/GlowField.js';
import { findNearest } from '../../glow/nearest.js';
import {
  MAX_FRAME_MS,
  MAX_STEP_MS,
  ParticleField,
  type Pointer,
  type Targets,
} from '../../glow/ParticleField.js';
import { distanceAfter, HoneyPour } from './HoneyPour.js';
import { HoneyThreads } from './HoneyThreads.js';

/** The opening: honey pours in from above and fills the letters from the bottom. In seconds. */
const POUR = { across: 0.55, up: 1.15, stray: 0.12 };
export const FORMED_AFTER = 2.6;
/** The part of a letter that one stream fills, for each pixel of the letters' size. */
const COLUMN = 0.17;
/** Pull towards a place, per second squared, and drag, per second. Soft, so honey wobbles. */
const REST = { pull: 78, drag: 8.6 };
const HELD = { pull: 520, drag: 30 };
/** Letters lean towards a finger that comes near. */
const LEAN = 0.24;
const TAP = { speed: 560, reach: 1.1 };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Honey in the shape of words: it wobbles, sticks to a finger and snaps back. */
export class HoneyField extends ParticleField {
  /** Size of each bit of honey, where 1 is normal and 0 is not there yet. */
  scale: Float32Array = new Float32Array();
  readonly threads = new HoneyThreads();
  readonly pour = new HoneyPour();
  private seed: Float32Array = new Float32Array();
  private bornAt: Float32Array = new Float32Array();
  private isFalling: Uint8Array = new Uint8Array();
  private area: Area = { left: 0, top: 0, ...this.bounds };
  private time = 0;
  private fontSize = 1;
  private isRightToLeft = false;

  get isFormed(): boolean {
    return this.time >= FORMED_AFTER;
  }

  get seconds(): number {
    return this.time;
  }

  setArea(area: Area): void {
    this.area = area;
  }

  /** Told before the words themselves. */
  setLetters(fontSize: number, isRightToLeft: boolean): void {
    this.fontSize = fontSize;
    this.isRightToLeft = isRightToLeft;
  }

  override setTargets(targets: Targets, isSameText = false): void {
    const before = { ...this };
    const count = targets.xs.length;
    const isPoured = this.count === 0;
    this.threads.letGo();
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.scale = new Float32Array(count).fill(isPoured ? 0 : 1);
    this.isFalling = new Uint8Array(count).fill(isPoured ? 1 : 0);
    this.bornAt = new Float32Array(count);
    super.setTargets(targets);
    this.threads.resize(count);
    if (isPoured) return this.planPour();

    const nearest = isSameText
      ? findNearest({ xs: before.targetX, ys: before.targetY }, targets)
      : null;
    for (let i = 0; i < count; i++) {
      const from = nearest?.[i] ?? Math.floor((i * before.count) / count);
      this.scale[i] = before.scale[from];
      this.isFalling[i] = before.isFalling[from];
      this.bornAt[i] = before.bornAt[from];
      if (!nearest) continue;
      this.x[i] = targets.xs[i] + before.x[from] - before.targetX[from];
      this.y[i] = targets.ys[i] + before.y[from] - before.targetY[from];
    }
  }

  override settle(): void {
    super.settle();
    this.pour.start(this.top);
    this.scale.fill(1);
    this.isFalling.fill(0);
    this.time = Math.max(this.time, FORMED_AFTER);
  }

  /** Honey never quite rests: it drips. */
  override isStill(): boolean {
    return false;
  }

  /** A tap makes the letters around it jump aside. False where there was no honey to tap. */
  burst(x: number, y: number): boolean {
    this.threads.letGo();
    const reach = this.fontSize * TAP.reach;
    const isOn = this.fontSize * 0.12;
    let isHit = false;
    for (let i = 0; i < this.count; i++) {
      const dx = this.x[i] - x;
      const dy = this.y[i] - y;
      const distance = Math.hypot(dx, dy) + 1;
      if (distance < isOn) isHit = true;
      if (distance > reach) continue;
      const push = (TAP.speed * (this.fontSize / 330) * (1 - distance / reach) ** 2) / distance;
      this.vx[i] += dx * push;
      this.vy[i] += dy * push;
    }
    return isHit;
  }

  override step(elapsedMs: number, pointer: Pointer | null): void {
    const frameMs = Math.min(elapsedMs, MAX_FRAME_MS);
    if (frameMs <= 0) return;
    this.threads.follow(this, pointer, this.fontSize, frameMs / 1000);
    const steps = Math.ceil(frameMs / MAX_STEP_MS);
    const seconds = frameMs / steps / 1000;
    for (let step = 0; step < steps; step++) {
      this.time += seconds;
      this.flow(seconds, pointer);
    }
  }

  private flow(seconds: number, pointer: Pointer | null): void {
    const { x, y, vx, vy, targetX, targetY, scale, isFalling, bornAt, time, fontSize } = this;
    const { goalX, goalY, isHeld, size } = this.threads;
    const reach = fontSize * 0.3;
    const wave = fontSize * 0.0035;

    for (let i = 0; i < this.count; i++) {
      if (isFalling[i]) {
        this.land(i, time - bornAt[i]);
        continue;
      }
      let toX = targetX[i];
      let toY = targetY[i];
      const held = isHeld[i] === 1;
      if (held) {
        toX = goalX[i];
        toY = goalY[i];
      } else {
        toX += Math.sin(time * 1.1 + toY * 0.02) * wave;
        toY += Math.sin(time * 0.9 + toX * 0.016) * wave;
        if (pointer) {
          const dx = pointer.x - toX;
          const dy = pointer.y - toY;
          const near = 1 - (dx * dx + dy * dy) / (reach * reach);
          if (near > 0) {
            toX += dx * near * LEAN;
            toY += dy * near * LEAN;
          }
        }
      }
      const { pull, drag } = held ? HELD : REST;
      vx[i] += ((toX - x[i]) * pull - vx[i] * drag) * seconds;
      vy[i] += ((toY - y[i]) * pull - vy[i] * drag) * seconds;
      x[i] += vx[i] * seconds;
      y[i] += vy[i] * seconds;
      scale[i] += ((held ? size[i] : 1) - scale[i]) * Math.min(1, seconds * 14);
    }
  }

  /** It is part of the stream until it reaches its place, and spreads from there. */
  private land(i: number, falling: number): void {
    const { x, y, vx, vy, targetX, targetY, isFalling, fontSize } = this;
    if (falling <= 0 || this.top + distanceAfter(falling) < targetY[i]) return;
    isFalling[i] = 0;
    x[i] = this.columnOf(targetX[i]).middle;
    y[i] = targetY[i];
    vx[i] = (targetX[i] - x[i]) * 4;
    vy[i] = fontSize * 0.35;
    this.pour.land(this.columnOf(targetX[i]).column, y[i]);
  }

  private get top(): number {
    return Math.min(this.area.top, 0) - this.fontSize * 0.1;
  }

  private columnOf(x: number): { column: number; middle: number } {
    const width = this.fontSize * COLUMN;
    const column = Math.floor(x / width);
    return { column, middle: (column + 0.5) * width };
  }

  /** Gives every bit its stream and its moment, the lowest and the first letters first. */
  private planPour(): void {
    const { targetX, targetY, count, isRightToLeft } = this;
    this.time = 0;
    this.pour.start(this.top);
    if (count === 0) return;
    const range = (values: Float32Array): { from: number; size: number } => {
      const from = values.reduce((a, b) => Math.min(a, b), Infinity);
      return { from, size: Math.max(1, values.reduce((a, b) => Math.max(a, b), 0) - from) };
    };
    const across = range(targetX);
    const down = range(targetY);
    for (let i = 0; i < count; i++) {
      const fromLeft = clamp01((targetX[i] - across.from) / across.size);
      const place = isRightToLeft ? 1 - fromLeft : fromLeft;
      const height = 1 - clamp01((targetY[i] - down.from) / down.size);
      const { column, middle } = this.columnOf(targetX[i]);
      this.bornAt[i] = place * POUR.across + height * POUR.up + this.seed[i] * POUR.stray;
      this.x[i] = middle;
      this.y[i] = this.top;
      this.vx[i] = 0;
      this.vy[i] = 0;
      this.pour.plan(column, middle, this.bornAt[i], targetY[i]);
    }
  }
}

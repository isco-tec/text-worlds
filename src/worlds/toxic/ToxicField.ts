import { findNearest } from '../../glow/nearest.js';
import {
  MAX_FRAME_MS,
  ParticleField,
  type Pointer,
  type Targets,
} from '../../glow/ParticleField.js';

const IS = { waiting: 0, home: 1, melting: 2, puddle: 3 } as const;

const HOME = { pull: 48, drag: 9.5 };
/** How fast melted acid runs, for each pixel of the letters' size, in a second. */
const RUN_SPEED = 1.9;
/** How far a melt reaches, for each pixel of the letters' size. About one letter. */
const MELT_REACH = 0.62;
/** Seconds from the first bit to run to the last. The lowest go first, so the rest hangs on. */
const MELT_TIME = 1.05;
const PUDDLE_TIME = { shortest: 0.5, longest: 1.7 };
/** Seconds from the first letter to the last, when acid shoots up into the words. */
const FILL_TIME = 1.7;
const FINGER = { reach: 0.2, push: 2600, heat: 2.6 };

/** Acid in the shape of words. It boils, melts down and climbs back up. */
export class ToxicField extends ParticleField {
  /** 0 in a letter and 1 far from its place, where each bit is a drop of its own. */
  stray: Float32Array = new Float32Array();
  private is: Uint8Array = new Uint8Array();
  private timer: Float32Array = new Float32Array();
  private heat: Float32Array = new Float32Array();
  private speed: Float32Array = new Float32Array();
  private time = 0;
  private fontSize = 1;
  private spacing = 1;
  private isRightToLeft = false;

  get isFormed(): boolean {
    return this.time >= FILL_TIME + 1;
  }

  isShown(i: number): boolean {
    return this.is[i] !== IS.waiting;
  }

  setLetters(fontSize: number, spacing: number, isRightToLeft: boolean): void {
    this.fontSize = fontSize;
    this.spacing = spacing;
    this.isRightToLeft = isRightToLeft;
  }

  override setTargets(targets: Targets, isSameText = false): void {
    const { x, y, targetX, targetY, is, timer, count: had } = this;
    const nearest = isSameText && had ? findNearest({ xs: targetX, ys: targetY }, targets) : null;
    super.setTargets(targets);
    const { count } = this;
    this.stray = new Float32Array(count);
    this.heat = new Float32Array(count);
    this.speed = Float32Array.from({ length: count }, () => 0.75 + Math.random() * 0.5);
    this.is = new Uint8Array(count).fill(IS.home);
    this.timer = new Float32Array(count);
    if (had === 0) return this.fill();
    for (let i = 0; i < count; i++) {
      const from = nearest?.[i] ?? Math.floor((i * had) / count);
      this.is[i] = is[from];
      this.timer[i] = timer[from];
      if (!nearest) continue;
      this.x[i] = targets.xs[i] + x[from] - targetX[from];
      this.y[i] = targets.ys[i] + y[from] - targetY[from];
    }
  }

  override settle(): void {
    super.settle();
    this.is.fill(IS.home);
    this.stray.fill(0);
    this.time = Math.max(this.time, FILL_TIME + 1);
  }

  override isStill(): boolean {
    return false;
  }

  /** The acid around here lets go and runs down. True where there was any. */
  melt(x: number, y: number, reach = this.fontSize * MELT_REACH): boolean {
    let isHit = false;
    for (let i = 0; i < this.count; i++) {
      if (this.is[i] !== IS.home) continue;
      const far = Math.hypot(this.x[i] - x, this.y[i] - y) / reach;
      if (far > 1) continue;
      isHit = true;
      const low = (this.targetY[i] - y) / reach;
      this.startToMelt(i, (0.5 - low * 0.5) * MELT_TIME + far * 0.15);
    }
    return isHit;
  }

  override step(elapsedMs: number, pointer: Pointer | null): void {
    const seconds = Math.min(elapsedMs, MAX_FRAME_MS) / 1000;
    if (seconds <= 0) return;
    this.time += seconds;
    const steps = Math.ceil(seconds / 0.012);
    for (let step = 0; step < steps; step++) this.advance(seconds / steps, pointer);
    const far = this.spacing * 2.6;
    for (let i = 0; i < this.count; i++) {
      const off = Math.hypot(this.x[i] - this.targetX[i], this.y[i] - this.targetY[i]);
      this.stray[i] = Math.min(1, Math.max(0, off / far - 0.4));
    }
  }

  protected override advance(seconds: number, pointer: Pointer | null): void {
    for (let i = 0; i < this.count; i++) {
      if (this.is[i] === IS.waiting) this.wait(i, seconds);
      else if (this.is[i] === IS.home) this.boil(i, seconds, pointer);
      else if (this.is[i] === IS.melting) this.run(i, seconds);
      else this.lie(i, seconds);
      if (this.is[i] === IS.waiting) continue;
      this.x[i] += this.vx[i] * seconds;
      this.y[i] += this.vy[i] * seconds;
    }
  }

  private wait(i: number, seconds: number): void {
    this.timer[i] -= seconds;
    if (this.timer[i] <= 0) this.is[i] = IS.home;
  }

  private boil(i: number, seconds: number, pointer: Pointer | null): void {
    const { x, y, vx, vy, targetX, targetY, time, spacing, heat } = this;
    // Close neighbors move alike, so the surface heaves instead of trembling.
    const wave = targetX[i] * 0.045 + targetY[i] * 0.03;
    const heave = spacing * (0.32 + heat[i] * 0.9);
    const toX = targetX[i] + Math.sin(time * 2.3 + wave) * heave;
    const toY = targetY[i] + Math.cos(time * 1.9 + wave * 1.4) * heave;
    let ax = (toX - x[i]) * HOME.pull;
    let ay = (toY - y[i]) * HOME.pull;
    heat[i] = Math.max(0, heat[i] - seconds * 0.7);
    if (pointer) {
      const dx = x[i] - pointer.x;
      const dy = y[i] - pointer.y;
      const reach = Math.max(26, this.fontSize * FINGER.reach);
      const distance = Math.hypot(dx, dy) + 0.1;
      if (distance < reach) {
        const near = 1 - distance / reach;
        ax += (dx / distance) * near * FINGER.push * this.unit;
        ay += (dy / distance) * near * FINGER.push * this.unit;
        heat[i] += near * FINGER.heat * seconds;
        if (heat[i] > 1) return this.startToMelt(i, Math.random() * 0.25);
      }
    }
    const drag = Math.exp(-HOME.drag * seconds);
    vx[i] = (vx[i] + ax * seconds) * drag;
    vy[i] = (vy[i] + ay * seconds) * drag;
  }

  /** Runs down in streams: bits in the same column run at the same speed. */
  private run(i: number, seconds: number): void {
    this.timer[i] -= seconds;
    if (this.timer[i] > 0) {
      this.vx[i] *= 1 - Math.min(1, seconds * 6);
      this.vy[i] += (this.spacing * 3 - this.vy[i]) * Math.min(1, seconds * 4);
      return;
    }
    const column = Math.floor(this.targetX[i] / (this.spacing * 2.4));
    const luck = Math.abs(Math.sin(column * 12.9898) * 43758.5) % 1;
    const goal = this.fontSize * RUN_SPEED * (0.45 + 0.75 * luck);
    this.vy[i] += (goal - this.vy[i]) * Math.min(1, seconds * 2.6);
    this.vx[i] *= 1 - Math.min(1, seconds * 5);
    if (this.y[i] < this.bounds.height - 2) return;
    this.is[i] = IS.puddle;
    this.vy[i] = 0;
    this.vx[i] = (Math.random() - 0.5) * 2 * this.fontSize;
    const { shortest, longest } = PUDDLE_TIME;
    this.timer[i] = shortest + Math.random() * (longest - shortest);
  }

  private lie(i: number, seconds: number): void {
    this.timer[i] -= seconds;
    this.vx[i] *= 1 - Math.min(1, seconds * 3.5);
    if (this.timer[i] > 0) return;
    this.is[i] = IS.home;
    this.heat[i] = 0;
    this.vy[i] = -this.fontSize * (1.2 + this.speed[i]);
  }

  private startToMelt(i: number, delay: number): void {
    this.is[i] = IS.melting;
    this.timer[i] = Math.max(0, delay);
  }

  private get unit(): number {
    return Math.min(1.2, 0.3 + this.fontSize / 420);
  }

  /** Everything starts under the screen, and shoots up letter by letter. */
  private fill(): void {
    const { targetX, targetY, count } = this;
    const left = targetX.reduce((a, b) => Math.min(a, b), Infinity);
    const width = Math.max(1, targetX.reduce((a, b) => Math.max(a, b), 0) - left);
    this.time = 0;
    this.is.fill(IS.waiting);
    for (let i = 0; i < count; i++) {
      const across = (targetX[i] - left) / width;
      const place = this.isRightToLeft ? 1 - across : across;
      this.timer[i] = place * (FILL_TIME - 0.3) + Math.random() * 0.3;
      this.x[i] = targetX[i] + (Math.random() - 0.5) * this.fontSize * 0.12;
      this.y[i] = this.bounds.height + this.spacing * 2;
      this.vy[i] = -(this.bounds.height - targetY[i]) * 2.5;
    }
  }
}

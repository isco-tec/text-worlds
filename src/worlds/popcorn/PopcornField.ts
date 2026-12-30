import type { Area } from '../../glow/GlowField.js';
import type { Pointer, Targets } from '../../glow/ParticleField.js';
import { DustField } from '../shared/DustField.js';

/** What a piece is doing: waiting in the pan, in the air, or in the words. */
const enum Now {
  Kernel,
  Flying,
  Home,
}

const POPPING = { first: 0.9, lasts: 3 };
const GRAVITY = 1500;
const EXTRA_GRAVITY = 1200;
/** The opening of the pan is a flat ring: this high for its width. */
export const PAN_DEPTH = 0.2;
const FLIGHT = { least: 0.95, more: 0.65 };
/** Seconds between two lazy pieces that pop when all of the words are there. */
const IDLE_SECONDS = 0.55;
const MOST_EXTRA = 260;

export interface Extra {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  spin: number;
  seed: number;
  size: number;
}

/** Corn that pops in a pan below the words and flies up into them. */
export class PopcornField extends DustField {
  seed: Float32Array = new Float32Array();
  turn: Float32Array = new Float32Array();
  /** From 0, a hard kernel, to 1, all puffed up. */
  puff: Float32Array = new Float32Array();
  extras: readonly Extra[] = [];
  private now: Uint8Array = new Uint8Array();
  private popAt: Float32Array = new Float32Array();
  private flight: Float32Array = new Float32Array();
  private left: Float32Array = new Float32Array();
  private spin: Float32Array = new Float32Array();
  private hop: Float32Array = new Float32Array();
  /** How far below the middle of the pan's opening a kernel lies. */
  private floor: Float32Array = new Float32Array();
  private idle = 0;
  private area: Area = { left: 0, top: 0, ...this.bounds };
  private time = 0;

  setArea(area: Area): void {
    this.area = area;
  }

  get pan(): { x: number; y: number; wide: number } {
    const { left, width } = this.area;
    const { height } = this.bounds;
    const wide = Math.min(width * 0.3, height * 0.27, 290);
    return { x: left + width / 2, y: height - wide * 0.66, wide };
  }

  isHome(i: number): boolean {
    return this.now[i] === Now.Home;
  }

  /** How far a piece is from the pan, from 0 to 1. It seems smaller while it is down there. */
  rise(y: number): number {
    const { pan } = this;
    return Math.min(1, Math.max(0, (pan.y - y) / (pan.wide * 0.9)));
  }

  isKernel(i: number): boolean {
    return this.now[i] === Now.Kernel;
  }

  override setTargets(targets: Targets): void {
    const isNew = this.count === 0;
    super.setTargets(targets);
    const { count, pan } = this;
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.turn = Float32Array.from({ length: count }, () => Math.random() * 6.28);
    this.spin = Float32Array.from({ length: count }, () => (Math.random() - 0.5) * 14);
    this.puff = new Float32Array(count);
    this.hop = new Float32Array(count);
    this.floor = new Float32Array(count);
    this.now = new Uint8Array(count);
    this.flight = new Float32Array(count);
    this.left = new Float32Array(count);
    const lasts = isNew ? POPPING.lasts : 0.9;
    // A few at first, then all at once, and a few late ones.
    this.popAt = Float32Array.from({ length: count }, () => {
      const chance = (Math.random() + Math.random() + Math.random()) / 3;
      return this.time + (isNew ? POPPING.first : 0) + chance * lasts;
    });
    for (let i = 0; i < count; i++) {
      const turn = Math.random() * Math.PI * 2;
      const out = Math.sqrt(Math.random()) * 0.88;
      this.x[i] = pan.x + Math.cos(turn) * out * pan.wide;
      this.floor[i] = Math.sin(turn) * out * pan.wide * PAN_DEPTH + pan.wide * 0.05;
      this.y[i] = pan.y + this.floor[i];
    }
    if (isNew) this.extras = [];
  }

  /** The pan goes wild: a jet of corn shoots out of it, to the place that was touched. */
  explode(x: number, y: number, unit: number): void {
    const { pan } = this;
    const more = Array.from({ length: 70 }, (): Extra => {
      const [turn, out] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * 190 * unit];
      const from = pan.x + (Math.random() - 0.5) * pan.wide * 1.3;
      const seconds = 0.45 + Math.random() * 0.5;
      const [toX, toY] = [x + Math.cos(turn) * out, y + Math.sin(turn) * out];
      return this.thrown(from, pan.y, toX, Math.min(toY, pan.y - 40), seconds);
    });
    this.extras = [...more, ...this.extras].slice(0, MOST_EXTRA);
    const reach = 240 * unit;
    for (let i = 0; i < this.count; i++) {
      const far = Math.hypot(this.x[i] - x, this.y[i] - y);
      if (this.now[i] !== Now.Home || far > reach) continue;
      const push = 1 - far / reach;
      this.toss(i, ((this.x[i] - x) / (far + 1)) * push * 900, -300 - 700 * push);
    }
  }

  /** Throws a piece up, and works out nothing: it looks for its place again on its way down. */
  private toss(i: number, vx: number, vy: number): void {
    this.now[i] = Now.Flying;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.flight[i] = 0.7 + this.seed[i] * 0.5;
    this.left[i] = -1;
  }

  tick(seconds: number, pointer: Pointer | null): void {
    this.time += seconds;
    for (let i = 0; i < this.count; i++) {
      if (this.now[i] === Now.Kernel) this.jump(i, seconds);
      else {
        this.puff[i] = Math.min(1, this.puff[i] + seconds * 11);
        if (this.now[i] === Now.Flying) this.fly(i, seconds);
        else this.rest(i, seconds, pointer);
      }
    }
    this.popLazily(seconds);
    this.extras = this.extras
      .map((one) => ({
        ...one,
        x: one.x + one.vx * seconds,
        y: one.y + one.vy * seconds,
        vy: one.vy + EXTRA_GRAVITY * seconds,
        turn: one.turn + one.spin * seconds,
      }))
      .filter(({ y }) => y < this.bounds.height + 60);
  }

  /** The pan never goes quiet: now and then a piece hops, and falls back into it. */
  private popLazily(seconds: number): void {
    this.idle -= seconds;
    if (this.idle > 0) return;
    this.idle = IDLE_SECONDS * (0.4 + Math.random() * 1.2);
    const { pan } = this;
    const x = pan.x + (Math.random() - 0.5) * pan.wide;
    const seconds1 = 0.7 + Math.random() * 0.45;
    const lands = pan.x + (Math.random() - 0.5) * pan.wide * 1.2;
    this.extras = [this.thrown(x, pan.y, lands, pan.y, seconds1), ...this.extras];
  }

  /** A piece that leaves the pan and is at a place after so many seconds. */
  private thrown(x: number, y: number, toX: number, toY: number, seconds: number): Extra {
    return {
      x,
      y,
      vx: (toX - x) / seconds,
      vy: (toY - y) / seconds - (EXTRA_GRAVITY * seconds) / 2,
      turn: Math.random() * 6.28,
      spin: (Math.random() - 0.5) * 16,
      seed: Math.random(),
      size: 0.8 + Math.random() * 0.5,
    };
  }

  /** Kernels rattle in the pan, more and more, until they pop. */
  private jump(i: number, seconds: number): void {
    const heat = Math.min(1, Math.max(0, 1 - (this.popAt[i] - this.time) / 1.4));
    if (this.hop[i] >= 0 && Math.random() < seconds * (3 + 22 * heat))
      this.hop[i] = -40 - 130 * heat;
    this.hop[i] += 900 * seconds;
    const floor = this.pan.y + this.floor[i];
    this.y[i] = Math.min(floor, this.y[i] + this.hop[i] * seconds);
    if (this.y[i] >= floor - 0.5) this.hop[i] = 0;
    if (this.time < this.popAt[i]) return;
    // A throw that lands exactly on its place in the words.
    const t = FLIGHT.least + this.seed[i] * FLIGHT.more;
    this.now[i] = Now.Flying;
    this.flight[i] = t;
    this.left[i] = t;
    this.vx[i] = (this.targetX[i] - this.x[i]) / t;
    this.vy[i] = (this.targetY[i] - this.y[i]) / t - (GRAVITY * t) / 2;
  }

  private fly(i: number, seconds: number): void {
    this.x[i] += this.vx[i] * seconds;
    this.y[i] += this.vy[i] * seconds + (GRAVITY * seconds * seconds) / 2;
    this.vy[i] += GRAVITY * seconds;
    this.turn[i] += this.spin[i] * seconds;
    this.flight[i] -= seconds;
    if (this.flight[i] <= 0) this.now[i] = Now.Home;
  }

  private rest(i: number, seconds: number, pointer: Pointer | null): void {
    const drag = Math.exp(-7 * seconds);
    this.vx[i] = (this.vx[i] + (this.targetX[i] - this.x[i]) * 95 * seconds) * drag;
    this.vy[i] = (this.vy[i] + (this.targetY[i] - this.y[i]) * 95 * seconds) * drag;
    if (pointer) {
      const dx = this.x[i] - pointer.x;
      const dy = this.y[i] - pointer.y;
      const far = Math.hypot(dx, dy) + 1;
      const push = Math.max(0, 1 - far / (pointer.radius * 0.7)) * 7000 * seconds;
      this.vx[i] += (dx / far) * push;
      this.vy[i] += (dy / far) * push;
      this.turn[i] += (push * 0.004 * (this.seed[i] - 0.5)) / 1;
    }
    this.x[i] += this.vx[i] * seconds;
    this.y[i] += this.vy[i] * seconds;
  }
}

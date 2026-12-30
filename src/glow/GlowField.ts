import {
  MAX_FRAME_MS,
  MAX_STEP_MS,
  ParticleField,
  type Bounds,
  type Pointer,
  type Targets,
} from './ParticleField.js';
import { randomDirection } from './Fireworks.js';
import { FIREWORK_COLOURS } from './glowColours.js';
import { findNearest } from './nearest.js';

export interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The opening fireworks: where in the free area, how big, and when in seconds. */
const OPENING = [
  { x: 0.5, y: 0.35, power: 1, at: 0 },
  { x: 0.23, y: 0.25, power: 0.75, at: 0.12 },
  { x: 0.79, y: 0.3, power: 0.75, at: 0.22 },
  { x: 0.3, y: 0.59, power: 0.7, at: 0.36 },
  { x: 0.73, y: 0.61, power: 0.8, at: 0.46 },
] as const;
/** When a spark turns for its place in the words, and how long it takes to be pulled in fully. */
const HOMING = { from: 0.95, spread: 0.5, ramp: 0.75, swirl: 1.1 };
/** By now every spark is in the words. Seconds after the launch. */
export const FORMED_AFTER = 2.9;

/** The motion was designed on a screen of this many pixels. Speeds are adjusted from there. */
const DESIGN_SIZE = Math.sqrt(1080 * 1350);
const LAUNCH_SPEED = 1750;
const LAUNCH_DRAG = 2.6;
const LAUNCH_GRAVITY = 420;
/** Pull towards the words, as a frequency per second, and how much of it a hot spark feels. */
const PULL = 15;
const DAMPING = 0.82;
const HOT_PULL = 0.3;
const SWIRL = 27;
const PUSH = 42_000;
const SPIN = 15_000;
/** How much of the finger's own speed the sparks take on, per second. */
const CARRY = 34;
/** Speed at which a spark is fully hot. */
const HOT_SPEED = 900;
/** A resting pointer lets most of the words come back. */
const RESTING_PUSH = 0.25;
const STIRRING_SPEED = 500;
/** How quickly the push of a pointer grows and fades, per second. */
const STIR = { up: 55, down: 3 };
const TAP = { speed: 1500, reach: 330 };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const smooth = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

/** Particles that start as fireworks, swirl into the words and stream away from a finger. */
export class GlowField extends ParticleField {
  /** 0 when slow, 1 when fast. It cools down slowly, so a stirred spark leaves a warm trace. */
  heat: Float32Array = new Float32Array();
  /** 0 to 1, different for each particle and fixed. */
  seed: Float32Array = new Float32Array();
  /** Which opening firework each particle belongs to. */
  burstIndex: Uint8Array = new Uint8Array();
  /** Below 0 before its firework goes off, 0 as a firework, 1 as part of the words. */
  blend: Float32Array = new Float32Array();
  private homeAt: Float32Array = new Float32Array();
  /** Seconds since the launch. */
  private time = 0;
  private area: Area;
  private lastPoint: { x: number; y: number } | null = null;
  private stir = 0;

  constructor(bounds: Bounds) {
    super(bounds);
    this.area = { left: 0, top: 0, ...bounds };
  }

  get isFormed(): boolean {
    return this.time > FORMED_AFTER;
  }

  /** The part of the element that is left for the words, inside its padding. */
  setArea(area: Area): void {
    this.area = area;
  }

  /** Scales distances and speeds from the design to this screen. */
  get unit(): number {
    return Math.sqrt(this.bounds.width * this.bounds.height) / DESIGN_SIZE;
  }

  /** `isSameText` is for the same words made of another number of sparks: nothing seems to move. */
  override setTargets(targets: Targets, isSameText = false): void {
    const { count: countBefore, x, y, vx, vy, targetX, targetY } = this;
    const { heat, blend, homeAt, burstIndex } = this;
    const count = targets.xs.length;
    this.heat = new Float32Array(count);
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.blend = new Float32Array(count).fill(-1);
    this.homeAt = new Float32Array(count);
    this.burstIndex = new Uint8Array(count);
    if (countBefore === 0) this.time = 0;

    super.setTargets(targets);
    if (countBefore === 0) return;

    const nearest = isSameText ? findNearest({ xs: targetX, ys: targetY }, targets) : null;
    for (let i = 0; i < count; i++) {
      const from = nearest?.[i] ?? Math.floor((i * countBefore) / count);
      this.heat[i] = heat[from];
      this.blend[i] = blend[from];
      this.homeAt[i] = homeAt[from];
      this.burstIndex[i] = burstIndex[from];
      if (!nearest) continue;
      // As far from its place as its neighbour was, and moving the same way.
      this.x[i] = targets.xs[i] + x[from] - targetX[from];
      this.y[i] = targets.ys[i] + y[from] - targetY[from];
      this.vx[i] = vx[from];
      this.vy[i] = vy[from];
    }
  }

  /** Throws the particles around a point outwards, as when a firework goes off there. */
  burst(x: number, y: number): void {
    const reach = TAP.reach * this.unit;
    for (let i = 0; i < this.count; i++) {
      const dx = this.x[i] - x;
      const dy = this.y[i] - y;
      const distance = Math.hypot(dx, dy) + 1;
      if (distance > reach) continue;
      const speed = TAP.speed * this.unit * (1 - distance / reach) * (0.6 + this.seed[i] * 0.8);
      this.vx[i] += (dx / distance) * speed;
      this.vy[i] += (dy / distance) * speed;
    }
  }

  /** Puts the words together at once, without the opening fireworks. */
  override settle(): void {
    super.settle();
    this.blend.fill(1);
    this.homeAt.fill(0);
    this.time = Math.max(this.time, FORMED_AFTER);
  }

  /** The glow never rests: it twinkles. */
  override isStill(): boolean {
    return false;
  }

  override step(elapsedMs: number, pointer: Pointer | null): void {
    const frameMs = Math.min(elapsedMs, MAX_FRAME_MS);
    if (frameMs <= 0) return;

    const from = this.lastPoint ?? pointer;
    const steps = Math.ceil(frameMs / MAX_STEP_MS);
    const seconds = frameMs / steps / 1000;
    const move = { x: 0, y: 0 };
    if (pointer && from) {
      move.x = ((pointer.x - from.x) * 1000) / frameMs;
      move.y = ((pointer.y - from.y) * 1000) / frameMs;
    }
    const isMoving = Math.hypot(move.x, move.y) / (STIRRING_SPEED * this.unit);
    const stirWanted = pointer ? RESTING_PUSH + (1 - RESTING_PUSH) * clamp01(isMoving) : 0;

    for (let i = 1; i <= steps; i++) {
      this.time += seconds;
      const stirRate = stirWanted > this.stir ? STIR.up : STIR.down;
      this.stir += (stirWanted - this.stir) * (1 - Math.exp(-stirRate * seconds));
      // A fast finger covers a lot in one frame, so it is moved along with the particles.
      const at = pointer &&
        from && {
          x: from.x + ((pointer.x - from.x) * i) / steps,
          y: from.y + ((pointer.y - from.y) * i) / steps,
          radius: pointer.radius,
        };
      this.advanceGlow(seconds, at, move);
    }
    this.lastPoint = pointer && { x: pointer.x, y: pointer.y };
  }

  private advanceGlow(
    seconds: number,
    pointer: Pointer | null,
    move: { x: number; y: number }
  ): void {
    const { x, y, vx, vy, targetX, targetY, heat, seed, blend, homeAt, time, unit, stir } = this;
    const radius = pointer?.radius ?? 0;

    for (let i = 0; i < this.count; i++) {
      if (blend[i] < 1 && time < OPENING[this.burstIndex[i]].at) continue;
      const home = blend[i] < 1 ? smooth((time - homeAt[i]) / HOMING.ramp) : 1;
      blend[i] = home;

      if (home < 1) {
        const drag = 1 - LAUNCH_DRAG * (1 - home) * seconds;
        vx[i] *= drag;
        vy[i] = vy[i] * drag + LAUNCH_GRAVITY * unit * (1 - home) * seconds;
      }
      if (home > 0) {
        const dx = targetX[i] - x[i];
        const dy = targetY[i] - y[i];
        const loose = home < 1 ? 1 : 1 - (1 - HOT_PULL) * Math.min(1, heat[i] * 1.5);
        const pull = (3 + (PULL - 3) * home) * (0.8 + seed[i] * 0.4) * loose;
        const swirling = time - homeAt[i];
        const swirl = swirling < HOMING.swirl ? SWIRL * (1 - smooth(swirling / HOMING.swirl)) : 0;
        const drag = pull * 2 * DAMPING;
        vx[i] += (dx * pull * pull - vx[i] * drag - dy * swirl) * seconds * home;
        vy[i] += (dy * pull * pull - vy[i] * drag + dx * swirl) * seconds * home;
      }
      if (pointer) {
        const dx = x[i] - pointer.x;
        const dy = y[i] - pointer.y;
        if (Math.abs(dx) < radius && Math.abs(dy) < radius) {
          const distance = Math.sqrt(dx * dx + dy * dy) + 1;
          const closeness = Math.max(0, 1 - distance / radius);
          const force = closeness * closeness * stir * seconds;
          const push = (PUSH * unit * force) / distance;
          const spin = (SPIN * unit * force * (seed[i] - 0.3)) / distance;
          vx[i] += dx * push - dy * spin + move.x * CARRY * force;
          vy[i] += dy * push + dx * spin + move.y * CARRY * force;
        }
      }

      x[i] += vx[i] * seconds;
      y[i] += vy[i] * seconds;
      const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) / (HOT_SPEED * unit);
      const warmth = Math.min(1, speed) - heat[i];
      heat[i] += warmth * Math.min(1, seconds * (warmth > 0 ? 9 : 2.6));
    }
  }

  /** Gives a particle its place in one of the opening fireworks. */
  protected override placeAround(i: number): void {
    const index = Math.floor(Math.random() * OPENING.length);
    const { x, y, power } = OPENING[index];
    const direction = randomDirection();
    const speed = LAUNCH_SPEED * this.unit * power * (0.82 + Math.random() * 0.3);
    this.burstIndex[i] = index;
    this.homeAt[i] = HOMING.from + Math.random() * HOMING.spread;
    this.x[i] = this.area.left + x * this.area.width;
    this.y[i] = this.area.top + y * this.area.height;
    this.vx[i] = direction.x * speed;
    this.vy[i] = direction.y * speed;
  }

  /** The opening fireworks that went off since `before`, for their flashes. */
  openingsSince(before: number): Array<{ x: number; y: number; power: number; index: number }> {
    return OPENING.flatMap(({ x, y, power, at }, index) =>
      at >= before && at < this.time
        ? [
            {
              x: this.area.left + x * this.area.width,
              y: this.area.top + y * this.area.height,
              power,
              index: index % FIREWORK_COLOURS.length,
            },
          ]
        : []
    );
  }

  get seconds(): number {
    return this.time;
  }
}

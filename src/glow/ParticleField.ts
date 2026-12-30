export interface Targets {
  xs: Float32Array;
  ys: Float32Array;
}

export interface Pointer {
  x: number;
  y: number;
  /** How far from the pointer particles are pushed, in screen pixels. */
  radius: number;
}

export interface Bounds {
  width: number;
  height: number;
}

/** Each frame is divided evenly into steps no longer than this, so every screen shows one speed. */
export const MAX_STEP_MS = 1000 / 120;
/** After a pause, such as a hidden tab, the motion carries on instead of catching up. */
export const MAX_FRAME_MS = 50;
/** Pull towards the target and drag, per second. Slightly under-damped, for a soft landing. */
const STIFFNESS = 90;
const DAMPING = 15;
/** Push at the pointer itself, in pixels per second squared for each pixel of its radius. */
const PUSH = 420;
/** Slower or closer than this can't be seen. Pixels per second, and pixels. */
const STILL_SPEED = 0.5;
const STILL_DISTANCE = 0.1;
/** Spreads neighbours in different directions. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * Where every particle is and where it is going. Kept in flat arrays, because twenty thousand
 * objects cost far more to move and to clean up than six arrays that are reused.
 */
export class ParticleField {
  count = 0;
  x: Float32Array = new Float32Array();
  y: Float32Array = new Float32Array();
  vx: Float32Array = new Float32Array();
  vy: Float32Array = new Float32Array();
  targetX: Float32Array = new Float32Array();
  targetY: Float32Array = new Float32Array();

  private lastPointer: Pointer | null = null;

  constructor(protected bounds: Bounds) {}

  get size(): Bounds {
    return this.bounds;
  }

  setBounds(bounds: Bounds): void {
    this.bounds = bounds;
  }

  /** Starts from where another field's particles are. */
  adopt({ count, x, y, vx, vy }: ParticleField): void {
    Object.assign(this, { count, x, y, vx, vy });
  }

  /** Sends the particles to new places, starting from wherever they are now. */
  setTargets({ xs, ys }: Targets): void {
    const before = { count: this.count, x: this.x, y: this.y, vx: this.vx, vy: this.vy };
    const count = xs.length;
    this.x = new Float32Array(count);
    this.y = new Float32Array(count);
    this.vx = new Float32Array(count);
    this.vy = new Float32Array(count);
    this.targetX = xs;
    this.targetY = ys;
    this.count = count;

    for (let i = 0; i < count; i++) {
      if (before.count === 0) {
        this.placeAround(i);
        continue;
      }
      // Both lists run left to right, so this pairs places that are close to each other.
      const from = Math.floor((i * before.count) / count);
      this.x[i] = before.x[from];
      this.y[i] = before.y[from];
      this.vx[i] = before.vx[from];
      this.vy[i] = before.vy[from];
    }
  }

  /** Puts every particle straight in its place, for visitors who asked for less motion. */
  settle(): void {
    this.x.set(this.targetX);
    this.y.set(this.targetY);
    this.vx.fill(0);
    this.vy.fill(0);
  }

  /** True once nothing moves enough to see. */
  isStill(): boolean {
    const { x, y, vx, vy, targetX, targetY, count, lastPointer } = this;
    const lastRadiusSq = lastPointer ? lastPointer.radius ** 2 : 0;
    for (let i = 0; i < count; i++) {
      if (Math.abs(vx[i]) > STILL_SPEED || Math.abs(vy[i]) > STILL_SPEED) return false;
      const isHeld =
        lastPointer !== null &&
        (x[i] - lastPointer.x) ** 2 + (y[i] - lastPointer.y) ** 2 < lastRadiusSq;
      const isAway =
        Math.abs(targetX[i] - x[i]) > STILL_DISTANCE ||
        Math.abs(targetY[i] - y[i]) > STILL_DISTANCE;
      // A particle held off by the pointer is still, though it isn't in its place.
      if (isAway && !isHeld) return false;
    }
    return true;
  }

  step(elapsedMs: number, pointer: Pointer | null): void {
    this.lastPointer = pointer;
    const frameMs = Math.min(elapsedMs, MAX_FRAME_MS);
    const steps = Math.ceil(frameMs / MAX_STEP_MS);
    for (let i = 0; i < steps; i++) this.advance(frameMs / steps / 1000, pointer);
  }

  protected advance(seconds: number, pointer: Pointer | null): void {
    const { x, y, vx, vy, targetX, targetY, count } = this;
    const drag = Math.exp(-DAMPING * seconds);
    const radius = pointer?.radius ?? 0;

    for (let i = 0; i < count; i++) {
      let ax = (targetX[i] - x[i]) * STIFFNESS;
      let ay = (targetY[i] - y[i]) * STIFFNESS;

      if (pointer) {
        const dx = x[i] - pointer.x;
        const dy = y[i] - pointer.y;
        const distanceSq = dx * dx + dy * dy;
        if (distanceSq < radius * radius) {
          const distance = Math.sqrt(distanceSq);
          const closeness = 1 - distance / radius;
          const push = PUSH * radius * closeness * closeness;
          // Right under the pointer there is no direction to flee in, so each particle gets one.
          const angle = i * GOLDEN_ANGLE;
          ax += push * (distance > 0.01 ? dx / distance : Math.cos(angle));
          ay += push * (distance > 0.01 ? dy / distance : Math.sin(angle));
        }
      }

      vx[i] = (vx[i] + ax * seconds) * drag;
      vy[i] = (vy[i] + ay * seconds) * drag;
      x[i] += vx[i] * seconds;
      y[i] += vy[i] * seconds;
    }
  }

  /** A starting place for the first text: spread over the whole screen. */
  protected placeAround(i: number): void {
    this.x[i] = Math.random() * this.bounds.width;
    this.y[i] = Math.random() * this.bounds.height;
  }
}

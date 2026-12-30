import { findNearest } from '../../glow/nearest.js';
import {
  MAX_FRAME_MS,
  ParticleField,
  type Pointer,
  type Targets,
} from '../../glow/ParticleField.js';

/** Seconds a jump takes, and the part of it in which the old words fly by. */
const JUMP = { seconds: 2.5, leaves: 0.4 };
/** Where in a jump the first words and new ones come in. */
const ARRIVES_FROM = 0.4;
/** The nearest and the farthest star. The words are at 1. */
const DEPTH = { near: 0.52, far: 3.4 };
const CAMERA = { pull: 7.5, drag: 2.9, swing: 0.42, furthest: 320 };
const DRIFT = 9;
const smooth = (part: number): number => part * part * (3 - 2 * part);

/**
 * Stars at real depths, placed so that they only line up into words from one spot. Moving the
 * camera away from it takes the words apart, and it always comes back.
 */
export class FlightField extends ParticleField {
  /** Where each star was a moment ago, for its streak. */
  tailX: Float32Array = new Float32Array();
  tailY: Float32Array = new Float32Array();
  depth: Float32Array = new Float32Array();
  camera = { x: 0, y: 0 };
  /** Where a jump heads to. */
  ahead = { x: 0, y: 0 };
  /** Goes up by one with every jump. */
  place = 1;
  private cameraSpeed = { x: 0, y: 0 };
  /** Where in a jump we are, from 0 to 1. */
  private jump = 1;
  private hasArrived = true;
  private time = 0;
  private finger: { x: number; y: number } | null = null;

  get isFormed(): boolean {
    return this.jump >= 1;
  }

  /** How fast we fly, from 0 to 1. */
  get warp(): number {
    if (this.jump >= 1) return 0;
    const peak = JUMP.leaves + 0.08;
    const part = this.jump < peak ? this.jump / peak : 1 - (this.jump - peak) / (1 - peak);
    return smooth(Math.min(1, Math.max(0, part * 1.25)));
  }

  /** How much of the words can be seen. They are gone in the middle of a jump. */
  get brightness(): number {
    if (this.jump >= 1) return 1;
    if (this.jump < JUMP.leaves) return 1 - (this.jump / JUMP.leaves) ** 6;
    return Math.min(1, (this.jump - JUMP.leaves) * 7);
  }

  override setTargets(targets: Targets, isSameText = false): void {
    const had = this.count;
    const depths = this.depth;
    const nearest =
      isSameText && had ? findNearest({ xs: this.targetX, ys: this.targetY }, targets) : null;
    super.setTargets(targets);
    const { count } = this;
    this.tailX = new Float32Array(count);
    this.tailY = new Float32Array(count);
    // Evenly spread as they are seen, not as they are placed, or most would be far away.
    this.depth = Float32Array.from({ length: count }, (_, i) =>
      nearest
        ? depths[nearest[i]]
        : 1 / (1 / DEPTH.far + Math.random() * (1 / DEPTH.near - 1 / DEPTH.far))
    );
    if (isSameText) return;
    this.ahead = { x: this.bounds.width / 2, y: this.bounds.height / 2 };
    if (had > 0) this.place += 1;
    this.hasArrived = true;
    this.jump = ARRIVES_FROM;
  }

  override settle(): void {
    super.settle();
    this.jump = 1;
  }

  override isStill(): boolean {
    return false;
  }

  /** Light speed, towards this spot. */
  leap(x: number, y: number): void {
    if (this.jump < JUMP.leaves) return;
    this.ahead = { x, y };
    this.jump = 0;
    this.hasArrived = false;
  }

  override step(elapsedMs: number, pointer: Pointer | null): void {
    const seconds = Math.min(elapsedMs, MAX_FRAME_MS) / 1000;
    if (seconds <= 0) return;
    this.time += seconds;
    this.jump = Math.min(1, this.jump + seconds / JUMP.seconds);
    if (!this.hasArrived && this.jump >= JUMP.leaves) {
      this.hasArrived = true;
      this.place += 1;
    }
    this.steer(seconds, pointer);
    this.look();
  }

  /** A finger that moves swings the camera. Left alone, it finds its way back. */
  private steer(seconds: number, pointer: Pointer | null): void {
    const { camera, cameraSpeed: speed } = this;
    const last = this.finger ?? pointer;
    this.finger = pointer && { x: pointer.x, y: pointer.y };
    if (pointer && last) {
      speed.x += (pointer.x - last.x) * CAMERA.swing * 9;
      speed.y += (pointer.y - last.y) * CAMERA.swing * 9;
    }
    const drag = Math.exp(-CAMERA.drag * seconds);
    const goalX = Math.sin(this.time * 0.5) * DRIFT;
    const goalY = Math.cos(this.time * 0.37) * DRIFT;
    speed.x = (speed.x + (goalX - camera.x) * CAMERA.pull * seconds) * drag;
    speed.y = (speed.y + (goalY - camera.y) * CAMERA.pull * seconds) * drag;
    const { furthest } = CAMERA;
    camera.x = Math.max(-furthest, Math.min(furthest, camera.x + speed.x * seconds));
    camera.y = Math.max(-furthest, Math.min(furthest, camera.y + speed.y * seconds));
  }

  /** Works out where every star is seen from the camera. */
  private look(): void {
    const { x, y, tailX, tailY, targetX, targetY, depth, camera, ahead, jump, count } = this;
    for (let i = 0; i < count; i++) {
      const aside = 1 - 1 / depth[i];
      const seenX = targetX[i] + camera.x * aside;
      const seenY = targetY[i] + camera.y * aside;
      const grown = this.spread(jump, i);
      const before = jump >= 1 ? grown : this.spread(jump - 0.022, i);
      x[i] = ahead.x + (seenX - ahead.x) * grown;
      y[i] = ahead.y + (seenY - ahead.y) * grown;
      tailX[i] = ahead.x + (seenX - ahead.x) * before;
      tailY[i] = ahead.y + (seenY - ahead.y) * before;
    }
  }

  /** How far a star is from where we head, for its place in the words. 1 is in its place. */
  private spread(jump: number, i: number): number {
    if (jump >= 1) return 1;
    const luck = (i * 0.618034) % 1;
    if (jump < JUMP.leaves) {
      const part = Math.max(0, jump / JUMP.leaves);
      return 1 + (Math.exp(part * 5) - 1) * (0.03 + 0.09 * luck) * (1 / this.depth[i] + 0.3);
    }
    const part = (jump - JUMP.leaves) / (1 - JUMP.leaves);
    const own = Math.min(1, Math.max(0, (part - luck * 0.42) / 0.58));
    return 1 - (1 - own) ** 4;
  }
}

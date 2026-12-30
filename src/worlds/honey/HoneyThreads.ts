import type { Pointer } from '../../glow/ParticleField.js';
import { IN_A_ROW, type AddBlob } from '../shared/Drips.js';

/** The part of a field that threads need to know. */
interface Honey {
  count: number;
  targetX: Float32Array;
  targetY: Float32Array;
  isFormed: boolean;
}

interface Point {
  x: number;
  y: number;
}

/** `x` and `y` are where on the letter it is stuck. */
interface Thread extends Point {
  /** The bits of honey in it. */
  members: number[];
}

/** A broken thread on its way back into the letter. */
interface Recoil extends Point {
  toX: number;
  toY: number;
  grip: number;
  age: number;
}

export interface Snap {
  x: number;
  y: number;
  /** Which way it was pulled, as a direction of length 1. */
  toX: number;
  toY: number;
}

const MOST_THREADS = 4;
/** How much of a letter a finger takes hold of, for each pixel of the letters' size. */
const GRIP = { reach: 0.1, smallest: 13, fewest: 4 };
/** A thread breaks at this length, for each pixel of the letters' size. */
const BREAKS_AT = { perSize: 0.95, shortest: 130, longest: 330 };
/** The rest of the honey stays, or a pull would leave a hole. */
const SHARE_TAKEN = 0.28;
const SAG = 0.16;
/** How quickly the end of a thread catches up with the finger, per second. */
const FOLLOW = 26;
const RECOIL_TIME = 0.22;
const MOST_BLOBS_IN_THREAD = 130;

/** Draws the first `part` of a thread, thick at both ends and thin in between. */
function drawThread(from: Point, to: Point, grip: number, part: number, add: AddBlob): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < grip * 0.5) return;
  const thin = Math.max(1.6, (grip * 0.42) / (1 + (length / grip) * 0.22));
  const steps = Math.min(MOST_BLOBS_IN_THREAD, Math.ceil((length * part) / (thin * 0.6)));
  for (let i = 0; i <= steps; i++) {
    const along = (i / Math.max(1, steps)) * part;
    const middle = 4 * along * (1 - along);
    const flare = (1 - middle) ** 4 * grip * (along > 0.5 ? 0.24 : 0.5);
    add(from.x + dx * along, from.y + dy * along + middle * length * SAG, thin + flare, IN_A_ROW);
  }
}

/**
 * Honey that sticks to a finger. Every bit of a thread gets its own place between the letter and
 * the finger, so together they draw one line that gets thinner as it is pulled.
 */
export class HoneyThreads {
  goalX: Float32Array = new Float32Array();
  goalY: Float32Array = new Float32Array();
  size: Float32Array = new Float32Array();
  isHeld: Uint8Array = new Uint8Array();
  private along: Float32Array = new Float32Array();
  private threads: Thread[] = [];
  private tip: Point | null = null;
  private snaps: Snap[] = [];
  private recoils: Recoil[] = [];
  private grip = 1;

  resize(count: number): void {
    this.goalX = new Float32Array(count);
    this.goalY = new Float32Array(count);
    this.size = new Float32Array(count).fill(1);
    this.along = new Float32Array(count);
    this.isHeld = new Uint8Array(count);
    this.threads = [];
  }

  letGo(): void {
    this.threads.forEach((thread) => {
      this.release(thread);
      if (this.tip) this.recoil(thread, this.tip);
    });
    this.threads = [];
  }

  draw(add: AddBlob): void {
    const { tip, grip } = this;
    if (tip) for (const thread of this.threads) drawThread(thread, tip, grip, 1, add);
    for (const { x, y, toX, toY, grip: width, age } of this.recoils)
      drawThread({ x, y }, { x: toX, y: toY }, width, (1 - age / RECOIL_TIME) ** 2, add);
  }

  /** The threads that broke since the last time this was asked. */
  takeSnaps(): Snap[] {
    const { snaps } = this;
    this.snaps = [];
    return snaps;
  }

  follow(honey: Honey, pointer: Pointer | null, fontSize: number, seconds: number): void {
    this.recoils = this.recoils
      .map((recoil) => ({ ...recoil, age: recoil.age + seconds }))
      .filter(({ age }) => age < RECOIL_TIME);
    if (!pointer || !honey.isFormed) {
      this.letGo();
      this.tip = null;
      return;
    }
    const last = this.tip ?? pointer;
    const share = 1 - Math.exp(-FOLLOW * seconds);
    const tip = {
      x: last.x + (pointer.x - last.x) * share,
      y: last.y + (pointer.y - last.y) * share,
    };
    this.tip = tip;
    const longest = Math.min(
      BREAKS_AT.longest,
      Math.max(BREAKS_AT.shortest, fontSize * BREAKS_AT.perSize)
    );
    this.threads = this.threads.filter((thread) => {
      const length = Math.hypot(tip.x - thread.x, tip.y - thread.y);
      if (length <= longest) return true;
      this.snap(thread, tip, length);
      return false;
    });
    const grip = Math.max(GRIP.smallest, fontSize * GRIP.reach);
    this.grip = grip;
    this.grab(honey, tip, grip);
    for (const thread of this.threads) this.stretch(honey, thread, tip, grip);
  }

  private recoil({ x, y }: Point, tip: Point): void {
    this.recoils = [...this.recoils, { x, y, toX: tip.x, toY: tip.y, grip: this.grip, age: 0 }];
  }

  private snap(thread: Thread, tip: Point, length: number): void {
    this.release(thread);
    this.recoil(thread, tip);
    this.snaps.push({
      x: (thread.x + tip.x) / 2,
      y: (thread.y + tip.y) / 2,
      toX: (tip.x - thread.x) / length,
      toY: (tip.y - thread.y) / length,
    });
  }

  private release({ members }: Thread): void {
    for (const i of members) this.isHeld[i] = 0;
  }

  /** Takes hold of the letter under the finger, unless it already holds on close by. */
  private grab(honey: Honey, { x, y }: Point, grip: number): void {
    if (this.threads.some((thread) => Math.hypot(thread.x - x, thread.y - y) < grip * 1.5)) return;
    const { targetX, targetY, count } = honey;
    const found: Array<{ i: number; distance: number }> = [];
    for (let i = 0; i < count; i++) {
      const dx = targetX[i] - x;
      const dy = targetY[i] - y;
      if (this.isHeld[i] || Math.abs(dx) > grip || Math.abs(dy) > grip) continue;
      const distance = Math.hypot(dx, dy);
      if (distance < grip && Math.random() < SHARE_TAKEN) found.push({ i, distance });
    }
    if (found.length < GRIP.fewest) return;
    if (this.threads.length >= MOST_THREADS) {
      this.release(this.threads[0]);
      this.threads = this.threads.slice(1);
    }
    const farthestFirst = found.toSorted((a, b) => b.distance - a.distance);
    farthestFirst.forEach(({ i }, rank) => {
      const u = (rank + 0.5) / farthestFirst.length;
      // More of it near both ends, where a thread is thick.
      this.along[i] = u + (u * u * (3 - 2 * u) - u) * 0.75;
      this.isHeld[i] = 1;
    });
    this.threads = [...this.threads, { x, y, members: farthestFirst.map(({ i }) => i) }];
  }

  private stretch(
    { targetX, targetY }: Honey,
    { x, y, members }: Thread,
    tip: Point,
    grip: number
  ): void {
    const dx = tip.x - x;
    const dy = tip.y - y;
    const length = Math.hypot(dx, dy);
    const pulled = length / grip;
    const narrow = 1 / (1 + pulled * pulled * 0.9);
    const thin = Math.max(0.34, 1 - pulled * 0.075);
    for (const i of members) {
      const along = this.along[i];
      const middle = 4 * along * (1 - along);
      const near = along > 0.5 ? 0.55 : 1;
      const spread = near + (narrow - near) * Math.sqrt(middle);
      this.goalX[i] = x + (targetX[i] - x) * spread + dx * along;
      this.goalY[i] = y + (targetY[i] - y) * spread + dy * along + middle * length * SAG;
      this.size[i] = 1 + (thin - 1) * Math.sqrt(middle);
    }
  }
}

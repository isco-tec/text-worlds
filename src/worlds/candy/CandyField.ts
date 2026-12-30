import { findNearest } from '../../glow/nearest.js';
import { ParticleField, type Pointer, type Targets } from '../../glow/ParticleField.js';
import { Neighbors } from '../shared/Neighbors.js';

/** What a candy is doing. Only a loose one bumps into things. */
export const DOING = { waiting: 0, dropping: 1, held: 2, loose: 3, returning: 4 } as const;

/** Candies that aren't part of the words: the ones a tap pours. */
export const MOST_POURED = 130;
const GRAVITY = 2300;
/** How much speed is left after a bounce. */
const BOUNCE = { floor: 0.52, candy: 0.5, landing: 0.4 };
const HELD = { pull: 230, drag: 8 };
const RETURN = { pull: 95, drag: 9, hop: 520 };
/** A held candy pushed further than this comes loose: for each pixel of its radius, and at least. */
const HOLDS_FOR = { radii: 1.55, least: 14 };
/** Seconds the drop takes from the first letter to the last, and from the lowest row to the top. */
const DROP = { letters: 1.1, rows: 0.75, random: 0.12 };
const POUR_LIFE = 6.5;
const FADE = 0.4;

/** Candies with weight. They fall into words, get knocked out of them, bounce, roll and jump back. */
export class CandyField extends ParticleField {
  doing: Uint8Array = new Uint8Array();
  radius: Float32Array = new Float32Array();
  roll: Float32Array = new Float32Array();
  /** Letters first, and then the poured ones. */
  total = 0;
  private spin: Float32Array = new Float32Array();
  /** Seconds until a candy drops, goes back, or is gone, by what it is doing. */
  private timer: Float32Array = new Float32Array();
  private readonly near = new Neighbors();
  private nextPoured = 0;
  private time = 0;
  private formedAt = 0;
  private spacing = 1;
  private isRightToLeft = false;
  private finger: { x: number; y: number } | null = null;

  get isFormed(): boolean {
    return this.time >= this.formedAt;
  }

  /** The finger is as wide as a lollipop. */
  get fingerRadius(): number {
    return Math.max(20, this.spacing * 1.5);
  }

  setLetters(spacing: number, isRightToLeft: boolean): void {
    this.spacing = spacing;
    this.isRightToLeft = isRightToLeft;
  }

  /** From 0, gone, to 1. */
  solidity(i: number): number {
    return i < this.count ? 1 : Math.min(1, this.timer[i] / FADE);
  }

  override setTargets(targets: Targets, isSameText = false): void {
    const { x, y, vx, vy, targetX, targetY, doing, timer, roll, count: had } = this;
    const nearest = isSameText && had ? findNearest({ xs: targetX, ys: targetY }, targets) : null;
    this.makeRoom(targets);
    const { count } = this;
    if (had === 0) return this.waitAbove();
    for (let i = 0; i < count; i++) {
      const from = nearest?.[i] ?? Math.floor((i * had) / count);
      const [moveX, moveY] = nearest
        ? [targets.xs[i] - targetX[from], targets.ys[i] - targetY[from]]
        : [0, 0];
      this.x[i] = x[from] + moveX;
      this.y[i] = y[from] + moveY;
      this.vx[i] = vx[from];
      this.vy[i] = vy[from];
      this.roll[i] = roll[from];
      this.timer[i] = timer[from];
      this.doing[i] = nearest ? doing[from] : DOING.returning;
      // One that hadn't dropped yet is still above the screen, and drops to its new place.
      if (doing[from] <= DOING.dropping) {
        this.doing[i] = doing[from];
        this.x[i] = targets.xs[i];
      }
    }
  }

  override settle(): void {
    const { count } = this;
    this.x.set(this.targetX.subarray(0, count));
    this.y.set(this.targetY.subarray(0, count));
    this.vx.fill(0);
    this.vy.fill(0);
    this.doing.fill(DOING.held, 0, count);
    this.time = Math.max(this.time, this.formedAt);
  }

  override isStill(): boolean {
    return false;
  }

  /** Knocks nearby candies loose. True where there were any. */
  knock(x: number, y: number, reach: number): boolean {
    let hits = 0;
    for (let i = 0; i < this.count; i++) {
      if (this.doing[i] < DOING.held) continue;
      const dx = this.x[i] - x;
      const dy = this.y[i] - y;
      const distance = Math.hypot(dx, dy) + 1;
      if (distance > reach) continue;
      hits += 1;
      const power = 380 + 900 * (1 - distance / reach);
      this.vx[i] += (dx / distance) * power + (Math.random() - 0.5) * 240;
      this.vy[i] += (dy / distance) * power - 420;
      this.letGo(i);
    }
    return hits > 0;
  }

  /** Throws a handful of new candies in the air. */
  pour(x: number, y: number, howMany: number): void {
    for (let n = 0; n < howMany; n++) {
      const i = this.count + ((this.nextPoured + n) % MOST_POURED);
      this.x[i] = x + (Math.random() - 0.5) * this.spacing;
      this.y[i] = y + (Math.random() - 0.5) * this.spacing;
      this.vx[i] = (Math.random() - 0.5) * 900;
      this.vy[i] = -500 - Math.random() * 700;
      this.radius[i] = this.spacing * (0.6 + 0.35 * Math.random());
      this.doing[i] = DOING.loose;
      this.timer[i] = POUR_LIFE * (0.75 + 0.25 * Math.random());
    }
    this.nextPoured = (this.nextPoured + howMany) % MOST_POURED;
    this.total = this.count + MOST_POURED;
  }

  protected override advance(seconds: number, pointer: Pointer | null): void {
    if (seconds <= 0) return;
    this.time += seconds;
    this.collect();
    for (let i = 0; i < this.total; i++) this.moveOne(i, seconds);
    this.poke(pointer, seconds);
  }

  private moveOne(i: number, seconds: number): void {
    const { x, y, vx, vy, targetX, targetY, doing, timer } = this;
    if (doing[i] === DOING.waiting) {
      if (i >= this.count) return;
      timer[i] -= seconds;
      if (timer[i] <= 0) doing[i] = DOING.dropping;
      return;
    }
    if (doing[i] === DOING.dropping) return this.drop(i, seconds);
    if (doing[i] === DOING.loose) return this.tumble(i, seconds);
    const { pull, drag } = doing[i] === DOING.held ? HELD : RETURN;
    const slow = Math.exp(-drag * seconds);
    vx[i] = (vx[i] + (targetX[i] - x[i]) * pull * seconds) * slow;
    vy[i] = (vy[i] + (targetY[i] - y[i]) * pull * seconds) * slow;
    x[i] += vx[i] * seconds;
    y[i] += vy[i] * seconds;
    this.roll[i] += (vx[i] * seconds) / this.radius[i];
    const off = Math.abs(targetX[i] - x[i]) + Math.abs(targetY[i] - y[i]);
    if (doing[i] === DOING.returning && off < 3) {
      doing[i] = DOING.held;
      // Slow enough to stay. A fast one would swing out and fall again.
      vx[i] *= 0.2;
      vy[i] *= 0.2;
    } else if (
      doing[i] === DOING.held &&
      off > Math.max(HOLDS_FOR.least, this.radius[i] * HOLDS_FOR.radii)
    )
      this.letGo(i);
  }

  /** Straight down to its place, with a bounce or two on what is already there. */
  private drop(i: number, seconds: number): void {
    const { y, vy, targetY, doing } = this;
    vy[i] += GRAVITY * seconds;
    y[i] += vy[i] * seconds;
    this.roll[i] += this.spin[i] * seconds;
    if (y[i] < targetY[i] || vy[i] < 0) return;
    y[i] = targetY[i];
    vy[i] *= -BOUNCE.landing;
    this.spin[i] *= 0.4;
    if (Math.abs(vy[i]) > 110) return;
    doing[i] = DOING.held;
    vy[i] = 0;
  }

  private tumble(i: number, seconds: number): void {
    const { x, y, vx, vy, radius, timer, doing, bounds } = this;
    timer[i] -= seconds;
    if (timer[i] <= 0) {
      doing[i] = i < this.count ? DOING.returning : DOING.waiting;
      vy[i] = -RETURN.hop;
      return;
    }
    vy[i] += GRAVITY * seconds;
    x[i] += vx[i] * seconds;
    y[i] += vy[i] * seconds;
    this.near.around(x[i], y[i], (other) => this.bump(i, other));

    const floor = bounds.height - radius[i];
    if (y[i] > floor) {
      y[i] = floor;
      vy[i] = vy[i] > 90 ? -vy[i] * BOUNCE.floor : 0;
      vx[i] *= Math.exp(-0.9 * seconds);
      // On the floor it rolls instead of sliding.
      this.spin[i] = vx[i] / radius[i];
    }
    const right = bounds.width - radius[i];
    if (x[i] < radius[i] || x[i] > right) {
      x[i] = Math.min(right, Math.max(radius[i], x[i]));
      vx[i] *= -BOUNCE.floor;
    }
    this.roll[i] += this.spin[i] * seconds;
  }

  /** Two candies that touch push each other away. One in a word hardly gives. */
  private bump(i: number, other: number): void {
    if (other === i) return;
    const { x, y, vx, vy, radius, doing } = this;
    const dx = x[i] - x[other];
    const dy = y[i] - y[other];
    const reach = radius[i] + radius[other];
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq >= reach * reach || distanceSq < 0.01) return;
    const distance = Math.sqrt(distanceSq);
    const nx = dx / distance;
    const ny = dy / distance;
    const gives = doing[other] === DOING.loose ? 0.5 : 0.1;
    const overlap = reach - distance;
    x[i] += nx * overlap * (1 - gives);
    y[i] += ny * overlap * (1 - gives);
    if (gives === 0.5) {
      x[other] -= nx * overlap * gives;
      y[other] -= ny * overlap * gives;
    }
    const closing = (vx[i] - vx[other]) * nx + (vy[i] - vy[other]) * ny;
    if (closing >= 0) return;
    const push = -closing * (1 + BOUNCE.candy);
    vx[i] += nx * push * (1 - gives);
    vy[i] += ny * push * (1 - gives);
    vx[other] -= nx * push * gives;
    vy[other] -= ny * push * gives;
    this.spin[i] += ((vx[i] * -ny + vy[i] * nx) / radius[i]) * 0.2;
  }

  /** The finger is a ball that candies can't be inside of. */
  private poke(pointer: Pointer | null, seconds: number): void {
    const last = this.finger ?? pointer;
    this.finger = pointer && { x: pointer.x, y: pointer.y };
    if (!pointer || !last) return;
    const limit = (speed: number): number => Math.min(1500, Math.max(-1500, speed));
    const moveX = limit((pointer.x - last.x) / seconds);
    const moveY = limit((pointer.y - last.y) / seconds);
    for (let i = 0; i < this.total; i++) {
      if (this.doing[i] < DOING.held || this.doing[i] === DOING.returning) continue;
      const dx = this.x[i] - pointer.x;
      const dy = this.y[i] - pointer.y;
      const reach = this.fingerRadius + this.radius[i];
      const distance = Math.hypot(dx, dy);
      if (distance >= reach) continue;
      const nx = distance > 0.1 ? dx / distance : 0;
      const ny = distance > 0.1 ? dy / distance : -1;
      this.x[i] = pointer.x + nx * reach;
      this.y[i] = pointer.y + ny * reach;
      const along = Math.max(140, moveX * nx + moveY * ny);
      this.vx[i] = Math.max(-1300, Math.min(1300, this.vx[i] * 0.3 + nx * along + moveX * 0.35));
      this.vy[i] = Math.max(-1300, Math.min(1300, this.vy[i] * 0.3 + ny * along + moveY * 0.35));
    }
  }

  private letGo(i: number): void {
    this.doing[i] = DOING.loose;
    this.timer[i] = 1.5 + Math.random() * 1.3;
    this.spin[i] = this.vx[i] / this.radius[i] / 2;
  }

  /** Puts everything a loose candy can hit in the grid. */
  private collect(): void {
    const { x, y, doing, total, bounds, near } = this;
    near.reset(bounds.width, bounds.height, this.spacing * 2, total);
    for (let i = 0; i < total; i++)
      if (doing[i] === DOING.held || doing[i] === DOING.loose) near.add(i, x[i], y[i]);
  }

  private makeRoom({ xs, ys }: Targets): void {
    const count = xs.length;
    const room = count + MOST_POURED;
    this.count = count;
    this.total = count;
    this.nextPoured = 0;
    this.targetX = xs;
    this.targetY = ys;
    this.x = new Float32Array(room);
    this.y = new Float32Array(room);
    this.vx = new Float32Array(room);
    this.vy = new Float32Array(room);
    this.timer = new Float32Array(room);
    this.doing = new Uint8Array(room);
    this.radius = Float32Array.from(
      { length: room },
      () => this.spacing * (0.52 + 0.13 * Math.random())
    );
    this.roll = Float32Array.from({ length: room }, () => Math.random() * 6.3);
    this.spin = Float32Array.from({ length: room }, () => (Math.random() - 0.5) * 16);
  }

  /** Lines the candies up above the screen. The lowest drop first, one letter after another. */
  private waitAbove(): void {
    const { targetX, targetY, count } = this;
    const range = (list: Float32Array): readonly [number, number] => {
      const from = list.reduce((a, b) => Math.min(a, b), Infinity);
      return [from, Math.max(1, list.reduce((a, b) => Math.max(a, b), 0) - from)];
    };
    const [left, width] = range(targetX);
    const [top, height] = range(targetY);
    this.time = 0;
    for (let i = 0; i < count; i++) {
      const across = (targetX[i] - left) / width;
      const up = 1 - (targetY[i] - top) / height;
      this.x[i] = targetX[i];
      this.y[i] = -this.radius[i] * 2;
      this.timer[i] =
        (this.isRightToLeft ? 1 - across : across) * DROP.letters +
        up * DROP.rows +
        Math.random() * DROP.random;
    }
    this.formedAt = DROP.letters + DROP.rows + 1.3;
  }
}

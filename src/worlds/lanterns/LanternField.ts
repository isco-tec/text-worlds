import type { Area } from '../../glow/GlowField.js';
import type { Pointer, Targets } from '../../glow/ParticleField.js';
import { DustField } from '../shared/DustField.js';

export interface Loose {
  x: number;
  y: number;
  /** 1 is as near as the words. Less is further away. */
  near: number;
  seed: number;
  age: number;
}

/** Seconds until the last lantern leaves the water. */
const LEAVE_SECONDS = 2.1;
const RISE_SECONDS = 2.6;
const MOST_LOOSE = 170;
const ALWAYS_LOOSE = 44;

/** Lanterns that rise from the lake to their places in the words, and others that just float by. */
export class LanternField extends DustField {
  seed: Float32Array = new Float32Array();
  loose: readonly Loose[] = [];
  private from: Float32Array = new Float32Array();
  private leaveAt: Float32Array = new Float32Array();
  private area: Area = { left: 0, top: 0, ...this.bounds };
  private shore = 0;
  private time = 0;
  private push: Float32Array = new Float32Array();

  setWorld(area: Area, shore: number): void {
    this.area = area;
    this.shore = shore;
  }

  /** From 0, on the water, to 1, in the words. */
  risen(i: number): number {
    const part = Math.min(1, Math.max(0, (this.time - this.leaveAt[i]) / RISE_SECONDS));
    return part * part * (3 - 2 * part);
  }

  override setTargets(targets: Targets): void {
    const isNew = this.count === 0;
    super.setTargets(targets);
    const { count, area } = this;
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.from = Float32Array.from(
      { length: count },
      (_, i) => targets.xs[i] * 0.55 + (area.left + Math.random() * area.width) * 0.45
    );
    const spread = isNew ? LEAVE_SECONDS : 0.6;
    this.leaveAt = Float32Array.from(
      { length: count },
      () => this.time + (isNew ? 0.2 : -1.5) + Math.random() * spread
    );
    this.push = new Float32Array(count * 2);
    if (isNew) this.loose = Array.from({ length: ALWAYS_LOOSE }, () => this.drift(true));
  }

  /** More lanterns, from where someone tapped. */
  letGo(x: number, y: number): void {
    const more = Array.from({ length: 26 }, (_, i): Loose => ({
      x: x + (Math.random() - 0.5) * 120,
      y: y + (Math.random() - 0.5) * 60,
      near: 0.7 + Math.random() * 0.75,
      seed: Math.random(),
      age: -i * 0.07,
    }));
    this.loose = [...more, ...this.loose].slice(0, MOST_LOOSE);
  }

  private drift(isAnywhere: boolean): Loose {
    const near = 0.16 + Math.random() ** 2 * 0.5;
    return {
      x: Math.random() * this.bounds.width,
      y: isAnywhere ? Math.random() * this.shore : this.shore + 10,
      near,
      seed: Math.random(),
      age: isAnywhere ? 5 : 0,
    };
  }

  tick(seconds: number, pointer: Pointer | null): void {
    this.time += seconds;
    for (let i = 0; i < this.count; i++) this.float(i, seconds, pointer);
    const kept = this.loose
      .map((one) => {
        const sway = Math.sin(this.time * 0.6 + one.seed * 30) * 9 + 7;
        const rises = one.age > 0 ? 1 : 0;
        return {
          ...one,
          age: one.age + seconds,
          x: one.x + sway * one.near * seconds * rises,
          y: one.y - (16 + 46 * one.near) * seconds * rises,
        };
      })
      .filter(({ y, near }) => y > -60 * near);
    const missing = Math.max(0, ALWAYS_LOOSE - kept.length);
    this.loose = [...kept, ...Array.from({ length: missing }, () => this.drift(false))];
  }

  private float(i: number, seconds: number, pointer: Pointer | null): void {
    const { time, push } = this;
    const seed = this.seed[i];
    const part = this.risen(i);
    const away = Math.sin(part * Math.PI) * 90 * (seed - 0.5);
    if (pointer) {
      const dx = this.x[i] - pointer.x;
      const dy = this.y[i] - pointer.y;
      const far = Math.hypot(dx, dy) + 1;
      const force = Math.max(0, 1 - far / (pointer.radius * 1.1)) * 460 * seconds;
      push[i * 2] += (dx / far) * force;
      push[i * 2 + 1] += (dy / far) * force;
    }
    const calm = Math.exp(-1.3 * seconds);
    push[i * 2] *= calm;
    push[i * 2 + 1] *= calm;
    const bob = Math.sin(time * 0.9 + seed * 40);
    this.x[i] =
      this.from[i] + (this.targetX[i] - this.from[i]) * part + away + bob * 1.6 + push[i * 2];
    this.y[i] =
      this.shore + 14 + (this.targetY[i] - this.shore - 14) * part + bob * 2.2 + push[i * 2 + 1];
  }
}

import type { Area } from '../../glow/GlowField.js';

export const BEE_COUNT = 3;

interface Bee {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where it is heading, and for how much longer. */
  goalX: number;
  goalY: number;
  patience: number;
  /** From -1, looking left, to 1, looking right. It turns by getting narrow, like a card. */
  facing: number;
  seed: number;
}

interface Place {
  x: number;
  y: number;
}

/** Pull towards the goal and drag, per second. */
const FLIGHT = { pull: 5, drag: 2.6 };
const SCARED_WITHIN = 120;
const SCARE = 2600;
const PATIENCE = { shortest: 1.2, longest: 4.5 };
const between = (from: number, to: number): number => from + Math.random() * (to - from);

/** A few bees that visit the letters, and fly off when a finger comes near. */
export class Bees {
  private bees: Bee[] = [];
  private flowers: readonly Place[] = [];
  private area: Area = { left: 0, top: 0, width: 1, height: 1 };
  private time = 0;

  setArea(area: Area): void {
    this.area = area;
    if (this.bees.length > 0) return;
    // They come in from outside, one after the other.
    this.bees = Array.from({ length: BEE_COUNT }, (_, i) => ({
      x: area.left + (i % 2 ? area.width + 80 + i * 60 : -80 - i * 60),
      y: area.top + area.height * between(0.1, 0.5),
      vx: 0,
      vy: 0,
      goalX: area.left + area.width * between(0.2, 0.8),
      goalY: area.top + area.height * between(0.05, 0.3),
      patience: 2 + i,
      facing: 1,
      seed: Math.random(),
    }));
  }

  /** The places worth a visit. */
  setFlowers(flowers: readonly Place[]): void {
    this.flowers = flowers;
  }

  scare(x: number, y: number, strength = 1): void {
    for (const bee of this.bees) {
      const dx = bee.x - x;
      const dy = bee.y - y;
      const distance = Math.hypot(dx, dy) + 1;
      const fear = Math.max(0, 1 - distance / (SCARED_WITHIN * strength));
      bee.vx += (dx / distance) * fear * SCARE * 0.2 * strength;
      bee.vy += (dy / distance - 0.4) * fear * SCARE * 0.2 * strength;
      if (fear > 0) bee.patience = 0;
    }
  }

  step(seconds: number, finger: Place | null): void {
    this.time += seconds;
    if (finger) this.scare(finger.x, finger.y, seconds * 12);
    for (const bee of this.bees) this.fly(bee, seconds);
  }

  /** For each bee: x, y, facing and tilt. */
  toNumbers(): Float32Array {
    return Float32Array.from(
      this.bees.flatMap(({ x, y, facing, vx }) => [
        x,
        y,
        facing,
        Math.max(-0.5, Math.min(0.5, vx * 0.0016)),
      ])
    );
  }

  private fly(bee: Bee, seconds: number): void {
    bee.patience -= seconds;
    if (bee.patience <= 0) this.chooseGoal(bee);
    // Never still: a bee that hovers draws small loops.
    const { time } = this;
    const wobbleX =
      Math.sin(time * 3.1 + bee.seed * 40) * 16 + Math.sin(time * 7.3 + bee.seed * 9) * 5;
    const wobbleY = Math.cos(time * 4.3 + bee.seed * 70) * 12;
    bee.vx += ((bee.goalX + wobbleX - bee.x) * FLIGHT.pull - bee.vx * FLIGHT.drag) * seconds;
    bee.vy += ((bee.goalY + wobbleY - bee.y) * FLIGHT.pull - bee.vy * FLIGHT.drag) * seconds;
    bee.x += bee.vx * seconds;
    bee.y += bee.vy * seconds;
    const wanted = Math.abs(bee.vx) < 14 ? Math.sign(bee.facing) || 1 : Math.sign(bee.vx);
    bee.facing += (wanted - bee.facing) * Math.min(1, seconds * 9);
  }

  private chooseGoal(bee: Bee): void {
    const { area, flowers } = this;
    bee.patience = between(PATIENCE.shortest, PATIENCE.longest);
    const flower = flowers[Math.floor(Math.random() * flowers.length)];
    if (flower && Math.random() < 0.65) {
      bee.goalX = flower.x;
      bee.goalY = flower.y - 26;
      return;
    }
    bee.goalX = area.left + area.width * between(0.06, 0.94);
    bee.goalY = area.top + area.height * between(0.02, 0.9);
  }
}

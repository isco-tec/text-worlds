import type { Light } from './glowColours.js';

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  /** Between 0 and 1, to make sparks differ. */
  seed: number;
  colour: Light;
}

interface Flash {
  x: number;
  y: number;
  size: number;
  age: number;
  colour: Light;
}

export interface Launch {
  x: number;
  y: number;
  /** How far the sparks reach, in screen pixels. */
  size: number;
  colour: Light;
}

export const SPARK_LIFE = 1.7;
export const FLASH_LIFE = 0.3;
const SPARKS_PER_LAUNCH = 420;
const MAX_FLASHES = 8;
const DRAG = 2.3;
/** Fall, per second squared, for each pixel of reach. */
const GRAVITY = 0.55;

/** A direction on a ball seen from the front, so a burst looks round rather than flat. */
export function randomDirection(): { x: number; y: number } {
  const angle = Math.random() * Math.PI * 2;
  const depth = Math.random() * 2 - 1;
  const across = Math.sqrt(1 - depth * depth);
  return { x: Math.cos(angle) * across, y: Math.sin(angle) * across };
}

/** Loose sparks that burst, fall and burn out behind the words. */
export class Fireworks {
  static readonly MAX_SPARKS = SPARKS_PER_LAUNCH * 8;

  sparks: Spark[] = [];
  flashes: Flash[] = [];
  private gravity = 0;

  launch({ x, y, size, colour }: Launch): void {
    this.gravity = size * GRAVITY;
    const burst = Array.from({ length: SPARKS_PER_LAUNCH }, (): Spark => {
      const direction = randomDirection();
      const speed = size * DRAG * (0.85 + Math.random() * 0.25);
      return {
        x,
        y,
        vx: direction.x * speed,
        vy: direction.y * speed,
        age: 0,
        seed: Math.random(),
        colour,
      };
    });
    this.sparks = [...this.sparks, ...burst].slice(-Fireworks.MAX_SPARKS);
    this.flash({ x, y, size, colour });
  }

  /** Only the light of a firework going off. */
  flash(launch: Launch): void {
    this.flashes = [...this.flashes, { ...launch, age: 0 }].slice(-MAX_FLASHES);
  }

  /** Moves the sparks in place: thousands of new objects every frame would cause stutter. */
  step(seconds: number): void {
    const drag = Math.exp(-DRAG * seconds);
    for (const spark of this.sparks) {
      spark.vx *= drag;
      spark.vy = spark.vy * drag + this.gravity * seconds;
      spark.x += spark.vx * seconds;
      spark.y += spark.vy * seconds;
      spark.age += seconds;
    }
    for (const flash of this.flashes) flash.age += seconds;
    if (this.sparks.some(({ age }) => age >= SPARK_LIFE))
      this.sparks = this.sparks.filter(({ age }) => age < SPARK_LIFE);
    if (this.flashes.some(({ age }) => age >= FLASH_LIFE))
      this.flashes = this.flashes.filter(({ age }) => age < FLASH_LIFE);
  }
}

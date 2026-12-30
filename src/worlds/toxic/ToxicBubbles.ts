import type { AddBlob, Edge } from '../shared/Drips.js';
import { MOST_FLOATING } from './toxicShaders.js';

interface Boil {
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
}

interface Floater {
  x: number;
  y: number;
  radius: number;
  speed: number;
  age: number;
  life: number;
  seed: number;
}

const MOST_BOILS = 16;
/** Seconds between two of each. */
const PAUSE = { boil: 0.13, floater: 0.42 };
const between = (from: number, to: number): number => from + Math.random() * (to - from);

/** What boils: swellings that burst on the acid, and bubbles that float away from it. */
export class ToxicBubbles {
  private boils: Boil[] = [];
  private floaters: Floater[] = [];
  private places: Edge[] = [];
  private fontSize = 1;
  private untilBoil = 0;
  private untilFloater = 0;
  private time = 0;
  private readonly numbers = new Float32Array(MOST_FLOATING * 4);

  setPlaces(places: Edge[], fontSize: number): void {
    this.places = places;
    this.fontSize = fontSize;
    this.boils = [];
  }

  /** A few at once, where the acid was disturbed. */
  fizz(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++)
      this.float({
        x: x + between(-0.2, 0.2) * this.fontSize,
        y: y + between(-0.15, 0.15) * this.fontSize,
      });
  }

  /** Gives back the places where a swelling burst. */
  step(seconds: number, isBoiling: boolean): Edge[] {
    this.time += seconds;
    this.untilBoil -= seconds;
    this.untilFloater -= seconds;
    if (isBoiling && this.places.length > 0) this.startMore();
    for (const boil of this.boils) boil.age += seconds;
    for (const floater of this.floaters) {
      floater.age += seconds;
      floater.y -= floater.speed * seconds;
      floater.x += Math.sin(this.time * 2 + floater.seed * 9) * seconds * 14;
    }
    const burst = this.boils.filter(({ age, life }) => age >= life);
    this.boils = this.boils.filter(({ age, life }) => age < life);
    this.floaters = this.floaters.filter(({ age, life }) => age < life);
    return burst;
  }

  draw(add: AddBlob): void {
    for (const { x, y, radius, age, life } of this.boils) {
      const grown = Math.sin((Math.min(1, age / life) * Math.PI) / 2);
      add(x, y - radius * grown * 0.5, radius * grown);
    }
  }

  /** The floating ones, for the shader: x, y, radius and how solid each is. */
  toNumbers(): Float32Array {
    this.numbers.fill(0);
    this.floaters.forEach(({ x, y, radius, age, life, seed }, i) => {
      const grown = Math.min(1, age * 3.5);
      const wobble = 1 + 0.05 * Math.sin(this.time * 7 + seed * 20);
      // It swells for a moment before it bursts.
      const burst = Math.max(0, 1 - (life - age) * 12);
      const size = radius * grown * wobble * (1 + burst * 0.5);
      this.numbers.set([x, y, Math.max(1, size), 1 - burst], i * 4);
    });
    return this.numbers;
  }

  private startMore(): void {
    if (this.untilBoil <= 0 && this.boils.length < MOST_BOILS) {
      this.untilBoil = PAUSE.boil * between(0.4, 1.6);
      const radius = this.fontSize * between(0.022, 0.06) + 1.5;
      this.boils = [...this.boils, { ...this.anyPlace(), radius, age: 0, life: between(0.5, 1.3) }];
    }
    if (this.untilFloater <= 0) {
      this.untilFloater = PAUSE.floater * between(0.5, 1.5);
      this.float(this.anyPlace());
    }
  }

  private float({ x, y }: Edge): void {
    if (this.floaters.length >= MOST_FLOATING) return;
    const seed = Math.random();
    const radius = this.fontSize * (0.022 + 0.07 * seed * seed) + 3;
    const speed = between(36, 90) * (0.5 + this.fontSize / 660);
    this.floaters = [
      ...this.floaters,
      { x, y, radius, speed, age: 0, life: between(1.2, 3.6), seed },
    ];
  }

  private anyPlace(): Edge {
    const { x, y } = this.places[Math.floor(Math.random() * this.places.length)];
    return { x, y };
  }
}

/** One wave: running up, turning, and running back. */
const WAVE = { up: 1.5, stays: 0.25, back: 2.4 };
const LOW = 0.02;
/** The second wave comes when the first is this old. */
const SECOND_AFTER = 2.7;
/** How far up the words the first wave gets. */
const FIRST_REACH = 0.52;
/** How quickly water wears a groove down: while it stands on it, while it runs back, and after. */
const WEAR = { under: 0.2, back: 0.36, after: 0.5 };
const DRY_PER_SECOND = 0.17;
/** Heights from the bottom of the screen to a little over its top. */
export const BINS = 64;
export const TALLEST = 1.1;

interface Wave {
  age: number;
  goal: number;
}

const ease = (part: number): number => part * part * (3 - 2 * part);

function heightOf({ age, goal }: Wave): number {
  const rise = Math.min(1, Math.max(0, age / WAVE.up));
  const fall = Math.min(1, Math.max(0, (age - WAVE.up - WAVE.stays) / WAVE.back));
  return LOW + (goal - LOW) * (1 - (1 - rise) ** 2.2) * (1 - ease(fall));
}

/** The sea, and what it does to the sand at each height: how worn and how wet it is. */
export class Tide {
  /** How high the water is now, in parts of the screen from the bottom. */
  reach = LOW;
  readonly worn = new Float32Array(BINS);
  readonly damp = new Float32Array(BINS);
  private waves: readonly Wave[] = [];

  get isCalm(): boolean {
    return this.waves.length === 0;
  }

  /** Two waves: one that takes the lower part, and a larger one that takes the rest. */
  roll(goal: number): void {
    if (!this.isCalm) return;
    this.waves = [
      { age: 0, goal: goal * FIRST_REACH },
      { age: -SECOND_AFTER, goal },
    ];
  }

  /** The words are new, so nothing has washed over them. */
  smooth(): void {
    this.worn.fill(0);
  }

  /** Whether nothing is left between two heights. */
  isGone(from: number, to: number): boolean {
    const [first, last] = [from, to].map((height) =>
      Math.min(BINS - 1, Math.max(0, Math.round((height / TALLEST) * (BINS - 1))))
    );
    return this.worn.slice(first, last + 1).every((worn) => worn >= 1);
  }

  step(seconds: number): void {
    const before = this.reach;
    this.waves = this.waves
      .map((wave) => ({ ...wave, age: wave.age + seconds }))
      .filter(({ age }) => age < WAVE.up + WAVE.stays + WAVE.back);
    this.reach = Math.max(LOW, ...this.waves.map(heightOf));
    const isBack = this.reach < before;
    for (let i = 0; i < BINS; i++) {
      const isUnder = (i / (BINS - 1)) * TALLEST < this.reach;
      const rate = isUnder ? (isBack ? WEAR.back : WEAR.under) : this.isCalm ? WEAR.after : 0.12;
      if (isUnder || this.worn[i] > 0) this.worn[i] = Math.min(1, this.worn[i] + rate * seconds);
      this.damp[i] = isUnder ? 1 : this.damp[i] * Math.exp(-DRY_PER_SECOND * seconds);
    }
  }
}

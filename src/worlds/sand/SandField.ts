import type { Pointer, Targets } from '../../glow/ParticleField.js';
import { DustField } from '../shared/DustField.js';

/** How the plate shakes: how many waves fit across and down a square as high as the screen. */
export interface Tone {
  across: number;
  down: number;
}

/** From low to high. Each draws another figure. */
export const TONES: readonly Tone[] = [
  { across: 1, down: 4 },
  { across: 2, down: 4 },
  { across: 3, down: 5 },
  { across: 2, down: 6 },
  { across: 4, down: 6 },
  { across: 3, down: 7 },
  { across: 5, down: 7 },
  { across: 4, down: 8 },
  { across: 6, down: 8 },
  { across: 5, down: 9 },
];

const GRID = { width: 192, height: 120 };
/** Seconds a note keeps the sand away from the words. */
export const NOTE_SECONDS = 4.6;
const LET_GO = 1.1;
/** Seconds in which the first shake throws the sand all over the plate. */
const THROW_SECONDS = 0.55;
/** The lines are as wide as this part of a wave. */
const LINE = 0.17;
const SLIDE = 1500;
const HOP = { least: 26, most: 420, lift: 150, gravity: 900 };
const HOME = { pull: 3.1, fastest: 760, jitter: 1.5 };

/**
 * Sand on a plate that shakes. A grain hops where the plate moves, and stays where it is still,
 * so the sand gathers along the lines that don't move. With no note, the letters are those lines.
 */
export class SandField extends DustField {
  seed: Float32Array = new Float32Array();
  /** How high each grain is off the plate. */
  lift: Float32Array = new Float32Array();
  private rise: Float32Array = new Float32Array();
  /** Where on the plate each grain is thrown. */
  private thrown: Float32Array = new Float32Array();
  private tone: Tone | null = null;
  private toneAge = NOTE_SECONDS;
  /** The way towards the still lines, and how much the plate moves, at each place of a grid. */
  private readonly slopes = new Float32Array(GRID.width * GRID.height * 3);

  /** How hard the plate shakes to a note, from 0 to 1. */
  get hum(): number {
    if (!this.tone || this.toneAge >= NOTE_SECONDS) return 0;
    return Math.min(1, this.toneAge * 5, (NOTE_SECONDS - this.toneAge) / LET_GO);
  }

  get shape(): Tone {
    return this.tone ?? TONES[0];
  }

  play(tone: Tone): void {
    this.tone = tone;
    this.toneAge = 0;
    this.thrown = Float32Array.from({ length: this.count * 2 }, Math.random);
    this.findSlopes(tone);
  }

  override setTargets(targets: Targets): void {
    const before = { count: this.count, seed: this.seed, lift: this.lift };
    super.setTargets(targets);
    const { count } = this;
    const from = (i: number): number => Math.floor((i * before.count) / count);
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.lift = Float32Array.from({ length: count }, (_, i) => before.lift[from(i)] ?? 0);
    this.rise = new Float32Array(count);
    this.thrown = Float32Array.from({ length: count * 2 }, Math.random);
  }

  protected override placeAround(i: number): void {
    this.x[i] = Math.random() * this.bounds.width;
    this.y[i] = Math.random() * this.bounds.height;
  }

  protected override advance(seconds: number, pointer: Pointer | null): void {
    this.toneAge += seconds;
    const { hum } = this;
    for (let i = 0; i < this.count; i++) {
      if (hum > this.seed[i] * 0.7) this.slide(i, seconds, hum);
      else this.goHome(i, seconds);
      if (pointer) this.brush(i, pointer);
      this.x[i] += this.vx[i] * seconds;
      this.y[i] += this.vy[i] * seconds;
      this.fall(i, seconds);
    }
  }

  /** Down to the nearest line that doesn't move, with small hops on the way. */
  private slide(i: number, seconds: number, hum: number): void {
    const { width, height } = this.bounds;
    if (this.toneAge < THROW_SECONDS) return this.throw(i, seconds);
    const column = Math.min(GRID.width - 1, Math.max(0, (this.x[i] / width) * GRID.width)) | 0;
    const row = Math.min(GRID.height - 1, Math.max(0, (this.y[i] / height) * GRID.height)) | 0;
    const at = (row * GRID.width + column) * 3;
    // Some grains stop at the edge of a line and some in its middle, so it has a width.
    const still = this.seed[i] * LINE;
    if (this.slopes[at + 2] < still && this.lift[i] === 0) {
      this.vx[i] *= 0.8;
      this.vy[i] *= 0.8;
      return;
    }
    const shake = this.slopes[at + 2] * hum;
    const wild = shake * HOP.most;
    const drag = Math.exp(-7 * seconds);
    this.vx[i] = this.vx[i] * drag + this.slopes[at] * SLIDE * seconds;
    this.vy[i] = this.vy[i] * drag + this.slopes[at + 1] * SLIDE * seconds;
    if (this.lift[i] > 0 || Math.random() > shake * 26 * seconds) return;
    this.vx[i] += (Math.random() - 0.5) * wild;
    this.vy[i] += (Math.random() - 0.5) * wild;
    this.rise[i] = HOP.lift * (0.3 + shake) * (0.5 + Math.random());
  }

  private throw(i: number, seconds: number): void {
    const { width, height } = this.bounds;
    const left = Math.max(0.12, THROW_SECONDS - this.toneAge);
    const pull = Math.min(1, seconds * 14);
    this.vx[i] += ((this.thrown[i * 2] * width - this.x[i]) / left - this.vx[i]) * pull;
    this.vy[i] += ((this.thrown[i * 2 + 1] * height - this.y[i]) / left - this.vy[i]) * pull;
    if (this.lift[i] === 0) this.rise[i] = HOP.lift * (0.5 + this.seed[i]);
  }

  /** Back to its place in the letters, hopping less as it gets there. */
  private goHome(i: number, seconds: number): void {
    const dx = this.targetX[i] - this.x[i];
    const dy = this.targetY[i] - this.y[i];
    const far = Math.hypot(dx, dy);
    const drag = Math.exp(-9 * seconds);
    const speed = Math.min(HOME.fastest, far * HOME.pull * (0.6 + this.seed[i])) * (1 - drag);
    this.vx[i] = this.vx[i] * drag + (far > 0.01 ? (dx / far) * speed : 0);
    this.vy[i] = this.vy[i] * drag + (far > 0.01 ? (dy / far) * speed : 0);
    if (far < 3 || this.lift[i] > 0 || Math.random() > 9 * seconds) return;
    const wild = Math.min(HOP.most, HOP.least + far * HOME.jitter);
    this.vx[i] += (Math.random() - 0.5) * wild;
    this.vy[i] += (Math.random() - 0.5) * wild;
    this.rise[i] = Math.min(HOP.lift, 20 + far) * (0.4 + Math.random());
  }

  /** A finger ploughs the sand aside. */
  private brush(i: number, { x, y, radius }: Pointer): void {
    const dx = this.x[i] - x;
    const dy = this.y[i] - y;
    const reach = radius * 0.62;
    const far = Math.hypot(dx, dy);
    if (far > reach || far < 0.01) return;
    const push = (1 - far / reach) * 340;
    this.vx[i] += (dx / far) * push * 0.2;
    this.vy[i] += (dy / far) * push * 0.2;
  }

  private fall(i: number, seconds: number): void {
    if (this.lift[i] <= 0 && this.rise[i] <= 0) return;
    this.rise[i] -= HOP.gravity * seconds;
    this.lift[i] = Math.max(0, this.lift[i] + this.rise[i] * seconds);
    if (this.lift[i] === 0) this.rise[i] = 0;
  }

  private findSlopes({ across, down }: Tone): void {
    const { width, height } = GRID;
    const [a, b] = [across, down];
    const short = Math.min(this.bounds.width, this.bounds.height);
    // Measured from the middle, so the figure is the same on both sides of any screen.
    const wave = (column: number, row: number): number => {
      const u = 0.5 + (((column + 0.5) / width - 0.5) * this.bounds.width) / short;
      const v = 0.5 + (((row + 0.5) / height - 0.5) * this.bounds.height) / short;
      return (
        Math.cos(a * Math.PI * u) * Math.cos(b * Math.PI * v) -
        Math.cos(b * Math.PI * u) * Math.cos(a * Math.PI * v)
      );
    };
    for (let row = 0; row < height; row++)
      for (let column = 0; column < width; column++) {
        const here = wave(column, row);
        const right = Math.abs(wave(column + 1, row)) - Math.abs(wave(column - 1, row));
        const below = Math.abs(wave(column, row + 1)) - Math.abs(wave(column, row - 1));
        const steep = Math.hypot(right, below) + 0.004;
        const at = (row * width + column) * 3;
        const strength = Math.min(1, Math.abs(here) * 3);
        this.slopes[at] = (-right / steep) * strength;
        this.slopes[at + 1] = (-below / steep) * strength;
        this.slopes[at + 2] = Math.min(1, Math.abs(here));
      }
  }
}

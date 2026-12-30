import type { Pointer } from './ParticleField.js';
import type { TextTargets } from './sampleTargets.js';
import { FLASH_LIFE, Fireworks, SPARK_LIFE } from './Fireworks.js';
import { FireworkShow } from './FireworkShow.js';
import { FrameBudget } from './FrameBudget.js';
import { FIREWORK_COLOURS, type Light } from './glowColours.js';
import { FORMED_AFTER, GlowField, type Area } from './GlowField.js';
import { GlowPainter } from './GlowPainter.js';
import type { TextDirection } from './hebrew.js';

interface GlowSceneOptions {
  width: number;
  height: number;
}

export interface GlowStep {
  elapsedMs: number;
  pointer: Pointer | null;
  /** Draws light where the pointer is, in place of the system cursor. */
  isPointerShown: boolean;
  /** Width of a particle, in screen pixels. */
  size: number;
}

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

const NUMBERS_PER_LIGHT = 6;
const DUST_COUNT = 140;
/** The streak behind the pointer: how many points, how close together, and for how many seconds. */
const TRAIL_POINTS = 90;
const TRAIL_SPACING = 14;
const TRAIL_LIFE = 0.18;
const MAX_LIGHTS = Fireworks.MAX_SPARKS + DUST_COUNT + TRAIL_POINTS + 16;
const WARM: Light = [1, 0.45, 0.2];

/** Seconds between shines, and how long one takes to cross the words. */
const SHINE = { every: 6, takes: 0.9 };
const FIREWORK_SIZE = 330;

/** Runs the glowing look: the words, the fireworks around them, and drawing both. */
export class GlowScene {
  readonly field: GlowField;
  readonly budget = new FrameBudget();
  private readonly fireworks = new Fireworks();
  private readonly show = new FireworkShow();
  private readonly lights = new Float32Array(MAX_LIGHTS * NUMBERS_PER_LIGHT);
  private lightCount = 0;
  private words = new Float32Array();
  private readonly dust = Array.from({ length: DUST_COUNT }, () => ({
    x: Math.random(),
    y: Math.random(),
    seed: Math.random(),
  }));
  private pointer: Pointer | null = null;
  private pointerTrail: TrailPoint[] = [];
  private area: Area;
  private time = 0;
  private size = 1;
  private shineFrom: number = FORMED_AFTER - 0.4;

  /** Null where the browser can't draw it. */
  static create(options: GlowSceneOptions): GlowScene | null {
    const painter = GlowPainter.create();
    return painter && new GlowScene(options, painter);
  }

  private constructor(
    options: GlowSceneOptions,
    private readonly painter: GlowPainter
  ) {
    this.field = new GlowField(options);
    this.area = { left: 0, top: 0, width: options.width, height: options.height };
  }

  get isLost(): boolean {
    return this.painter.isLost;
  }

  resize(width: number, height: number, ratio: number): void {
    this.field.setBounds({ width, height });
    this.painter.resize(width, height, Math.min(ratio, this.budget.quality.pixelRatio));
  }

  setArea(area: Area): void {
    this.area = area;
    this.field.setArea(area);
  }

  /** The colours and the shine run from the first letter to the last, whichever side it is on. */
  setTargets(
    targets: TextTargets,
    isSameText: boolean,
    { direction }: { direction: TextDirection } = { direction: 'ltr' }
  ): void {
    const isLaunch = this.field.count === 0;
    this.field.setTargets(targets, isSameText);
    const { count, seed, burstIndex } = this.field;
    this.words = new Float32Array(count * 4);

    const edges = (values: Float32Array): { from: number; size: number } => {
      const from = values.reduce((a, b) => Math.min(a, b), Infinity);
      return { from, size: Math.max(1, values.reduce((a, b) => Math.max(a, b), 0) - from) };
    };
    const across = edges(targets.xs);
    const down = edges(targets.ys);
    const fixed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const fromLeft = (targets.xs[i] - across.from) / across.size;
      const x = direction === 'rtl' ? 1 - fromLeft : fromLeft;
      const y = (targets.ys[i] - down.from) / down.size;
      fixed.set([x * 0.7 + y * 0.3, seed[i], targets.isOutline[i], burstIndex[i]], i * 4);
    }
    this.painter.setWords(fixed);
    if (isLaunch) {
      this.shineFrom = this.time + FORMED_AFTER - 0.4;
      this.show.restart(this.time);
    }
  }

  /** Sets off a firework at a point, which also throws the words aside. */
  burst(x: number, y: number): void {
    const colour = FIREWORK_COLOURS[Math.floor(Math.random() * FIREWORK_COLOURS.length)];
    this.fireworks.launch({ x, y, size: FIREWORK_SIZE * this.field.unit, colour });
    this.field.burst(x, y);
  }

  /** Moves everything on and draws it. The result is only there until the browser's next frame. */
  frame({ elapsedMs, pointer, isPointerShown, size }: GlowStep): HTMLCanvasElement {
    const { field, fireworks } = this;
    const seconds = Math.min(elapsedMs, 50) / 1000;
    const before = field.seconds;
    this.time += seconds;
    this.size = size;
    field.step(elapsedMs, pointer);
    if (field.count > 0)
      for (const { x, y, power, index } of field.openingsSince(before)) {
        const flash = FIREWORK_SIZE * field.unit * power;
        fireworks.flash({ x, y, size: flash, colour: FIREWORK_COLOURS[index] });
      }
    const { time, area } = this;
    for (const launch of this.show.step({ time, area, pointer, hasWords: field.count > 0 }))
      fireworks.launch({ ...launch, size: FIREWORK_SIZE * field.unit });
    fireworks.step(seconds);

    this.pointerTrail = this.followPointer(pointer, seconds);
    this.pointer = pointer;
    this.collectLights(isPointerShown);
    return this.draw(seconds);
  }

  /** This moment at another size, without the pointer. */
  drawPicture(scale: number, ratio: number): { canvas: HTMLCanvasElement; restore: () => void } {
    const { width, height } = this.screen;
    const restore = (): void => this.resize(width, height, ratio);
    try {
      this.painter.resize(width, height, scale);
      this.collectLights(false);
      return { canvas: this.draw(0), restore };
    } catch (error) {
      restore();
      throw error;
    }
  }

  dispose(): void {
    this.painter.dispose();
  }

  private get screen(): { width: number; height: number } {
    return this.field.size;
  }

  private draw(seconds: number): HTMLCanvasElement {
    const { x, y, heat, blend, count } = this.field;
    for (let i = 0; i < count; i++) {
      const at = i * 4;
      this.words[at] = x[i];
      this.words[at + 1] = y[i];
      this.words[at + 2] = heat[i];
      this.words[at + 3] = blend[i];
    }
    const shining = (this.time - this.shineFrom) % SHINE.every;
    this.painter.draw({
      words: this.words,
      lights: this.lights,
      lightCount: this.lightCount,
      size: this.size,
      time: this.time,
      shine: shining < 0 ? -1 : -0.3 + (shining / SHINE.takes) * 1.6,
      seconds,
    });
    return this.painter.canvas;
  }

  /** Where the pointer has just been, filled in so a fast one leaves a streak and not dots. */
  private followPointer(pointer: Pointer | null, seconds: number): TrailPoint[] {
    if (!pointer) return [];
    const { x, y } = pointer;
    const last = this.pointer ?? pointer;
    const gap = TRAIL_SPACING * this.field.unit;
    const count = Math.min(TRAIL_POINTS, Math.ceil(Math.hypot(x - last.x, y - last.y) / gap));
    const added = Array.from({ length: count }, (_, i) => {
      const back = i / count;
      return { x: x + (last.x - x) * back, y: y + (last.y - y) * back, age: seconds * back };
    });
    const older = this.pointerTrail
      .map((point) => ({ ...point, age: point.age + seconds }))
      .filter(({ age }) => age < TRAIL_LIFE);
    return [...added, ...older].slice(0, TRAIL_POINTS);
  }

  /** `white` turns that part of the colour to white. */
  private addLight(
    x: number,
    y: number,
    size: number,
    colour: Light,
    strength: number,
    white = 0
  ): void {
    if (this.lightCount >= MAX_LIGHTS) return;
    const at = this.lightCount++ * NUMBERS_PER_LIGHT;
    this.lights[at] = x;
    this.lights[at + 1] = y;
    this.lights[at + 2] = size;
    for (let i = 0; i < 3; i++)
      this.lights[at + 3 + i] = (colour[i] + (1 - colour[i]) * white) * strength;
  }

  private collectLights(isPointerShown: boolean): void {
    const { time, field, fireworks } = this;
    const { width, height } = this.screen;
    const { unit } = field;
    this.lightCount = 0;

    for (const { x, y, seed } of this.dust) {
      const rise = (time * (10 + 20 * seed) * unit) / height;
      const glow = 0.12 * (1 + Math.sin(time * 2 + seed * 40));
      const colour: Light = [1, 0.6 + 0.3 * seed, 0.5];
      this.addLight(
        x * width,
        ((((y - rise) % 1) + 1) % 1) * height,
        (2 + seed * 3) * unit,
        colour,
        glow
      );
    }
    for (const { x, y, age, seed, colour } of fireworks.sparks) {
      const left = (1 - age / SPARK_LIFE) ** 1.6;
      const isCrackling = age > SPARK_LIFE * 0.53 && Math.sin(age * 40 + seed * 90) < 0;
      const strength = left * 4.2 * (isCrackling ? 0.25 : 1);
      this.addLight(x, y, (4.5 + seed * 4) * unit, colour, strength, left * left * 0.4);
    }
    for (const { x, y, size, age, colour } of fireworks.flashes)
      this.addLight(x, y, size * 1.3 * (1 - age), colour, 0.9 * (1 - age / FLASH_LIFE) ** 2);

    const { pointer } = this;
    if (!isPointerShown || !pointer) return;
    for (const { x, y, age } of this.pointerTrail) {
      const left = 1 - age / TRAIL_LIFE;
      this.addLight(x, y, (18 + 42 * left) * unit, WARM, 0.12 * left);
    }
    this.addLight(pointer.x, pointer.y, 190 * unit, [1, 0.35, 0.15], 0.55);
    this.addLight(pointer.x, pointer.y, 46 * unit, [1, 0.9, 0.7], 1.3);
  }
}

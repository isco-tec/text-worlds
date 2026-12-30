import type { TextTargets } from '../../glow/sampleTargets.js';
import { LightPainter } from '../shared/LightPainter.js';
import { Rows } from '../shared/Rows.js';
import { WorldScene, type WorldSize } from '../shared/WorldScene.js';
import type { Letters, Sampling, WorldStep } from '../TextWorld.js';
import { FlightField } from './FlightField.js';
import { SPACE_BACKDROP } from './spaceShader.js';

type Colour = readonly [number, number, number];

interface Passing {
  x: number;
  y: number;
  /** From 1, far ahead, to 0, where we are. */
  depth: number;
  colour: Colour;
}

/** Stars we fly between, on top of the ones in the words. */
const PASSING = 460;
const SPEED = { cruise: 0.035, warp: 2.1 };
/** Stars closer than this have passed. */
const PASSED = 0.035;
const COLOURS: readonly Colour[] = [
  [0.72, 0.84, 1],
  [0.92, 0.95, 1],
  [1, 0.93, 0.8],
  [1, 0.76, 0.52],
  [0.55, 0.72, 1],
];
const pickColour = (seed: number): Colour => COLOURS[Math.floor(seed * COLOURS.length)];

/** Runs the flight: words made of stars at real depths, and jumps from one place to the next. */
export class FlightScene extends WorldScene<LightPainter> {
  readonly field: FlightField;
  readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(2.3, fontSize * 0.0165),
    jitter: 1,
    most: 6000,
  };
  private readonly strokes = new Rows(8, PASSING + 10);
  private readonly passing: Passing[] = Array.from({ length: PASSING }, () => ({
    x: Math.random() * 2 - 1,
    y: Math.random() * 2 - 1,
    depth: PASSED + Math.random(),
    colour: pickColour(Math.random()),
  }));
  private warp = 0;

  static create(size: WorldSize): FlightScene | null {
    const painter = LightPainter.create({ backdrop: SPACE_BACKDROP, backdropScale: 1 });
    return painter && new FlightScene(size, painter);
  }

  private constructor(size: WorldSize, painter: LightPainter) {
    super(size, painter);
    this.field = new FlightField(size);
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    super.setTargets(targets, isSameText, letters);
    this.field.setTargets(targets, isSameText);
    this.painter.setFontSize(letters.fontSize);
    this.strokes.resize(targets.xs.length * 2 + PASSING + 10);
  }

  burst(x: number, y: number): void {
    this.field.leap(x, y);
  }

  protected move(seconds: number, { elapsedMs, pointer }: WorldStep): void {
    this.field.step(elapsedMs, pointer);
    this.warp = this.field.warp;
    const speed = SPEED.cruise + SPEED.warp * this.warp ** 2;
    for (const star of this.passing) {
      star.depth -= speed * seconds;
      if (star.depth > PASSED) continue;
      star.depth += 1;
      star.x = Math.random() * 2 - 1;
      star.y = Math.random() * 2 - 1;
    }
  }

  protected paint(isPointerShown: boolean): HTMLCanvasElement {
    const { field, strokes, time, warp } = this;
    const { width, height } = field.size;
    strokes.clear();
    this.drawPassing();
    this.drawWords();
    if (isPointerShown) this.drawSight();
    return this.painter.draw(strokes, {
      uTime: time,
      uPlace: field.place,
      uWarp: warp,
      uAhead: [field.ahead.x, field.ahead.y],
      uCamera: [field.camera.x / width, -field.camera.y / height],
    });
  }

  private drawPassing(): void {
    const { field, strokes, warp, passing } = this;
    const { width, height } = field.size;
    const middle = {
      x: width / 2 + (field.ahead.x - width / 2) * warp,
      y: height / 2 + (field.ahead.y - height / 2) * warp,
    };
    const wide = Math.max(width, height) * 0.36;
    for (const { x, y, depth, colour } of passing) {
      const aside = 0.35 * (1 - 1 / (depth * 3 + 0.3));
      const [offX, offY] = [field.camera.x * aside, field.camera.y * aside];
      const at = (away: number): readonly [number, number] => [
        middle.x + (x * wide) / away + offX,
        middle.y + (y * wide) / away + offY,
      ];
      const [headX, headY] = at(depth);
      const [tailX, tailY] = at(depth + 0.001 + 0.16 * warp ** 2);
      const seen = Math.min(1, (1 + PASSED - depth) * 3) * (0.35 + 0.65 * (1 - depth));
      const light = seen * (0.9 + warp * 0.9);
      const size = 0.75 + (1 - depth) ** 2 * 1.5;
      const [red, green, blue] = colour;
      const isStreak = warp > 0.02;
      strokes.add(
        tailX,
        tailY,
        headX,
        headY,
        isStreak ? -size * 1.35 : size,
        red * light,
        green * light,
        blue * light
      );
    }
  }

  private drawWords(): void {
    const { field, strokes, time, spacing } = this;
    const { x, y, tailX, tailY, depth, count, brightness, isFormed } = field;
    for (let i = 0; i < count; i++) {
      const seed = (i * 0.618034) % 1;
      const own = (i * 0.754877) % 1;
      const [red, green, blue] = pickColour(own);
      const twinkle = 0.76 + 0.24 * Math.sin(time * (1.2 + seed * 3) + seed * 70);
      const nearness = Math.min(1.5, 1 / depth[i] ** 0.5);
      const isBig = seed > 0.94;
      // Smaller than this, a star on a phone would hardly show.
      const size = Math.max(0.85, spacing * (isBig ? 0.62 : 0.25 + 0.17 * own) * nearness);
      const light = brightness * twinkle * (isBig ? 2.4 : 0.8 + 0.75 * own);
      strokes.add(
        tailX[i],
        tailY[i],
        x[i],
        y[i],
        isFormed ? size : -size * 1.3,
        red * light,
        green * light,
        blue * light
      );
    }
  }

  /** The pointer: the ship's sight. */
  private drawSight(): void {
    const { pointer, strokes, unit } = this;
    if (!pointer) return;
    const { x, y } = pointer;
    const [from, to] = [9 * unit, 19 * unit];
    for (const [toX, toY] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      strokes.add(x + toX * from, y + toY * from, x + toX * to, y + toY * to, 1.3, 0.5, 1.1, 1.4);
    strokes.add(x, y, x, y, 2.2, 1.6, 2, 2.2);
  }
}

import type { TextTargets } from '../../glow/sampleTargets.js';
import { DustField, findDustTimes } from '../shared/DustField.js';
import { LightPainter } from '../shared/LightPainter.js';
import { Rows } from '../shared/Rows.js';
import { buildWeb } from '../shared/Web.js';
import { WorldScene, type WorldSize } from '../shared/WorldScene.js';
import type { Letters, Sampling, WorldStep } from '../TextWorld.js';
import { Nerves } from './Nerves.js';
import { TISSUE_BACKDROP } from './tissueShader.js';

type Colour = readonly [number, number, number];
type Place = readonly [number, number];
const VIOLET: Colour = [0.42, 0.16, 1];
const PINK: Colour = [1, 0.2, 0.62];
const CYAN: Colour = [0.25, 0.85, 1];
const WHITE: Colour = [0.9, 0.97, 1];
/** Straight pieces in a bent strand, and in a longer one from letter to letter. */
const PIECES = { strand: 5, bridge: 14 };
const BRANCHES = 4;
const MOST_LOOSE = 900;
/** How far the finger's sparks reach, for each pixel of the letters' size. */
const TOUCH_REACH = 0.55;
const SPARK_PIECES = 7;
/** Times a second a spark takes a new path. */
const SPARK_CHANGES = 22;

const blend = (a: Colour, b: Colour, part: number): Colour => [
  a[0] + (b[0] - a[0]) * part,
  a[1] + (b[1] - a[1]) * part,
  a[2] + (b[2] - a[2]) * part,
];

/** Runs the living web: cells in the shape of words, and the signals that run between them. */
export class NetworkScene extends WorldScene<LightPainter> {
  readonly field: DustField;
  readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(2.6, fontSize * 0.021),
    jitter: 1,
    most: 4200,
  };
  private readonly nerves = new Nerves();
  private readonly strokes = new Rows(8, MOST_LOOSE);
  private dustTimes: Float32Array = new Float32Array();

  static create(size: WorldSize): NetworkScene | null {
    const painter = LightPainter.create({
      backdrop: TISSUE_BACKDROP,
      backdropScale: 2,
      mix: 'brightest',
    });
    return painter && new NetworkScene(size, painter);
  }

  private constructor(size: WorldSize, painter: LightPainter) {
    super(size, painter);
    this.field = new DustField(size);
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    super.setTargets(targets, isSameText, letters);
    const isFirst = this.field.count === 0;
    const { fontSize, spacing, direction } = letters;
    const { xs, ys } = targets;
    this.field.setTargets(targets);
    this.painter.setFontSize(fontSize);
    const web = buildWeb({
      xs,
      ys,
      spacing,
      apart: fontSize * 0.085,
      speed: 900 * this.unit,
      across: 0,
      isRightToLeft: direction === 'rtl',
      isJoined: true,
    });
    this.nerves.setWeb(web, isSameText, this.unit);
    this.dustTimes = isFirst ? findDustTimes(targets, web.nodes) : new Float32Array(xs.length);
    const pieces = web.links.length * PIECES.strand + web.nodes.length * (BRANCHES + 2);
    this.strokes.resize(xs.length + pieces + MOST_LOOSE);
  }

  burst(x: number, y: number): void {
    this.nerves.wake(x, y);
  }

  protected move(seconds: number, { elapsedMs, pointer }: WorldStep): void {
    this.field.step(elapsedMs, null);
    this.nerves.step(seconds, pointer, this.fontSize * TOUCH_REACH);
    this.field.isFormed = this.nerves.isFormed;
  }

  protected paint(isPointerShown: boolean): HTMLCanvasElement {
    this.strokes.clear();
    this.drawDust();
    this.drawStrands();
    this.drawCells();
    this.drawSignals();
    if (isPointerShown) this.drawTouch();
    return this.painter.draw(this.strokes, { uTime: this.time, uSurge: this.nerves.surge });
  }

  private line(
    [x1, y1]: Place,
    [x2, y2]: Place,
    radius: number,
    colour: Colour,
    light: number
  ): void {
    const [red, green, blue] = colour;
    this.strokes.add(x1, y1, x2, y2, radius, red * light, green * light, blue * light);
  }

  /** Thin tissue that fills the letters, so they read even where no signal passes. */
  private drawDust(): void {
    const { field, dustTimes, nerves, spacing } = this;
    const { x, y, count } = field;
    for (let i = 0; i < count; i++) {
      const shown = Math.min(1, Math.max(0, (nerves.time - dustTimes[i]) * 2));
      if (shown === 0) continue;
      const seed = (i * 0.618034) % 1;
      const place: Place = [x[i], y[i]];
      const light = shown * (0.34 + 0.3 * seed + 0.3 * nerves.surge);
      this.line(place, place, spacing * (1.1 + seed * 0.7), seed > 0.5 ? VIOLET : PINK, light);
    }
  }

  /** A place on a strand. It sways a little, like something in water. */
  private placeOn(index: number, at: number): Place {
    const { strands, cells, time } = this.nerves;
    const { from, to, bend, bornAt } = strands[index];
    const [a, b] = [cells[from], cells[to]];
    const [wayX, wayY] = [b.x - a.x, b.y - a.y];
    const sway = (bend + 0.05 * Math.sin(time * 1.1 + bornAt * 40)) * 2 * at * (1 - at);
    return [a.x + wayX * at - wayY * sway, a.y + wayY * at + wayX * sway];
  }

  private drawStrands(): void {
    const { nerves, unit } = this;
    nerves.strands.forEach(({ bornAt, grows, glow, isBridge }, index) => {
      const grown = Math.min(1, (nerves.time - bornAt) / Math.max(0.01, grows));
      if (grown <= 0) return;
      const pieces = isBridge ? PIECES.bridge : PIECES.strand;
      const colour = blend(isBridge ? PINK : VIOLET, CYAN, Math.min(1, glow));
      for (let i = 0; i < pieces; i++) {
        const from = (i / pieces) * grown;
        const to = ((i + 1) / pieces) * grown;
        // Thicker where it leaves a cell.
        const thick = 2.3 + 2.8 * Math.abs((from + to) / 2 - 0.5) ** 1.5 * 2.6;
        const width = (isBridge ? 0.8 : 1) * thick * unit;
        this.line(
          this.placeOn(index, from),
          this.placeOn(index, to),
          width,
          colour,
          1 + glow * 0.9
        );
      }
      if (grown < 1) {
        const tip = this.placeOn(index, grown);
        this.line(tip, tip, 5 * unit, WHITE, 1.8);
      }
    });
  }

  private drawCells(): void {
    const { nerves, unit, time, fontSize } = this;
    for (const { x, y, bornAt, seed, charge } of nerves.cells) {
      const age = nerves.time - bornAt;
      if (age < 0) continue;
      const grown = 1 - Math.max(0, 1 - age * 2.2) ** 3;
      const beat = 0.85 + 0.15 * Math.sin(time * 2.2 + seed * 40);
      const place: Place = [x, y];
      const colour = blend(PINK, CYAN, Math.min(1, charge * 1.1));
      for (let i = 0; i < BRANCHES; i++) {
        const turn = seed * 40 + (i / BRANCHES) * Math.PI * 2 + 0.16 * Math.sin(time + i * 2);
        const reach = fontSize * 0.036 * (0.6 + ((seed * 13 + i * 0.37) % 1)) * grown;
        const tip: Place = [x + Math.cos(turn) * reach, y + Math.sin(turn) * reach];
        this.line(tip, place, -1.7 * unit, colour, 0.55 + charge);
      }
      this.line(
        place,
        place,
        (6.4 + 2.6 * seed) * unit * grown * beat,
        colour,
        0.75 + charge * 1.6
      );
      this.line(place, place, 2.7 * unit * grown, WHITE, 0.75 + charge * 3);
    }
  }

  private drawSignals(): void {
    const { nerves, unit } = this;
    for (const { link, isForward, at, power } of nerves.signals) {
      const place = (part: number): Place =>
        this.placeOn(link, isForward ? Math.max(0, part) : 1 - Math.max(0, part));
      const size = 2.6 + 1.6 * power;
      this.line(place(at - 0.32), place(at), -size * unit, CYAN, 2.2);
      this.line(place(at), place(at), size * unit, WHITE, 3);
    }
  }

  /** Sparks between the finger and the cells around it. */
  private drawTouch(): void {
    const { pointer, nerves, unit, fontSize, time } = this;
    if (!pointer) return;
    const { x, y } = pointer;
    this.line([x, y], [x, y], 11 * unit, CYAN, 0.7);
    this.line([x, y], [x, y], 4.5 * unit, WHITE, 3);
    const moment = Math.floor(time * SPARK_CHANGES);
    for (const i of nerves.nearest(x, y, 5, fontSize * TOUCH_REACH)) {
      const cell = nerves.cells[i];
      const [wayX, wayY] = [cell.x - x, cell.y - y];
      const near = 1 - Math.hypot(wayX, wayY) / (fontSize * TOUCH_REACH);
      let last: Place = [x, y];
      for (let piece = 1; piece <= SPARK_PIECES; piece++) {
        const at = piece / SPARK_PIECES;
        const luck = Math.sin((moment * 7 + i * 13 + piece * 31) * 12.9898) * 43758.5453;
        const off = (luck - Math.floor(luck) - 0.5) * 0.34 * Math.sin(Math.PI * at);
        const next: Place = [x + wayX * at - wayY * off, y + wayY * at + wayX * off];
        this.line(last, next, 1.5 * unit, blend(WHITE, CYAN, at), 0.6 + near * 1.5);
        last = next;
      }
    }
  }
}

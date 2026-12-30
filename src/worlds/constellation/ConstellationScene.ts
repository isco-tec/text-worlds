import type { TextTargets } from '../../glow/sampleTargets.js';
import { DustField, findDustTimes } from '../shared/DustField.js';
import { LightPainter } from '../shared/LightPainter.js';
import { Rows } from '../shared/Rows.js';
import { buildWeb } from '../shared/Web.js';
import { WorldScene, type WorldSize } from '../shared/WorldScene.js';
import type { Letters, Sampling, WorldStep } from '../TextWorld.js';
import { MAP_BACKDROP } from './mapShader.js';
import { METEOR_LIFE, NEW_STAR, StarMap } from './StarMap.js';

type Colour = readonly [number, number, number];
const GOLD: Colour = [1, 0.7, 0.32];
const WHITE: Colour = [1, 0.95, 0.86];
const BLUE: Colour = [0.55, 0.75, 1];
const MOST_LOOSE = 2600;
/** Seconds a star flares when it is born. */
const FLARE = 0.7;

/** Runs the star map: stars that appear one by one, and the lines that turn them into words. */
export class ConstellationScene extends WorldScene<LightPainter> {
  readonly field: DustField;
  readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(2.6, fontSize * 0.021),
    jitter: 1,
    most: 4200,
  };
  private readonly map = new StarMap();
  private readonly strokes = new Rows(8, MOST_LOOSE);
  private dustTimes: Float32Array = new Float32Array();
  private lamp: readonly [number, number] = [0, 0];

  static create(size: WorldSize): ConstellationScene | null {
    const painter = LightPainter.create({ backdrop: MAP_BACKDROP, backdropScale: 'sharp' });
    return painter && new ConstellationScene(size, painter);
  }

  private constructor(size: WorldSize, painter: LightPainter) {
    super(size, painter);
    this.field = new DustField(size);
    this.lamp = [size.width * 0.5, size.height * 0.4];
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    super.setTargets(targets, isSameText, letters);
    const isFirst = this.field.count === 0;
    const { fontSize, spacing, direction } = letters;
    this.field.setTargets(targets);
    this.painter.setFontSize(fontSize);
    const { xs, ys } = targets;
    const web = buildWeb({
      xs,
      ys,
      spacing,
      apart: fontSize * 0.095,
      speed: 420 * this.unit,
      across: 1.6,
      isRightToLeft: direction === 'rtl',
    });
    this.map.setWeb(web, isSameText, fontSize, this.unit);
    // Dust from the words before is already there, and only moves.
    this.dustTimes = isFirst ? findDustTimes(targets, web.nodes) : new Float32Array(xs.length);
    this.strokes.resize(xs.length + web.links.length * 2 + web.nodes.length * 4 + MOST_LOOSE);
  }

  burst(x: number, y: number): void {
    this.map.light(x, y);
  }

  protected move(seconds: number, { elapsedMs, pointer }: WorldStep): void {
    const { field, map } = this;
    field.step(elapsedMs, null);
    map.step(seconds, pointer, field.size);
    field.isFormed = map.isFormed;
    const { width, height } = field.size;
    const goal = pointer ?? {
      x: width * (0.5 + 0.34 * Math.sin(this.time * 0.17)),
      y: height * (0.45 + 0.3 * Math.cos(this.time * 0.13)),
    };
    const ease = Math.min(1, seconds * 2.5);
    this.lamp = [
      this.lamp[0] + (goal.x - this.lamp[0]) * ease,
      this.lamp[1] + (goal.y - this.lamp[1]) * ease,
    ];
  }

  protected paint(isPointerShown: boolean): HTMLCanvasElement {
    this.strokes.clear();
    this.drawDust();
    this.drawLinks();
    this.drawStars();
    this.drawNewStars();
    this.drawMeteors();
    if (isPointerShown) this.drawCompass();
    return this.painter.draw(this.strokes, { uTime: this.time, uLamp: this.lamp });
  }

  private line(
    [x1, y1, x2, y2]: readonly [number, number, number, number],
    radius: number,
    [red, green, blue]: Colour,
    light: number
  ): void {
    this.strokes.add(x1, y1, x2, y2, radius, red * light, green * light, blue * light);
  }

  private drawDust(): void {
    const { field, dustTimes, map, time } = this;
    const { x, y, count } = field;
    for (let i = 0; i < count; i++) {
      const shown = Math.min(1, Math.max(0, (map.time - dustTimes[i]) * 1.6));
      if (shown === 0) continue;
      const seed = (i * 0.618034) % 1;
      const twinkle = 0.55 + 0.45 * Math.sin(time * (1 + seed * 3) + seed * 60);
      const light = shown * (0.34 + 1.3 * seed ** 4) * twinkle;
      this.line([x[i], y[i], x[i], y[i]], 0.9 + seed * 0.7, seed > 0.6 ? BLUE : WHITE, light);
    }
  }

  private drawLinks(): void {
    const { map, unit } = this;
    for (const { from, to, bornAt, grows } of map.links) {
      const grown = Math.min(1, (map.time - bornAt) / Math.max(0.01, grows));
      if (grown <= 0) continue;
      const [a, b] = [map.stars[from], map.stars[to]];
      const [ax, ay] = [a.x + a.offX, a.y + a.offY];
      const [wayX, wayY] = [(b.x + b.offX - ax) * grown, (b.y + b.offY - ay) * grown];
      // As on a real map, a line stops just short of its stars.
      const gap = Math.min(0.3, (6 * unit) / Math.max(1, Math.hypot(wayX, wayY)));
      const ends = [ax + wayX * gap, ay + wayY * gap, ax + wayX * (1 - gap), ay + wayY * (1 - gap)];
      const energy = map.energyAt((ends[0] + ends[2]) / 2, (ends[1] + ends[3]) / 2);
      const [x1, y1, x2, y2] = ends;
      this.line([x1, y1, x2, y2], 1.15 + 0.5 * unit + energy, GOLD, 0.85 + energy * 2.2);
      if (grown < 1) this.line([x2, y2, x2, y2], 5 * unit, WHITE, 2.6);
    }
  }

  private drawStars(): void {
    const { map, time } = this;
    for (const { x, y, offX, offY, bornAt, seed } of map.stars) {
      const age = map.time - bornAt;
      if (age < 0) continue;
      const flare = Math.max(0, 1 - age / FLARE) ** 2;
      const twinkle = 0.82 + 0.18 * Math.sin(time * (1.4 + seed * 2.6) + seed * 40);
      const size = (0.62 + 0.75 * seed * seed) * twinkle + flare * 1.7 + map.energyAt(x, y) * 0.9;
      this.star(x + offX, y + offY, size, seed > 0.72 ? BLUE : WHITE);
    }
  }

  /** A bright dot with four thin rays, as engravers draw them. */
  private star(x: number, y: number, size: number, colour: Colour): void {
    const { unit } = this;
    const ray = 15 * unit * size;
    this.line([x, y, x, y], (2.4 + 2.2 * size) * unit, colour, 2.4);
    if (size < 0.7) return;
    this.line([x - ray, y, x + ray, y], 0.9 * unit, colour, 0.8);
    this.line([x, y - ray, x, y + ray], 0.9 * unit, colour, 0.8);
  }

  private drawNewStars(): void {
    const { map } = this;
    for (const { x, y, age, ties } of map.newStars) {
      const left = Math.min(1, (NEW_STAR.life - age) / NEW_STAR.fade);
      const flare = Math.max(0, 1 - age / 0.9) ** 2;
      const grown = Math.min(1, age / NEW_STAR.tieTime);
      for (const i of ties) {
        const star = map.stars[i];
        if (!star) continue;
        const [toX, toY] = [star.x + star.offX, star.y + star.offY];
        this.line([x, y, x + (toX - x) * grown, y + (toY - y) * grown], 1.6, GOLD, 0.8 * left);
      }
      this.star(x, y, (1.25 + flare * 2.8) * left, WHITE);
      this.circle(x, y, 90 * this.unit * (1 - (1 - Math.min(1, age)) ** 3), Math.max(0, 1 - age));
    }
  }

  private circle(x: number, y: number, radius: number, light: number, pieces = 28): void {
    if (light <= 0.01 || radius < 1) return;
    const at = (i: number): readonly [number, number] => {
      const turn = (i / pieces) * Math.PI * 2;
      return [x + Math.cos(turn) * radius, y + Math.sin(turn) * radius];
    };
    for (let i = 0; i < pieces; i++) this.line([...at(i), ...at(i + 1)], 1.2, GOLD, light);
  }

  private drawMeteors(): void {
    for (const { x, y, vx, vy, age } of this.map.meteors) {
      const light = Math.sin(Math.min(1, age / METEOR_LIFE) * Math.PI) * 1.8;
      const tail = 0.17;
      this.line([x - vx * tail, y - vy * tail, x, y], -2.4 * this.unit, WHITE, light);
    }
  }

  /** The pointer: a pair of rings, tied with dashes to the stars it could join. */
  private drawCompass(): void {
    const { pointer, map, unit, fontSize } = this;
    if (!pointer) return;
    const { x, y } = pointer;
    this.circle(x, y, 13 * unit + 3, 0.95, 20);
    this.line([x, y, x, y], 2.6, WHITE, 2);
    for (const { i, far } of map.nearest(x, y, 3, fontSize * 0.75)) {
      const { x: starX, y: starY, offX, offY } = map.stars[i];
      const [wayX, wayY] = [(starX + offX - x) / far, (starY + offY - y) / far];
      const light = 0.75 * (1 - far / (fontSize * 0.75));
      for (let at = 18 * unit + 4; at + 5 < far; at += 11)
        this.line(
          [x + wayX * at, y + wayY * at, x + wayX * (at + 5), y + wayY * (at + 5)],
          1,
          GOLD,
          light
        );
    }
  }
}

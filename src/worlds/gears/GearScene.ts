import { makeRandom } from '../shared/branches.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { layTiles } from '../shared/layTiles.js';
import { PIECE_VERTEX, Pieces } from '../shared/Pieces.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { GEAR_FRAGMENT, GEAR_VERTEX, MACHINE_FRAGMENT, SPARK_FRAGMENT } from './gearShaders.js';
import { buildTrain, type Gear } from './gearTrain.js';

const MOST_GEARS = 700;
const DROP = { first: 0.3, lasts: 2, each: 0.4 };
/** How fast teeth pass by: calm, and after a tap. */
const PACE = { calm: 3.2, wild: 62 };
const WIND_DOWN = 0.55;

/** Brass gears that drive each other inside the letters. A tap makes the machine run wild. */
export class GearScene extends InkScene {
  protected readonly introSeconds = DROP.first + DROP.lasts + DROP.each;
  private gears: readonly Gear[] = [];
  private bornAt = 0;
  private readonly rows = new Rows<8>(8, MOST_GEARS);
  private readonly sparks = new Pieces({ most: 300, gravity: 900, air: 0.8 });
  /** Teeth that have passed by, and how wild the machine is, from 0 to 1. */
  private turned = 0;
  private wild = 0;

  static create(size: WorldSize): GearScene | null {
    const painter = Easel.create({
      covers: { machine: MACHINE_FRAGMENT },
      crowds: {
        gears: { vertex: GEAR_VERTEX, fragment: GEAR_FRAGMENT },
        sparks: { vertex: PIECE_VERTEX, fragment: SPARK_FRAGMENT },
      },
    });
    return painter && new GearScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink) return;
    const { fontSize } = this;
    const tiles = layTiles(this.ink, fontSize * 0.03, 4000);
    this.gears = buildTrain(tiles, {
      tooth: Math.max(1.6, fontSize * 0.0155),
      room: fontSize * 0.074,
      random: makeRandom(0.77),
      readAt: (x, y) => this.readAt(x, y),
    }).slice(0, MOST_GEARS);
    this.bornAt = isNew ? 0 : this.age - DROP.first - DROP.lasts * 0.6;
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.wild = 1;
    this.sparkle(x, y, 40);
  }

  private sparkle(x: number, y: number, count: number): void {
    const { unit } = this;
    this.sparks.throw({
      x,
      y,
      count,
      speed: 620 * unit,
      lift: 180 * unit,
      size: [2 * unit, 5 * unit],
      lasts: [0.3, 0.9],
    });
  }

  protected advance(seconds: number): void {
    const { gears, rows, age, sparks, hand } = this;
    this.wild *= Math.exp(-WIND_DOWN * seconds);
    const stirred = Math.min(1, Math.hypot(hand.vx, hand.vy) / 1400) * hand.presence;
    this.wild = Math.max(this.wild, stirred * 0.4);
    const started = Math.min(1, Math.max(0, (age - DROP.first - DROP.lasts) / 0.9));
    this.turned += (PACE.calm + PACE.wild * this.wild ** 1.5) * started * seconds;
    rows.clear();
    gears.forEach(({ x, y, size, teeth, hand: side, start, seed, order }) => {
      const fallen = (age - this.bornAt - DROP.first - order * DROP.lasts) / DROP.each;
      if (fallen <= 0) return;
      const part = Math.min(1, fallen);
      const turned = start + (side * this.turned) / teeth;
      rows.add(x, y, size, turned, teeth, seed, part * part);
    });
    if (gears.length > 0 && Math.random() < this.wild * seconds * 60) {
      const { x, y, size } = gears[Math.floor(Math.random() * gears.length)];
      this.sparkle(x + size, y, 4);
    }
    sparks.step(seconds, this.field.size.height);
  }

  protected override dials(): Dials {
    return { ...super.dials(), uTurned: this.turned, uSpeed: this.wild };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, sparks } = this;
    painter.cover('machine');
    painter.quads('gears', rows, { mix: 'over', isOnTop: true, dials: { uShadow: 1 } });
    painter.quads('gears', rows, {
      mix: 'over',
      isOnTop: true,
      isSent: true,
      dials: { uShadow: 0 },
    });
    painter.quads('sparks', sparks.rows, { isOnTop: true });
    return painter.canvas;
  }
}

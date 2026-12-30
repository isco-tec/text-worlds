import { makeRandom } from '../shared/branches.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { layTiles } from '../shared/layTiles.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import {
  LINEN_FRAGMENT,
  NEEDLE_FRAGMENT,
  STITCH_FRAGMENT,
  STITCH_VERTEX,
} from './threadShaders.js';
import { sewFlowers, sewLetters, type Stitch } from './stitches.js';

interface Sewn extends Stitch {
  sewnAt: number;
  /** When the finger pulled it out. */
  pulledAt: number;
}

const MOST_STITCHES = 4200;
const SEW = { first: 0.5, lasts: 3.6 };
/** How square the frame may get. */
const MOST_SQUARE = 7;
const STITCH_SECONDS = 0.16;
/** How long a stitch hangs loose, and how long it takes to be sewn again. */
const LOOSE = { hangs: 1.1, each: 0.0035 };

/** Words sewn with shiny thread in a hoop. The finger pulls it out, and the needle sews it again. */
export class ThreadScene extends InkScene {
  protected readonly introSeconds = SEW.first + SEW.lasts + 0.3;
  private stitches: Sewn[] = [];
  private flowers: readonly Stitch[] = [];
  private flowersFor = '';
  private readonly rows = new Rows<8>(8, MOST_STITCHES);
  private readonly needle = new Rows<8>(8, 1);

  static create(size: WorldSize): ThreadScene | null {
    const painter = Easel.create({
      covers: { linen: LINEN_FRAGMENT },
      crowds: {
        stitches: { vertex: STITCH_VERTEX, fragment: STITCH_FRAGMENT },
        needle: { vertex: STITCH_VERTEX, fragment: NEEDLE_FRAGMENT },
      },
    });
    return painter && new ThreadScene(size, painter);
  }

  /** Middle x and y, half the width and half the height. */
  private get hoop(): [number, number, number, number] {
    const { left, top, width, height } = this.area;
    const size = this.field.size;
    const { span, fontSize } = this;
    const wide = Math.min(size.width * 0.48, Math.max(width * 0.5, span.wide + fontSize * 0.55));
    const high = Math.min(size.height * 0.45, Math.max(height * 0.6, wide * 0.55));
    return [left + width / 2, Math.min(top + height / 2, size.height - high - 8), wide, high];
  }

  /** A round hoop for short words. Long ones get a frame with corners, so that they fit. */
  private get square(): number {
    const [, , wide, high] = this.hoop;
    const { span, fontSize } = this;
    const [x, y] = [(span.wide + fontSize * 0.2) / wide, (span.high + fontSize * 0.2) / high];
    let square = 2;
    while (square < MOST_SQUARE && x ** square + y ** square > 0.8) square += 0.5;
    return square;
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink) return;
    const { fontSize, age } = this;
    const joints = layTiles(this.ink, fontSize * 0.036, MOST_STITCHES);
    const sewn = sewLetters(joints, {
      fontSize,
      most: MOST_STITCHES,
      depthAt: (x, y) => this.depthAt(x, y),
      letterAt: (x, y) => Math.round(this.letterAt(x, y)),
    });
    const { first, lasts } = isNew ? SEW : { first: 0, lasts: 1.2 };
    this.stitches = sewn.map((stitch, i) => ({
      ...stitch,
      sewnAt: age + first + (i / sewn.length) * lasts,
      pulledAt: -1000,
    }));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.pull(x, y, this.fontSize * 0.4);
  }

  private pull(x: number, y: number, reach: number): void {
    const { age } = this;
    let next = 0;
    this.stitches = this.stitches.map((stitch) => {
      const far = Math.hypot((stitch.x0 + stitch.x1) / 2 - x, (stitch.y0 + stitch.y1) / 2 - y);
      if (far > reach || age < stitch.sewnAt + STITCH_SECONDS) return stitch;
      next += 1;
      return { ...stitch, pulledAt: age, sewnAt: age + LOOSE.hangs + next * LOOSE.each };
    });
  }

  protected advance(): void {
    const { hand, rows, needle, age, unit } = this;
    const speed = Math.hypot(hand.vx, hand.vy);
    if (hand.presence > 0.5 && speed > 160) this.pull(hand.x, hand.y, this.fontSize * 0.1);
    this.plantFlowers();
    rows.clear();
    needle.clear();
    this.flowers.forEach(({ x0, y0, x1, y1, dye, seed, wide }) =>
      rows.add(x0, y0, x1, y1, dye, seed, wide)
    );
    let latest: Sewn | null = null;
    this.stitches.forEach((stitch) => {
      if (age < stitch.sewnAt) this.hangLoose(stitch);
      else {
        const part = Math.min(1, (age - stitch.sewnAt) / STITCH_SECONDS);
        const { x0, y0, x1, y1, dye, seed, wide } = stitch;
        rows.add(x0, y0, x0 + (x1 - x0) * part, y0 + (y1 - y0) * part, dye, seed, wide);
        if (part < 1 && (!latest || stitch.sewnAt > latest.sewnAt)) latest = stitch;
      }
    });
    if (latest) this.sew(latest, unit);
  }

  /** A pulled stitch curls away from the cloth and falls off. */
  private hangLoose({ x0, y0, x1, y1, dye, seed, wide, pulledAt }: Sewn): void {
    const since = this.age - pulledAt;
    if (since > LOOSE.hangs) return;
    const part = since / LOOSE.hangs;
    const lift = Math.sin(part * 2.6) * this.fontSize * 0.1 * (0.5 + seed);
    const turn = (seed - 0.5) * 6 * part;
    const [mx, my] = [
      (x0 + x1) / 2 + (seed - 0.5) * lift * 2.4,
      (y0 + y1) / 2 - lift + part * part * 150 * this.unit,
    ];
    const [hx, hy] = [((x1 - x0) / 2) * (1 - part * 0.4), ((y1 - y0) / 2) * (1 - part * 0.4)];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    this.rows.add(
      mx - hx * c + hy * s,
      my - hx * s - hy * c,
      mx + hx * c - hy * s,
      my + hx * s + hy * c,
      dye,
      seed,
      wide * (1 - part ** 4),
      1
    );
  }

  private sew({ x1, y1, sewnAt }: Sewn, unit: number): void {
    const beat = Math.sin(((this.age - sewnAt) / STITCH_SECONDS) * Math.PI);
    const [x, y] = [x1 - 3 * unit, y1 - 2 * unit - beat * 9 * unit];
    this.needle.add(x + 62 * unit, y - 78 * unit, x, y, 0, 0, 3.1 * unit);
  }

  private plantFlowers(): void {
    const { hoop, square } = this;
    const key = [...hoop, square * 10].map(Math.round).join();
    if (key === this.flowersFor) return;
    this.flowersFor = key;
    this.flowers = sewFlowers(
      hoop,
      square,
      this.unit,
      makeRandom(0.31),
      (x, y) => this.depthAt(x, y) > -this.fontSize * 0.2
    );
  }

  protected override dials(): Dials {
    return { ...super.dials(), uHoop: new Float32Array(this.hoop), uSquare: this.square };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, needle } = this;
    painter.cover('linen');
    painter.quads('stitches', rows, { mix: 'over', isOnTop: true, dials: { uShadow: 1 } });
    painter.quads('stitches', rows, {
      mix: 'over',
      isOnTop: true,
      isSent: true,
      dials: { uShadow: 0 },
    });
    if (needle.count === 0) return painter.canvas;
    painter.quads('needle', needle, { mix: 'over', isOnTop: true, dials: { uShadow: 1 } });
    painter.quads('needle', needle, { mix: 'over', isOnTop: true, dials: { uShadow: 0 } });
    return painter.canvas;
  }
}

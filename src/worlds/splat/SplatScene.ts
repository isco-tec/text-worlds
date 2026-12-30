import { sound } from '../../sound/index.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { layTiles } from '../shared/layTiles.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { BALL_FRAGMENT, BALL_VERTEX, HITS, PAINT_FRAGMENT, WALL_FRAGMENT } from './splatShaders.js';

type Colour = readonly [number, number, number];

interface Ball {
  x: number;
  y: number;
  /** Below 0 for one that paints outside of the words too. */
  size: number;
  colour: Colour;
  seed: number;
  /** Seconds until it hits. */
  left: number;
}

const COLOURS: readonly Colour[] = [
  [0.96, 0.09, 0.26],
  [0.02, 0.42, 0.95],
  [1.0, 0.7, 0.02],
  [0.05, 0.68, 0.36],
  [0.56, 0.12, 0.86],
];
const CELL = 2;
const FLIGHT = 0.34;
const THROW = { first: 0.35, lasts: 2.2, most: 64 };
const MOST_BALLS = 90;
/** After this many seconds the words are painted again. */
const REPAINT = { after: 2.1, balls: 7 };

/** Paint thrown at a white wall. It is thick, it shines, and it runs. */
export class SplatScene extends InkScene {
  protected readonly introSeconds = THROW.first + THROW.lasts + FLIGHT;
  private balls: readonly Ball[] = [];
  private places: ReadonlyArray<{ x: number; y: number }> = [];
  private readonly rows = new Rows<8>(8, MOST_BALLS * 2);
  private landed: readonly Ball[] = [];
  private step = 0;
  private next = 0;
  /** Seconds since a tap, or since the words changed. */
  private sinceTap = 100;

  static create(size: WorldSize): SplatScene | null {
    const painter = Easel.create({
      targets: { paint: { scale: CELL, isPair: true } },
      covers: { paint: PAINT_FRAGMENT, wall: WALL_FRAGMENT },
      crowds: { balls: { vertex: BALL_VERTEX, fragment: BALL_FRAGMENT } },
    });
    return painter && new SplatScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink) return;
    const { fontSize } = this;
    const tiles = layTiles(this.ink, fontSize * 0.1, 1500);
    const every = Math.max(2, Math.ceil(tiles.length / THROW.most));
    this.places = tiles.filter((_, i) => i % every === 0);
    if (!isNew) return;
    this.painter.wipe('paint');
    this.balls = this.places.map(({ x, y }): Ball => {
      const left = THROW.first + this.readAt(x, y) * THROW.lasts + Math.random() * 0.15;
      return this.wordBall(x, y, left, fontSize * 0.11 * Math.sqrt(every));
    });
  }

  private wordBall(x: number, y: number, left: number, size: number): Ball {
    const colour = COLOURS[Math.round(this.letterAt(x, y)) % COLOURS.length];
    return { x, y, size, colour, seed: Math.random(), left };
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const under = Math.round(this.letterAt(x, y));
    this.next += 1;
    const colour = COLOURS[(under + 1 + (this.next % 4)) % COLOURS.length];
    const size = -this.fontSize * (0.3 + Math.random() * 0.1);
    const again = this.places
      .filter((place) => Math.hypot(place.x - x, place.y - y) < this.fontSize * 0.5)
      .slice(0, REPAINT.balls * 2)
      .map((place, i) =>
        this.wordBall(place.x, place.y, REPAINT.after + i * 0.13, this.fontSize * 0.2)
      );
    this.balls = [
      ...this.balls,
      { x, y, size, colour, seed: Math.random(), left: FLIGHT },
      ...again,
    ].slice(-MOST_BALLS);
    this.sinceTap = 0;
  }

  protected advance(seconds: number): void {
    this.step = seconds;
    this.sinceTap += seconds;
    const flown = this.balls.map((ball) => ({ ...ball, left: ball.left - seconds }));
    this.landed = flown.filter(({ left }) => left <= 0).slice(0, HITS);
    this.balls = flown.filter((ball) => !this.landed.includes(ball));
    this.landed.forEach(({ x, size }) => {
      const side = (x / this.field.size.width) * 2 - 1;
      sound.note({ step: size < 0 ? 0 : 5, strength: size < 0 ? 0.7 : 0.2, side });
    });
    this.rows.clear();
    this.balls.filter(({ left }) => left < FLIGHT).forEach((ball) => this.addBall(ball));
  }

  /** It comes from where we stand: big at first, then small at the wall. */
  private addBall({ x, y, size, colour, left, seed }: Ball): void {
    const { width, height } = this.field.size;
    const far = Math.max(0, left / FLIGHT);
    const near = far * far;
    const ball = Math.abs(size) * (0.3 + near * 1.6);
    const fromX = width * (0.3 + 0.4 * seed);
    const spotX = x + (fromX - x) * near * 0.8;
    const spotY = y + (height * 1.15 - y) * near * 0.8 - Math.sin(far * Math.PI) * height * 0.08;
    this.rows.add(x + near * 60, y + near * 90, ball * (1 + far), 0, 0, 0, 0, -0.3 * (1 - far));
    this.rows.add(spotX, spotY, ball, 0, ...colour, 1);
  }

  protected override stir(): void {
    if (this.step <= 0) return;
    const uHits = new Float32Array(HITS * 4);
    const uTints = new Float32Array(HITS * 4);
    this.landed.forEach(({ x, y, size, seed, colour }, i) => {
      uHits.set([x, y, size, seed], i * 4);
      uTints.set(colour, i * 4);
    });
    const isThrown = this.age > this.introSeconds + 0.2;
    const uMend = isThrown && this.sinceTap > REPAINT.after + 1.4 ? 1 : 0;
    const dials: Dials = { uHits, uTints, uMend, uStep: Math.min(0.03, this.step) };
    this.painter.cover('paint', { to: 'paint', from: { uPaint: 'paint' }, dials });
  }

  protected override dials(): Dials {
    return {
      ...super.dials(),
      uCell: CELL,
      uColours: new Float32Array(COLOURS.flatMap((colour) => [...colour, 1])),
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.cover('wall', { from: { uPaint: 'paint' } });
    painter.quads('balls', rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

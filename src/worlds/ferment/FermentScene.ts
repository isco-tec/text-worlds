import type { TextTargets } from '../../glow/sampleTargets.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { FIZZ_FRAGMENT, FIZZ_VERTEX, JAR_FRAGMENT } from './fermentShaders.js';

interface Bubble {
  x: number;
  y: number;
  size: number;
  seed: number;
  /** Seconds that it still sticks to the dough. */
  holds: number;
}

const MOST_BUBBLES = 620;
/** New bubbles for each second. */
const FIZZ = { calm: 34, wild: 620 };
const BRINE_TOP = 0.13;
const RISE = 150;

/** Words of dough in a jar that ferments. A tap lets the gas out, and it foams up. */
export class FermentScene extends InkScene {
  protected readonly introSeconds = 3.4;
  private bubbles: readonly Bubble[] = [];
  private readonly rows = new Rows<4>(4, MOST_BUBBLES);
  private places: TextTargets | null = null;
  private fizz = 0;
  private lid = 0;
  private lidSpeed = 0;
  private due = 0;

  static create(size: WorldSize): FermentScene | null {
    const painter = Easel.create({
      covers: { jar: JAR_FRAGMENT },
      crowds: { fizz: { vertex: FIZZ_VERTEX, fragment: FIZZ_FRAGMENT } },
    });
    return painter && new FermentScene(size, painter);
  }

  protected override lettersChanged(_isNew: boolean, targets: TextTargets): void {
    this.places = targets;
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.fizz = 1;
    this.lidSpeed = 9;
    const cloud = Array.from({ length: 70 }, (): Bubble =>
      this.bubbleAt(x, y, this.fontSize * 0.2, 0)
    );
    this.bubbles = [...cloud, ...this.bubbles.map((bubble) => ({ ...bubble, holds: 0 }))].slice(
      0,
      MOST_BUBBLES
    );
  }

  private bubbleAt(x: number, y: number, spread: number, holds: number): Bubble {
    const way = Math.random() * Math.PI * 2;
    const out = Math.sqrt(Math.random()) * spread;
    const size = (1.6 + 6.5 * Math.random() ** 3) * this.unit;
    return {
      x: x + Math.cos(way) * out,
      y: y + Math.sin(way) * out,
      size,
      seed: Math.random(),
      holds,
    };
  }

  protected advance(seconds: number): void {
    const { hand } = this;
    this.fizz *= Math.exp(-0.6 * seconds);
    // The lid falls back, and rattles.
    this.lidSpeed -= 24 * seconds;
    this.lid += this.lidSpeed * seconds;
    if (this.lid < 0)
      [this.lid, this.lidSpeed] = [0, this.lidSpeed < -1.5 ? -this.lidSpeed * 0.42 : 0];
    const stirred = hand.presence > 0.4 ? Math.min(1, Math.hypot(hand.vx, hand.vy) / 900) : 0;
    this.due += (FIZZ.calm + FIZZ.wild * this.fizz ** 2) * Math.min(1, this.age / 2) * seconds;
    const born: Bubble[] = [];
    for (; this.due >= 1; this.due -= 1) born.push(this.newBubble());
    if (stirred > 0.1) born.push(this.bubbleAt(hand.x, hand.y, this.fontSize * 0.08, 0));
    const top = this.field.size.height * (BRINE_TOP + 0.005);
    this.bubbles = [...born, ...this.bubbles]
      .map((bubble) => this.rise(bubble, seconds))
      .filter(({ y, size }) => y > top + size)
      .slice(0, MOST_BUBBLES);
    this.rows.clear();
    this.bubbles.forEach(({ x, y, size, holds, seed }) =>
      this.rows.add(x, y, size * Math.min(1, 1.15 - holds * 0.3), 0.7 + 0.3 * seed)
    );
  }

  /** Most come out of the dough, and some from the bottom of the jar. */
  private newBubble(): Bubble {
    const { places } = this;
    const { width, height } = this.field.size;
    if (!places || places.xs.length === 0 || Math.random() < 0.35)
      return this.bubbleAt(width * (0.05 + 0.9 * Math.random()), height, 4, 0);
    const i = Math.floor(Math.random() * places.xs.length);
    return this.bubbleAt(places.xs[i], places.ys[i], 2, Math.random() * 2.2 * (1 - this.fizz));
  }

  private rise(bubble: Bubble, seconds: number): Bubble {
    const { time, unit, fizz } = this;
    const { x, y, size, seed, holds } = bubble;
    if (holds > 0) return { ...bubble, holds: holds - seconds };
    const speed = (RISE * (0.5 + size / (5 * unit)) + 260 * fizz) * unit;
    const sway = Math.sin(time * (3 + 3 * seed) + seed * 40) * 22 * unit * (1 + 2 * fizz);
    return { ...bubble, x: x + sway * seconds, y: y - speed * seconds };
  }

  protected override dials(): Dials {
    return {
      ...super.dials(),
      uTop: BRINE_TOP - this.fizz * 0.02,
      uFizz: this.fizz,
      uLid: this.lid,
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.cover('jar');
    painter.quads('fizz', rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

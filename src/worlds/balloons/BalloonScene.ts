import { STROKE_VERTEX } from '../shared/branches.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene, TAPS } from '../shared/InkScene.js';
import { PIECE_VERTEX, Pieces, type Piece } from '../shared/Pieces.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { PARTY_FRAGMENT, RIBBON_FRAGMENT, SCRAP_FRAGMENT } from './balloonShaders.js';

interface Pop {
  letter: number;
  age: number;
}

interface Knot {
  x: number;
  y: number;
}

const FOILS = 6;
const RIBBON_LINKS = 46;
const MOST_RIBBONS = 24;
const MOST_SCRAPS = 360;
const NEVER: Pop = { letter: -9, age: 1000 };
/** Seconds until a new balloon is blown up, and until it is full. */
const EMPTY = 0.7;
const FULL = 1.9;

/** Shiny foil letters in a party room. A tap pops one, and a new one is blown up. */
export class BalloonScene extends InkScene {
  protected readonly introSeconds = 3.4;
  private pops: readonly Pop[] = [];
  private knots: readonly Knot[] = [];
  private readonly ribbons = new Rows<8>(8, MOST_RIBBONS * RIBBON_LINKS);
  private readonly scraps = new Pieces({ most: MOST_SCRAPS, gravity: 620, air: 1.6, fades: 0.5 });

  static create(size: WorldSize): BalloonScene | null {
    const painter = Easel.create({
      covers: { party: PARTY_FRAGMENT },
      crowds: {
        ribbons: { vertex: STROKE_VERTEX, fragment: RIBBON_FRAGMENT },
        scraps: { vertex: PIECE_VERTEX, fragment: SCRAP_FRAGMENT },
      },
    });
    return painter && new BalloonScene(size, painter);
  }

  /** Every letter has its ribbon at the lowest place in its middle. */
  protected override lettersChanged(): void {
    this.pops = [];
    this.knots = this.letters.slice(0, MOST_RIBBONS).map(({ left, right, top, bottom }, letter) => {
      const middle = (left + right) / 2;
      const step = Math.max(1, (right - left) / 24);
      for (let y = bottom + 4; y > top; y -= 2)
        for (let away = 0; away < (right - left) / 2; away += step)
          for (const x of [middle + away, middle - away])
            if (this.depthAt(x, y) > 0 && Math.round(this.letterAt(x, y)) === letter)
              return { x, y };
      return { x: middle, y: bottom };
    });
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    if (this.letters.length === 0) return;
    const letter = Math.round(this.letterAt(x, y));
    const isGone = this.pops.some((pop) => pop.letter === letter && pop.age < FULL);
    if (isGone || this.age < 1.4) return;
    this.pops = [{ letter, age: 0 }, ...this.pops.filter((pop) => pop.letter !== letter)].slice(
      0,
      TAPS
    );
    this.tear(letter);
  }

  /** Foil flies off from all over the letter. */
  private tear(letter: number): void {
    const { field, unit, scraps } = this;
    const { left, right, top, bottom } = this.letters[letter];
    const midX = (left + right) / 2;
    const midY = (top + bottom) / 2;
    const torn: Piece[] = [];
    for (let i = 0; i < field.count && torn.length < 130; i++) {
      const [x, y] = [field.targetX[i], field.targetY[i]];
      if (Math.round(this.letterAt(x, y)) !== letter) continue;
      const fast = (2.5 + Math.random() * 7) * unit;
      torn.push({
        x,
        y,
        vx: (x - midX) * fast + (Math.random() - 0.5) * 260 * unit,
        vy: (y - midY) * fast - (120 + Math.random() * 260) * unit,
        size: (4 + Math.random() * 11) * unit,
        turn: Math.random() * 6,
        spin: (Math.random() - 0.5) * 24,
        seed: ((letter % FOILS) + 0.2 + Math.random() * 0.6) / FOILS,
        left: 1.6 + Math.random() * 1.4,
      });
    }
    scraps.add(torn);
  }

  private airOf(letter: number): number {
    const pop = this.pops.find((one) => one.letter === letter);
    const first = (this.age - 0.35 - letter * 0.26) / 1.1;
    const again = pop ? (pop.age - EMPTY) / (FULL - EMPTY) : 1;
    return Math.min(1, Math.max(0, Math.min(first, again)));
  }

  protected advance(seconds: number): void {
    this.pops = this.pops.map((pop) => ({ ...pop, age: pop.age + seconds }));
    this.scraps.step(seconds, this.field.size.height);
    this.ribbons.clear();
    this.knots.forEach((knot, letter) => this.hang(knot, letter));
  }

  private hang({ x, y }: Knot, letter: number): void {
    const { time, unit, hand, ribbons, fontSize } = this;
    const air = this.airOf(letter);
    if (air <= 0) return;
    const long = Math.min(
      this.field.size.height - y,
      fontSize * (0.62 + 0.16 * Math.sin(letter * 5))
    );
    const near = Math.exp(-(((hand.x - x) / (fontSize * 0.5)) ** 2)) * hand.presence;
    const blown = near * Math.max(-1, Math.min(1, hand.vx / 500)) * fontSize * 0.25;
    let [x0, y0] = [x, y - 2];
    for (let i = 1; i <= RIBBON_LINKS; i++) {
      const part = (i / RIBBON_LINKS) * air;
      const curl = part * 21 + letter * 2 - time * 0.55;
      const wide = (3 + 13 * part) * unit;
      const drift = Math.sin(time * 0.8 + letter * 1.7 + part * 2.5) * 16 * unit * part;
      const x1 = x + Math.sin(curl) * wide + drift + blown * part * part;
      const y1 = y + part * long + Math.cos(curl) * wide * 0.32;
      const thick = 2.5 * unit * (0.45 + 0.55 * Math.abs(Math.cos(curl)));
      ribbons.add(x0, y0, x1, y1, thick, thick, letter, Math.cos(curl) * 0.9);
      [x0, y0] = [x1, y1];
    }
  }

  protected override dials(): Dials {
    const uPops = new Float32Array(TAPS * 4);
    for (let i = 0; i < TAPS; i++) {
      const { letter, age } = this.pops[i] ?? NEVER;
      uPops.set([letter, age, 0, 0], i * 4);
    }
    return { ...super.dials(), uPops };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, ribbons, scraps } = this;
    painter.cover('party');
    painter.quads('ribbons', ribbons, { mix: 'over', isOnTop: true });
    painter.quads('scraps', scraps.rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

import type { Rows } from '../shared/Rows.js';
import { FOILS, kindOf, PAPER_COLOURS, SHAPES } from './confettiShaders.js';

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  kind: number;
  turn: number[];
  spin: number[];
  blur: number;
  seed: number;
}

interface Knot {
  x: number;
  y: number;
  lastX: number;
  lastY: number;
}

interface Streamer {
  knots: Knot[];
  colour: number;
  size: number;
  /** How far along the paper its curl has got. */
  curl: number;
}

interface Screen {
  width: number;
  height: number;
}

const FAR_COUNT = 46;
const NEAR_COUNT = 7;
const MOST_POPPED = 420;
const MOST_STREAMERS = 9;
const KNOTS = 30;
/** Paper falls this fast in still air, in pixels per second. */
const FALL = 95;
const AIR = 2.1;
const GRAVITY = 420;
const between = (from: number, to: number): number => from + Math.random() * (to - from);
const pick = (count: number): number => Math.floor(Math.random() * count);

/** The same mix everywhere: mostly strips and dots of paper, with some foil. */
export function pickKind(): number {
  const shape = [SHAPES.strip, SHAPES.strip, SHAPES.square, SHAPES.dot][pick(4)];
  if (Math.random() < 0.05) return kindOf(SHAPES.star, FOILS.gold);
  const foil = [FOILS.gold, FOILS.silver, FOILS.rose][pick(3)];
  return kindOf(shape, Math.random() < 0.2 ? foil : pick(PAPER_COLOURS));
}

/** Everything in the air that isn't part of the words. */
export class ConfettiAir {
  private far: Piece[] = [];
  private near: Piece[] = [];
  private popped: Piece[] = [];
  private streamers: Streamer[] = [];
  private time = 0;

  /** A shower of paper and a few paper streamers, up and out from a point. */
  pop(x: number, y: number, unit: number, { count = 90, aimX = 0, aimY = -1 } = {}): void {
    const added = Array.from({ length: count }, () => {
      const speed = between(200, 1500) * unit;
      const turn = Math.atan2(aimY, aimX) + (Math.random() - 0.5) * 1.5;
      return this.makePiece({
        x,
        y,
        vx: Math.cos(turn) * speed,
        vy: Math.sin(turn) * speed,
        size: between(5, 11) * unit,
      });
    });
    this.popped = [...this.popped, ...added].slice(-MOST_POPPED);
    const thrown = Array.from({ length: 3 }, () => {
      const turn = Math.atan2(aimY, aimX) + (Math.random() - 0.5) * 0.9;
      const speed = between(12, 22) * unit;
      return this.makeStreamer(x, y, Math.cos(turn) * speed, Math.sin(turn) * speed, unit);
    });
    this.streamers = [...this.streamers, ...thrown].slice(-MOST_STREAMERS);
  }

  step(seconds: number, screen: Screen, unit: number): void {
    this.time += seconds;
    if (this.far.length === 0) this.fill(screen, unit);
    for (const piece of [...this.far, ...this.near]) {
      this.fall(piece, seconds);
      if (piece.y < screen.height + 60) continue;
      piece.y = -60;
      piece.x = Math.random() * screen.width;
    }
    for (const piece of this.popped) this.fall(piece, seconds);
    this.popped = this.popped.filter(({ y }) => y < screen.height + 40);
    for (const streamer of this.streamers) this.swing(streamer, seconds);
    this.streamers = this.streamers.filter(({ knots }) =>
      knots.some(({ y }) => y < screen.height + 40)
    );
  }

  drawFar(rows: Rows<8>): void {
    for (const piece of this.far) drawPiece(rows, piece);
  }

  drawNear(rows: Rows<8>): void {
    for (const streamer of this.streamers) drawStreamer(rows, streamer);
    for (const piece of [...this.popped, ...this.near]) drawPiece(rows, piece);
  }

  private fill({ width, height }: Screen, unit: number): void {
    const make = (size: number, blur: number): Piece =>
      this.makePiece({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: 0,
        vy: FALL,
        size: size * unit,
        blur,
      });
    this.far = Array.from({ length: FAR_COUNT }, () => make(between(3.5, 7), between(0.15, 0.6)));
    this.near = Array.from({ length: NEAR_COUNT }, () => make(between(20, 34), between(0.5, 0.9)));
  }

  private makePiece(
    given: Pick<Piece, 'x' | 'y' | 'vx' | 'vy' | 'size'> & { blur?: number }
  ): Piece {
    const three = (spread: number): number[] =>
      Array.from({ length: 3 }, () => between(-spread, spread));
    return {
      blur: 0,
      ...given,
      kind: pickKind(),
      turn: three(Math.PI),
      spin: three(7),
      seed: Math.random(),
    };
  }

  private fall(piece: Piece, seconds: number): void {
    const { seed, turn, spin } = piece;
    const drag = Math.exp(-AIR * seconds);
    const sway = Math.sin(this.time * (2 + seed * 3) + seed * 60) * 170;
    piece.vx = (piece.vx + sway * seconds) * drag;
    piece.vy = (piece.vy + GRAVITY * (0.5 + seed * 0.6) * seconds) * drag;
    piece.x += piece.vx * seconds;
    piece.y += piece.vy * seconds;
    const rush = 1 + Math.min(2, Math.hypot(piece.vx, piece.vy) / 500);
    piece.turn = turn.map((angle, axis) => angle + spin[axis] * seconds * rush);
  }

  private makeStreamer(x: number, y: number, vx: number, vy: number, unit: number): Streamer {
    // The first knot is thrown the hardest, so it pulls the paper off the roll.
    const knots = Array.from({ length: KNOTS }, (_, i) => {
      const slower = 1 - (i / KNOTS) * 0.75;
      return { x, y, lastX: x - vx * slower, lastY: y - vy * slower };
    });
    return { knots, colour: pick(PAPER_COLOURS), size: 7.5 * unit, curl: Math.random() * 6 };
  }

  private swing({ knots, size }: Streamer, seconds: number): void {
    const drag = Math.exp(-1.7 * seconds);
    knots.forEach((knot, i) => {
      const { x, y } = knot;
      const sway = Math.sin(this.time * 2.6 + i * 0.35 + size) * 130;
      knot.x += (x - knot.lastX) * drag + sway * seconds * seconds;
      knot.y += (y - knot.lastY) * drag + 330 * seconds * seconds;
      knot.lastX = x;
      knot.lastY = y;
    });
    // Paper doesn't stretch: each knot is brought back within reach of the one before.
    const longest = size * 1.5;
    for (let i = 1; i < knots.length; i++) {
      const [a, b] = [knots[i - 1], knots[i]];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length <= longest) continue;
      const pull = (length - longest) / length / 2;
      a.x += dx * pull;
      a.y += dy * pull;
      b.x -= dx * pull;
      b.y -= dy * pull;
    }
  }
}

function drawPiece(rows: Rows<8>, { x, y, size, kind, turn, blur }: Piece): void {
  rows.add(x, y, size, kind, turn[0], turn[1], turn[2], blur);
}

/** A row of small cards, each turned a little more than the last, so the paper seems to curl. */
function drawStreamer(rows: Rows<8>, { knots, colour, size, curl }: Streamer): void {
  const kind = kindOf(SHAPES.ribbon, colour);
  for (let i = 1; i < knots.length; i++) {
    const [a, b] = [knots[i - 1], knots[i]];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 0.5) continue;
    const along = Math.atan2(b.y - a.y, b.x - a.x);
    const roll = Math.sin(curl + i * 0.55) * 1.05;
    rows.add((a.x + b.x) / 2, (a.y + b.y) / 2, size * 0.86, kind, roll, 0, along, 0);
  }
}

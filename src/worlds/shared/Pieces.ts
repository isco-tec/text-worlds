import { CROWD } from './glsl.js';
import { Rows } from './Rows.js';

export interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  turn: number;
  spin: number;
  seed: number;
  /** Seconds left. */
  left: number;
}

interface PieceRules {
  most: number;
  gravity: number;
  /** How quickly the air stops them, per second. */
  air: number;
  /** Seconds over which a piece fades at its end. */
  fades?: number;
}

interface Throw {
  x: number;
  y: number;
  count: number;
  /** Pixels per second. */
  speed: number;
  size: readonly [number, number];
  lasts: readonly [number, number];
  /** How far from the middle they start. */
  spread?: number;
  /** How much they are thrown up. */
  lift?: number;
}

const between = ([least, most]: readonly [number, number]): number =>
  least + Math.random() * (most - least);

/** Bits that break off something, fly, turn and fall. */
export class Pieces {
  readonly rows: Rows<8>;
  private pieces: readonly Piece[] = [];

  constructor(private readonly rules: PieceRules) {
    this.rows = new Rows<8>(8, rules.most);
  }

  get count(): number {
    return this.pieces.length;
  }

  throw({ x, y, count, speed, size, lasts, spread = 0, lift = 0 }: Throw): void {
    const thrown = Array.from({ length: count }, (): Piece => {
      const way = Math.random() * Math.PI * 2;
      const fast = speed * (0.25 + 0.75 * Math.random());
      const out = Math.sqrt(Math.random()) * spread;
      return {
        x: x + Math.cos(way) * out,
        y: y + Math.sin(way) * out,
        vx: Math.cos(way) * fast,
        vy: Math.sin(way) * fast - lift,
        size: between(size),
        turn: Math.random() * 6.28,
        spin: (Math.random() - 0.5) * 16,
        seed: Math.random(),
        left: between(lasts),
      };
    });
    this.add(thrown);
  }

  add(more: readonly Piece[]): void {
    this.pieces = [...more, ...this.pieces].slice(0, this.rules.most);
  }

  clear(): void {
    this.pieces = [];
  }

  /** Adds the same speed to all of them. */
  blow(vx: number, vy: number): void {
    this.pieces = this.pieces.map((piece) => ({ ...piece, vx: piece.vx + vx, vy: piece.vy + vy }));
  }

  step(seconds: number, height: number): void {
    const { gravity, air, fades = 0.4 } = this.rules;
    const drag = Math.exp(-air * seconds);
    this.pieces = this.pieces
      .map((piece) => {
        const vx = piece.vx * drag;
        const vy = piece.vy * drag + gravity * seconds;
        return {
          ...piece,
          vx,
          vy,
          x: piece.x + vx * seconds,
          y: piece.y + vy * seconds,
          turn: piece.turn + piece.spin * seconds,
          left: piece.left - seconds,
        };
      })
      .filter(({ left, y, size }) => left > 0 && y < height + size * 2);
    this.rows.clear();
    this.pieces.forEach(({ x, y, size, turn, seed, left, vx, vy }) =>
      this.rows.add(x, y, size, turn, seed, Math.min(1, left / fades), vx, vy)
    );
  }
}

/** `vAt` runs from -1 to 1 over the piece. `vKind`: seed, a turn in depth, strength. */
export const PIECE_VERTEX = `${CROWD}
layout(location=0) in vec4 aSpot; // x, y, size, turn
layout(location=1) in vec4 aKind; // seed, strength, speed x, speed y
out vec2 vAt;
flat out vec4 vKind;
void main() {
  vec2 at = corner();
  float c = cos(aSpot.w), s = sin(aSpot.w);
  vec2 flat1 = at * vec2(1.0, 0.35 + 0.65 * abs(cos(aSpot.w * 1.7 + aKind.x * 9.0)));
  gl_Position = place(aSpot.xy + mat2(c, s, -s, c) * (flat1 * aSpot.z));
  vAt = at;
  vKind = vec4(aKind.x, aSpot.w * 2.3 + aKind.x * 20.0, aKind.y, length(aKind.zw));
}`;

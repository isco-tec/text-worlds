import { sound } from '../../sound/index.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { layTiles } from '../shared/layTiles.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import {
  BALL_FRAGMENT,
  BALL_VERTEX,
  BUMPERS,
  GLASS,
  LAMP_FRAGMENT,
  LAMP_VERTEX,
  TABLE_FRAGMENT,
} from './tableShaders.js';

interface Lamp {
  x: number;
  y: number;
  letter: number;
  order: number;
  /** Extra light from a ball that came by. */
  joy: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  trail: ReadonlyArray<{ x: number; y: number }>;
}

interface Bumper {
  x: number;
  y: number;
  size: number;
  joy: number;
}

const GLOW = [0.024, 0.09, 0.34];
const MOST_LAMPS = 900;
const MOST_BALLS = 5;
const TRAIL = 9;
const SUBSTEPS = 5;
const LIGHT = { first: 0.25, lasts: 1.8 };
/** In heights of the screen for each second. */
const SPEED = { launch: 1.9, most: 2.3, least: 0.35 };
const GRAVITY = 0.62;

/** A pinball table with the words on it. Steel balls run around and light the lamps. */
export class PinballScene extends InkScene {
  protected readonly introSeconds = LIGHT.first + LIGHT.lasts + 0.4;
  private lamps: Lamp[] = [];
  private balls: Ball[] = [];
  private bumpers: Bumper[] = [];
  private flash = 0;
  private readonly lampRows = new Rows<8>(8, MOST_LAMPS);
  private readonly ballRows = new Rows<8>(8, MOST_BALLS * (TRAIL + 1));

  static create(size: WorldSize): PinballScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        table: TABLE_FRAGMENT,
        finish: finishShader({
          glow: [0.3, 0.24, 0.16],
          exposure: 1.2,
          corners: 0.4,
          extra: GLASS,
        }),
      },
      crowds: {
        lamps: { vertex: LAMP_VERTEX, fragment: LAMP_FRAGMENT },
        balls: { vertex: BALL_VERTEX, fragment: BALL_FRAGMENT },
      },
      glow: GLOW,
    });
    return painter && new PinballScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink) return;
    this.lamps = layTiles(this.ink, this.fontSize * 0.052, MOST_LAMPS).map(({ x, y }) => ({
      x,
      y,
      letter: Math.round(this.letterAt(x, y)),
      order: this.readAt(x, y),
      joy: 0,
    }));
    this.placeBumpers();
    if (isNew)
      this.balls = [
        this.launch(this.field.size.width * 0.985, this.field.size.height * 0.9, -0.12, -1),
      ];
    // A ball must not be inside of a new letter.
    this.balls = this.balls.map((ball) =>
      this.depthAt(ball.x, ball.y) > -this.ballSize
        ? { ...ball, y: this.ballSize * 2, x: this.field.size.width * 0.5, trail: [] }
        : ball
    );
  }

  private get ballSize(): number {
    return Math.max(6, Math.min(this.field.size.width, this.field.size.height) * 0.0175);
  }

  /** Bumpers stand where there is room between the words and the edge. */
  private placeBumpers(): void {
    const { width, height } = this.field.size;
    const size = Math.min(width, height) * 0.048;
    const spots = [
      [0.1, 0.13],
      [0.3, 0.1],
      [0.71, 0.1],
      [0.92, 0.42],
      [0.075, 0.48],
      [0.88, 0.82],
      [0.28, 0.84],
      [0.68, 0.86],
    ];
    this.bumpers = spots
      .map(([x, y]) => ({ x: x * width, y: y * height, size, joy: 0 }))
      .filter(({ x, y }) => this.depthAt(x, y) < -size - this.ballSize * 2.6)
      .slice(0, BUMPERS);
  }

  private launch(x: number, y: number, wayX: number, wayY: number): Ball {
    const fast = this.field.size.height * SPEED.launch;
    const far = Math.hypot(wayX, wayY) || 1;
    return { x, y, vx: (wayX / far) * fast, vy: (wayY / far) * fast, trail: [] };
  }

  /** A new ball comes from the bottom, and flies to the place that was tapped. */
  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { width, height } = this.field.size;
    const from = { x: width * (x < width / 2 ? 0.44 : 0.56), y: height * 0.9 };
    this.balls = [this.launch(from.x, from.y, x - from.x, y - from.y), ...this.balls].slice(
      0,
      MOST_BALLS
    );
    this.flash = 1;
    sound.note({ step: 10, strength: 0.6, side: 0 });
  }

  protected advance(seconds: number): void {
    this.flash *= Math.exp(-6 * seconds);
    this.bumpers.forEach((bumper) => (bumper.joy *= Math.exp(-5 * seconds)));
    for (const ball of this.balls) {
      for (let i = 0; i < SUBSTEPS; i++) this.roll(ball, seconds / SUBSTEPS);
      ball.trail = [{ x: ball.x, y: ball.y }, ...ball.trail].slice(0, TRAIL);
    }
    this.showLamps(seconds);
    this.showBalls();
  }

  private roll(ball: Ball, seconds: number): void {
    const { width, height } = this.field.size;
    const size = this.ballSize;
    ball.vy += GRAVITY * height * seconds;
    const speed = Math.hypot(ball.vx, ball.vy) || 1;
    const limit = Math.min(1, (SPEED.most * height) / speed);
    ball.vx *= limit;
    ball.vy *= limit;
    ball.x += ball.vx * seconds;
    ball.y += ball.vy * seconds;
    if (ball.x < size) [ball.x, ball.vx] = [size, Math.abs(ball.vx) * 0.9];
    if (ball.x > width - size) [ball.x, ball.vx] = [width - size, -Math.abs(ball.vx) * 0.9];
    if (ball.y < size) [ball.y, ball.vy] = [size, Math.abs(ball.vy) * 0.9];
    // The flippers never miss.
    if (ball.y > height * 0.925) {
      ball.y = height * 0.925;
      ball.vy = -height * (1.15 + Math.random() * 0.75);
      ball.vx = (width * (0.2 + 0.6 * Math.random()) - ball.x) * 1.3;
      this.flash = Math.max(this.flash, 0.8);
    }
    this.bumpers.forEach((bumper) => this.bump(ball, bumper));
    this.hitLetter(ball);
  }

  private bump(ball: Ball, bumper: Bumper): void {
    const [dx, dy] = [ball.x - bumper.x, ball.y - bumper.y];
    const far = Math.hypot(dx, dy) || 1;
    const least = bumper.size + this.ballSize;
    if (far > least) return;
    const fast = this.field.size.height * 1.25;
    Object.assign(ball, {
      x: bumper.x + (dx / far) * least,
      y: bumper.y + (dy / far) * least,
      vx: (dx / far) * fast,
      vy: (dy / far) * fast,
    });
    bumper.joy = 1;
    sound.note({ step: 12, strength: 0.4, side: (ball.x / this.field.size.width) * 2 - 1 });
  }

  /** The rail around a letter throws it back, and the lamps near there light up. */
  private hitLetter(ball: Ball): void {
    const size = this.ballSize;
    const depth = this.depthAt(ball.x, ball.y) + size + this.fontSize * 0.016;
    if (depth < 0) return;
    const e = 3;
    const nx = this.depthAt(ball.x - e, ball.y) - this.depthAt(ball.x + e, ball.y);
    const ny = this.depthAt(ball.x, ball.y - e) - this.depthAt(ball.x, ball.y + e);
    const far = Math.hypot(nx, ny) || 1;
    const [ux, uy] = [nx / far, ny / far];
    const into = ball.vx * ux + ball.vy * uy;
    ball.x += ux * Math.min(depth, size);
    ball.y += uy * Math.min(depth, size);
    if (into >= 0) return;
    const least = this.field.size.height * SPEED.least;
    const kick = Math.max(least, -into * 1.72);
    ball.vx += ux * kick + (Math.random() - 0.5) * least * 0.4;
    ball.vy += uy * kick;
    if (-into < least) return;
    const letter = Math.round(this.letterAt(ball.x, ball.y));
    this.lamps.forEach((lamp) => {
      const near = Math.hypot(lamp.x - ball.x, lamp.y - ball.y) / this.fontSize;
      if (lamp.letter === letter) lamp.joy = Math.max(lamp.joy, 1.5 - near);
    });
    sound.note({
      step: 5 + (letter % 8),
      strength: 0.35,
      side: (ball.x / this.field.size.width) * 2 - 1,
    });
  }

  private showLamps(seconds: number): void {
    const { lamps, lampRows, age, time, fontSize } = this;
    lampRows.clear();
    lamps.forEach((lamp) => {
      lamp.joy *= Math.exp(-2.6 * seconds);
      const lit = Math.min(1, Math.max(0, (age - LIGHT.first - lamp.order * LIGHT.lasts) / 0.12));
      // A wave of light runs along all of them.
      const chase = 0.5 + 0.5 * Math.sin(time * 5 - lamp.order * 34);
      const light = lit * (0.56 + 0.44 * chase + lamp.joy * 0.9);
      lampRows.add(lamp.x, lamp.y, fontSize * 0.027, light, lamp.letter);
    });
  }

  private showBalls(): void {
    const { balls, ballRows, ballSize } = this;
    ballRows.clear();
    balls.forEach(({ trail }) =>
      trail.forEach(
        ({ x, y }, i) =>
          i > 0 && ballRows.add(x, y, ballSize * (1 - i / 14), 0.16 * (1 - i / TRAIL), 0, 0, 1)
      )
    );
    balls.forEach(({ x, y }) => ballRows.add(x, y, ballSize, 1, x, y, 0));
  }

  protected override dials(): Dials {
    const uBumpers = new Float32Array(BUMPERS * 4);
    this.bumpers.forEach(({ x, y, size, joy }, i) => uBumpers.set([x, y, size, joy], i * 4));
    return { ...super.dials(), uBumpers, uFlash: this.flash };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, lampRows, ballRows } = this;
    painter.cover('table', { to: 'scene' });
    painter.quads('lamps', lampRows, { to: 'scene', mix: 'over', isOnTop: true });
    painter.spreadGlow('scene');
    const from = { uGlow1: 'glow1', uGlow2: 'glow2' };
    painter.quads('balls', ballRows, { to: 'scene', mix: 'over', isOnTop: true, from });
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

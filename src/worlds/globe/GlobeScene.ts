import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { FLAKE_FRAGMENT, FLAKE_VERTEX, GLOBE_FRAGMENT } from './globeShaders.js';

interface Flake {
  /** From -1 to 1 over the ball. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  near: number;
  seed: number;
}

const FLAKES = 760;
/** Glass this wide for its height still looks like a ball. */
const WIDEST = 1.2;
/** How much of the ball the words may fill. The rest is where the glass bends what is seen. */
const ROOM = 0.6;
const FALL = 0.13;
const STORM_SECONDS = 4.5;

/** A snow globe with the words in it. A tap shakes it. */
export class GlobeScene extends InkScene {
  protected readonly introSeconds = 3.6;
  private flakes: Flake[] = Array.from({ length: FLAKES }, () => newFlake());
  private readonly rows = new Rows<4>(4, FLAKES);
  private storm = 1;

  static create(size: WorldSize): GlobeScene | null {
    const painter = Easel.create({
      covers: { globe: GLOBE_FRAGMENT },
      crowds: { flakes: { vertex: FLAKE_VERTEX, fragment: FLAKE_FRAGMENT } },
    });
    return painter && new GlobeScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.storm = 1;
    this.flakes.forEach((flake) => {
      const turn = Math.random() * Math.PI * 2;
      const fast = 0.6 + Math.random() * 2.2;
      flake.vx += Math.cos(turn) * fast;
      flake.vy += Math.sin(turn) * fast - 0.7;
    });
  }

  /**
   * The ball on the screen, and how it rocks after a shake: middle and half sizes. For long words
   * the eye comes so close that only the edge of the glass is left around them.
   */
  private get ball(): [number, number, number, number] {
    const { area, field, fontSize, span, unit } = this;
    const { width, height } = field.size;
    const small = Math.min(height * 0.46, Math.max(span.wide * 1.22, fontSize * 1.15));
    const round = Math.min(
      width * 0.485,
      Math.max(small, Math.min(small * WIDEST, span.wide * 1.33))
    );
    const fills = (span.wide / round) ** 2 + (span.high / small) ** 2;
    const closer = Math.max(1, Math.sqrt(fills / ROOM));
    const high = small * closer;
    const since = this.taps[0]?.age ?? 100;
    const rock = Math.exp(-since * 3.4) * Math.sin(since * 27) * 13 * unit;
    const middle = area.top + area.height / 2;
    return [
      area.left + area.width / 2 + rock,
      closer > 1 ? middle : Math.min(middle, height - high * 1.1),
      round * closer,
      high,
    ];
  }

  /** Where the ground of the village is, and how large the village is. */
  private get stage(): [number, number] {
    const { field, fontSize, span } = this;
    const [, midY, , high] = this.ball;
    const size = Math.min(high, field.size.height * 0.46);
    return [Math.min(midY, span.bottom + fontSize * 0.2 - size * 0.56), size];
  }

  protected advance(seconds: number): void {
    this.storm = Math.max(0, this.storm - seconds / STORM_SECONDS);
    const [midX, midY, wide, high] = this.ball;
    const { rows, storm, time, hand, unit } = this;
    const [hx, hy] = [(hand.x - midX) / wide, (hand.y - midY) / high];
    rows.clear();
    for (const flake of this.flakes) {
      const { near, seed } = flake;
      const swirl = storm * storm * 5.5;
      const drift = Math.sin(time * (0.5 + seed) + seed * 40) * 0.08;
      flake.vx +=
        (-flake.y * swirl * 0.55 +
          Math.sin(flake.y * 7 + time * 2 + seed * 6) * swirl * 0.35 +
          drift -
          flake.vx * 1.6) *
        seconds;
      flake.vy +=
        (flake.x * swirl * 0.55 + (FALL * (0.6 + near) - flake.vy) * 1.6 - swirl * 0.1) * seconds;
      const far = (flake.x - hx) ** 2 + (flake.y - hy) ** 2;
      if (hand.presence > 0.5 && far < 0.05) {
        flake.vx += (hand.vx / wide) * seconds * 3;
        flake.vy += (hand.vy / high) * seconds * 3;
      }
      flake.x += flake.vx * seconds;
      flake.y += flake.vy * seconds;
      const out = Math.hypot(flake.x, flake.y);
      if (out > 0.97 || flake.y > 0.72) this.turnBack(flake, out);
      const size = (1.1 + 3.4 * near * near) * unit;
      rows.add(midX + flake.x * wide, midY + flake.y * high, size, 0.45 + 0.5 * near);
    }
  }

  /** Snow that lands goes back up in calm weather. In a storm it bounces off the glass. */
  private turnBack(flake: Flake, out: number): void {
    if (this.storm > 0.25) {
      const pull = 0.96 / Math.max(out, 0.97);
      flake.x *= pull;
      flake.y = Math.min(0.71, flake.y * pull);
      flake.vx *= -0.45;
      flake.vy *= -0.45;
      return;
    }
    const x = (Math.random() * 2 - 1) * 0.95;
    Object.assign(flake, { x, y: -Math.sqrt(Math.max(0, 0.9 - x * x)), vx: 0, vy: FALL });
  }

  protected override dials(): Dials {
    return {
      ...super.dials(),
      uBall: new Float32Array(this.ball),
      uStage: this.stage,
      uStorm: this.storm ** 1.5,
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.cover('globe');
    painter.quads('flakes', rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

function newFlake(): Flake {
  const turn = Math.random() * Math.PI * 2;
  const out = Math.sqrt(Math.random()) * 0.95;
  return {
    x: Math.cos(turn) * out,
    y: Math.min(0.7, Math.sin(turn) * out),
    vx: 0,
    vy: 0,
    near: Math.random(),
    seed: Math.random(),
  };
}

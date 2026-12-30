import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import {
  ALLEY_FRAGMENT,
  GROUND,
  SPARK_FRAGMENT,
  SPARK_VERTEX,
  TUBE_LIGHT_FRAGMENT,
  WALL_FRAGMENT,
} from './neonShaders.js';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  left: number;
  size: number;
}

const GLOW = [0.05, 0.2, 0.62];
const MOST_SPARKS = 240;
const GRAVITY = 1500;

/** A neon sign in a wet alley. A letter that is tapped shorts out, and comes back. */
export class NeonScene extends InkScene {
  protected readonly introSeconds = 3.6;
  private sparks: readonly Spark[] = [];
  private readonly rows = new Rows<8>(8, MOST_SPARKS);
  private shorted = { letter: -1, age: 1000 };

  static create(size: WorldSize): NeonScene | null {
    const painter = Easel.create({
      targets: { light: { scale: 2 }, scene: { scale: 'sharp' } },
      covers: { light: TUBE_LIGHT_FRAGMENT, wall: WALL_FRAGMENT, alley: ALLEY_FRAGMENT },
      crowds: { sparks: { vertex: SPARK_VERTEX, fragment: SPARK_FRAGMENT } },
      glow: GLOW,
    });
    return painter && new NeonScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.shorted = { letter: this.letterAt(x, y), age: 0 };
    const { unit } = this;
    const thrown = Array.from({ length: 80 }, (): Spark => {
      const way = Math.random() * Math.PI * 2;
      const speed = (80 + Math.random() ** 2 * 760) * unit;
      return {
        x,
        y,
        vx: Math.cos(way) * speed,
        vy: Math.sin(way) * speed - 180 * unit,
        left: 0.4 + Math.random() * 1.1,
        size: (1 + Math.random() * 1.3) * unit,
      };
    });
    this.sparks = [...thrown, ...this.sparks].slice(0, MOST_SPARKS);
  }

  protected advance(seconds: number): void {
    const { rows, shorted, unit } = this;
    this.shorted = { ...shorted, age: shorted.age + seconds };
    const ground = this.field.size.height * (GROUND + 0.07);
    this.sparks = this.sparks
      .map((spark) => {
        const vy = spark.vy + GRAVITY * unit * seconds;
        const isDown = spark.y > ground && vy > 0;
        return {
          ...spark,
          vx: spark.vx * (isDown ? 0.6 : 1 - 0.8 * seconds),
          vy: isDown ? -vy * 0.35 : vy,
          x: spark.x + spark.vx * seconds,
          y: spark.y + vy * seconds,
          left: spark.left - seconds,
        };
      })
      .filter(({ left }) => left > 0);
    rows.clear();
    this.sparks.forEach(({ x, y, vx, vy, left, size }) =>
      rows.add(x, y, size, Math.min(1, left * 2.2), vx, vy)
    );
  }

  protected override dials(): Dials {
    const { letter, age } = this.shorted;
    return { ...super.dials(), uShort: new Float32Array([letter, age, 0, 0]) };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.cover('light', { to: 'light' });
    painter.quads('sparks', rows, { to: 'light', isOnTop: true });
    painter.spreadGlow('light');
    const { uGlow0, uGlow1, uGlow2 } = finishFrom('scene', GLOW.length);
    painter.cover('wall', { to: 'scene', from: { uGlow0, uGlow1, uGlow2 } });
    painter.quads('sparks', rows, { to: 'scene', isOnTop: true, isSent: true });
    painter.cover('alley', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

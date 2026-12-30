import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { PIECE_VERTEX, Pieces } from '../shared/Pieces.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { GOLD_FRAGMENT, HEAT_FRAGMENT } from './goldShaders.js';

const GLOW = [0.03, 0.12, 0.42];
const POUR = { first: 0.5, lasts: 3.1 };
const SPARK_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec4 vKind;
out vec4 colour;
void main() { float far = length(vAt); colour = vec4(vec3(3.0, 1.5, 0.4) * exp(-far * far * 5.0) * vKind.z, 0.0); }`;

/** Gold that is poured into carved stone, and melts again under the finger. */
export class GoldScene extends InkScene {
  protected readonly introSeconds = POUR.first + POUR.lasts + 0.4;
  private readonly sparks = new Pieces({ most: 260, gravity: 700, air: 1.1 });
  private step = 0;

  static create(size: WorldSize): GoldScene | null {
    const painter = Easel.create({
      targets: { heat: { scale: 3, isPair: true }, scene: { scale: 'sharp' } },
      covers: {
        heat: HEAT_FRAGMENT,
        gold: GOLD_FRAGMENT,
        finish: finishShader({ glow: [0.22, 0.2, 0.2], exposure: 1.2, corners: 0.5 }),
      },
      crowds: { sparks: { vertex: PIECE_VERTEX, fragment: SPARK_FRAGMENT } },
      glow: GLOW,
    });
    return painter && new GoldScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (isNew) this.painter.wipe('heat');
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.spit(x, y, 46);
  }

  private spit(x: number, y: number, count: number): void {
    const { unit } = this;
    this.sparks.throw({
      x,
      y,
      count,
      speed: 430 * unit,
      lift: 260 * unit,
      size: [1.6 * unit, 4.2 * unit],
      lasts: [0.4, 1.2],
    });
  }

  private get front(): number {
    return (this.age - POUR.first) / POUR.lasts;
  }

  /** The place in the letters that the gold gets to now. */
  private get mouth(): { x: number; y: number } | null {
    const { front, field } = this;
    if (front <= 0 || front >= 1) return null;
    let best: { x: number; y: number } | null = null;
    let least = 0.05;
    for (let i = 0; i < field.count; i++) {
      const [x, y] = [field.targetX[i], field.targetY[i]];
      const away = Math.abs(this.readAt(x, y) - front) + y * 1e-5;
      if (away < least) [best, least] = [{ x, y }, away];
    }
    return best;
  }

  protected advance(seconds: number): void {
    this.step = seconds;
    const { mouth } = this;
    if (mouth && Math.random() < seconds * 26) this.spit(mouth.x, mouth.y, 3);
    this.sparks.step(seconds, this.field.size.height);
  }

  protected override stir(): void {
    const dials = { uStep: this.step };
    if (this.step > 0) this.painter.cover('heat', { to: 'heat', from: { uHeat: 'heat' }, dials });
  }

  protected override dials(): Dials {
    const { mouth, front } = this;
    const uStream = new Float32Array([mouth?.x ?? 0, mouth?.y ?? 0, mouth ? 1 : 0, 0]);
    return { ...super.dials(), uFront: Math.min(4, front), uStream };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, sparks } = this;
    painter.cover('gold', { to: 'scene', from: { uHeat: 'heat' } });
    painter.quads('sparks', sparks.rows, { to: 'scene', isOnTop: true });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

import { Easel } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { PIECE_VERTEX, Pieces } from '../shared/Pieces.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { BEAMS, SHARD_FRAGMENT, WINDOW_FRAGMENT } from './glassShaders.js';

const GLOW = [0.05, 0.16, 0.5];

/** A stained glass window with the sun behind it. A tap breaks it, and it grows back. */
export class GlassScene extends InkScene {
  protected readonly introSeconds = 3.2;
  private readonly shards = new Pieces({ most: 320, gravity: 1300, air: 0.4 });

  static create(size: WorldSize): GlassScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        window: WINDOW_FRAGMENT,
        finish: finishShader({
          glow: [0.12, 0.16, 0.2],
          exposure: 1.2,
          corners: 0.4,
          extra: BEAMS,
        }),
      },
      crowds: { shards: { vertex: PIECE_VERTEX, fragment: SHARD_FRAGMENT } },
      glow: GLOW,
    });
    return painter && new GlassScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { unit, fontSize } = this;
    this.shards.throw({
      x,
      y,
      count: 80,
      speed: 420 * unit,
      lift: 170 * unit,
      spread: fontSize * 0.34,
      size: [5 * unit, 17 * unit],
      lasts: [1.4, 2.4],
    });
  }

  protected advance(seconds: number): void {
    this.shards.step(seconds, this.field.size.height);
  }

  protected paint(): HTMLCanvasElement {
    const { painter, shards } = this;
    painter.cover('window', { to: 'scene' });
    painter.quads('shards', shards.rows, { to: 'scene', mix: 'over', isOnTop: true });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

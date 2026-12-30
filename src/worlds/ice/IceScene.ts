import { Easel } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { PIECE_VERTEX, Pieces } from '../shared/Pieces.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { BREAK_FRAGMENT, ICE_FRAGMENT, SPLINTER_FRAGMENT } from './iceShaders.js';

const GLOW = [0.03, 0.14];
const MOST_SPLINTERS = 260;
/** How fast a finger has to go to scrape bits off, in screen pixels per second. */
const SCRAPE = 200;

/** Clear ice on a frosted window. It cracks from the finger, and freezes over again. */
export class IceScene extends InkScene {
  protected readonly introSeconds = 4;
  private readonly splinters = new Pieces({ most: MOST_SPLINTERS, gravity: 1300, air: 0.6 });

  static create(size: WorldSize): IceScene | null {
    const painter = Easel.create({
      targets: { broken: { scale: 3, isPair: true }, scene: { scale: 'sharp' } },
      covers: {
        broken: BREAK_FRAGMENT,
        ice: ICE_FRAGMENT,
        finish: finishShader({ glow: [0.22, 0.24], corners: 0.4 }),
      },
      crowds: { splinters: { vertex: PIECE_VERTEX, fragment: SPLINTER_FRAGMENT } },
      glow: GLOW,
    });
    return painter && new IceScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.chip(x, y, 70, this.fontSize * 0.2);
  }

  private chip(x: number, y: number, count: number, spread: number): void {
    const { unit } = this;
    if (this.depthAt(x, y) < -this.fontSize * 0.2) return;
    this.splinters.throw({
      x,
      y,
      count,
      spread,
      speed: 420 * unit,
      lift: 130 * unit,
      size: [3 * unit, 12 * unit],
      lasts: [0.9, 2],
    });
  }

  protected advance(seconds: number): void {
    const { hand, splinters } = this;
    const isScraping = hand.presence > 0.5 && Math.hypot(hand.vx, hand.vy) > SCRAPE;
    if (isScraping && this.depthAt(hand.x, hand.y) > 0) this.chip(hand.x, hand.y, 2, 8);
    splinters.step(seconds, this.field.size.height);
  }

  protected override stir(seconds: number): void {
    this.painter.cover('broken', {
      to: 'broken',
      from: { uBreak: 'broken' },
      dials: { uSeconds: seconds },
    });
  }

  protected paint(): HTMLCanvasElement {
    const { painter, splinters } = this;
    painter.cover('ice', { to: 'scene', from: { uBreak: 'broken' } });
    painter.quads('splinters', splinters.rows, { to: 'scene', mix: 'over', isOnTop: true });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

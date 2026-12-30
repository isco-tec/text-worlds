import type { TextTargets } from '../../glow/sampleTargets.js';
import type { Letters, Sampling } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { CandleField } from './CandleField.js';
import {
  CAKE_FRAGMENT,
  FLAME_FRAGMENT,
  FLAME_VERTEX,
  SMOKE_FRAGMENT,
  SMOKE_VERTEX,
  WAX_FRAGMENT,
  WAX_VERTEX,
} from './candleShaders.js';

const GLOW = [0.05, 0.19, 0.6];
const MOST_CANDLES = 620;
const TALL = 1.45;
/** How fast a finger has to go to blow candles out, in screen pixels per second. */
const BREEZE = 260;

/** A birthday cake whose candles stand in the shape of words. */
export class CandleScene extends InkScene<CandleField> {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(6, fontSize * 0.052),
    jitter: 0.45,
    most: MOST_CANDLES,
    isInked: true,
  };
  protected readonly introSeconds = 3.8;
  private readonly rows = new Rows<8>(8, MOST_CANDLES);
  private readonly smoke = new Rows<8>(8, 700);

  static create(size: WorldSize): CandleScene | null {
    const painter = Easel.create({
      targets: { light: { scale: 2 }, scene: { scale: 'sharp' } },
      covers: {
        cake: CAKE_FRAGMENT,
        finish: finishShader({ glow: [0.24, 0.12, 0.08], exposure: 1.35, corners: 0.35 }),
      },
      crowds: {
        wax: { vertex: WAX_VERTEX, fragment: WAX_FRAGMENT },
        flames: { vertex: FLAME_VERTEX, fragment: FLAME_FRAGMENT },
        smoke: { vertex: SMOKE_VERTEX, fragment: SMOKE_FRAGMENT },
      },
      glow: GLOW,
    });
    return painter && new CandleScene(size, painter, new CandleField(size));
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    const isNew = this.field.count === 0;
    super.setTargets(targets, isSameText, letters);
    this.field.plant(targets, isNew, (x, y) => this.readAt(x, y));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.field.blow(x, y, this.fontSize * 0.62);
  }

  protected advance(seconds: number): void {
    const { field, hand, rows, smoke, spacing, time, fontSize } = this;
    field.tick(seconds);
    const speed = Math.hypot(hand.vx, hand.vy);
    if (hand.presence > 0.5 && speed > BREEZE) field.blow(hand.x, hand.y, fontSize * 0.13);
    rows.clear();
    field.order.forEach((i) => {
      const [x, y, seed] = [field.targetX[i], field.targetY[i], field.seed[i]];
      const near = Math.exp(-(((x - hand.x) ** 2 + (y - hand.y) ** 2) / (fontSize * 0.35) ** 2));
      const draft = Math.sin(time * 1.3 + x * 0.01) * 0.12 + Math.sin(time * 3.1 + seed * 9) * 0.05;
      const lean = draft + near * Math.max(-1.6, Math.min(1.6, hand.vx / 300)) * hand.presence;
      rows.add(
        x,
        y + spacing * 0.6,
        spacing * TALL * (0.85 + seed * 0.3),
        field.flame[i],
        seed,
        lean
      );
    });
    smoke.clear();
    field.puffs.forEach((puff) => {
      const part = CandleField.progress(puff);
      if (part <= 0) return;
      const rise = spacing * (2.4 + 12 * part);
      const curl = Math.sin(part * 9 + puff.seed * 2 + puff.x * 0.02) * spacing * 2.2 * part;
      const strength = Math.min(1, part * 9) * (1 - part) ** 1.7 * 0.34;
      smoke.add(puff.x + curl, puff.y - rise, spacing * (0.45 + 2.6 * part), strength, puff.seed);
    });
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, smoke, spacing } = this;
    const dials = { uWide: spacing * 0.33 };
    painter.quads('flames', rows, { to: 'light', dials });
    painter.spreadGlow('light');
    const { uGlow0, uGlow1, uGlow2 } = finishFrom('scene', GLOW.length);
    const { width, height } = this.field.size;
    const uShell = Math.max(13, Math.min(width, height) * 0.042);
    painter.cover('cake', {
      to: 'scene',
      from: { uGlow0, uGlow1, uGlow2 },
      dials: { uShell },
    });
    painter.quads('wax', rows, { to: 'scene', mix: 'over', isOnTop: true, dials });
    painter.quads('flames', rows, { to: 'scene', isOnTop: true, isSent: true, dials });
    painter.quads('smoke', smoke, { to: 'scene', mix: 'over', isOnTop: true });
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

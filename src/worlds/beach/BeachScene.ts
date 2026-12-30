import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { BEACH_FRAGMENT, SAND_FRAGMENT, TRAIL_FRAGMENT } from './beachShaders.js';
import { Tide } from './Tide.js';

/** How long the finger writes, and when it starts. */
const WRITE = { first: 0.5, lasts: 3.1, again: 0.9 };
/** Seconds of rest before a wave comes on its own. */
const CALM = 26;
const FADE_PER_SECOND = 0.12;

/** Words in wet sand. A tap brings waves that wash them out, and they are written again. */
export class BeachScene extends InkScene {
  protected readonly introSeconds = WRITE.first + WRITE.lasts;
  private written = 0;
  /** Seconds until the finger starts to write. */
  private wait = WRITE.first;
  private readonly tide = new Tide();
  private calm = 0;
  /** A tap while the words are being written calls a wave for when they are done. */
  private isCalled = false;
  private trailFrom: [number, number] | null = null;

  static create(size: WorldSize): BeachScene | null {
    const painter = Easel.create({
      targets: { trail: { scale: 2, isPair: true }, sand: { scale: 1 } },
      covers: { beach: BEACH_FRAGMENT, sand: SAND_FRAGMENT, trail: TRAIL_FRAGMENT },
    });
    return painter && new BeachScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.isCalled = true;
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!isNew) return;
    Object.assign(this, { written: 0, wait: WRITE.first });
    this.tide.smooth();
  }

  private roll(): void {
    if (this.written < 1) return;
    this.calm = 0;
    this.isCalled = false;
    // Just over the highest letter.
    const { height } = this.field.size;
    const highest = Math.min(height * 0.5, this.span.top);
    this.tide.roll(Math.min(1.02, 1 - highest / height + 0.09));
  }

  protected advance(seconds: number): void {
    const { tide, span } = this;
    const { height } = this.field.size;
    this.calm += seconds;
    if (this.isCalled || this.calm > CALM) this.roll();
    tide.step(seconds);
    // Nothing is left of them, so the sand is ready for new ones.
    const isGone = tide.isGone(1 - span.bottom / height, 1 - span.top / height);
    if (this.written >= 1 && tide.isCalm && isGone) {
      Object.assign(this, { written: 0, wait: WRITE.again });
      tide.smooth();
    }
    this.wait -= seconds;
    if (this.wait <= 0) this.written = Math.min(1, this.written + seconds / WRITE.lasts);
  }

  /** The pointer leaves a line in the sand, which the wind fills in after a while. */
  protected override stir(seconds: number): void {
    const { hand, painter, tide } = this;
    const isThere = hand.presence > 0.5;
    const [fromX, fromY] = this.trailFrom ?? [hand.x, hand.y];
    painter.cover('trail', {
      to: 'trail',
      from: { uBefore: 'trail' },
      dials: {
        uLine: new Float32Array([fromX, fromY, hand.x, hand.y]),
        uPress: isThere ? 1 : 0,
        uFade: FADE_PER_SECOND * seconds,
        uReach: tide.reach,
      },
    });
    this.trailFrom = isThere ? [hand.x, hand.y] : null;
  }

  protected override dials(): Dials {
    const { tide } = this;
    return {
      ...super.dials(),
      uWritten: this.written,
      uReach: tide.reach,
      uWorn: tide.worn,
      uDamp: tide.damp,
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter } = this;
    painter.cover('sand', { to: 'sand', from: { uTrail: 'trail' } });
    painter.cover('beach', { from: { uSand: 'sand' } });
    return painter.canvas;
  }
}

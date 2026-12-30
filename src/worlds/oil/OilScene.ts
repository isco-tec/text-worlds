import type { TextTargets } from '../../glow/sampleTargets.js';
import type { Sampling } from '../TextWorld.js';
import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { paintSky, warmColour } from './nightSky.js';
import {
  CANVAS_FRAGMENT,
  SMEAR_FRAGMENT,
  STROKE_COLOUR,
  STROKE_HEIGHT,
  STROKE_VERTEX,
} from './oilShaders.js';

interface Place {
  x: number;
  y: number;
  /** Sky, the dark line around the words, or the words. */
  kind: 'sky' | 'edge' | 'word';
}

/** Strokes for each second: at first, and later, when the painting only stays alive. */
const PACE = { first: 2700, calm: 190, mend: 900 };
const MOST_EACH_FRAME = 160;
const SKY_GAP = 0.021;
const MEND = { from: 0.75, to: 3.4 };

/** An oil painting that a brush makes while you look. Wet paint follows the finger. */
export class OilScene extends InkScene {
  override readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(3.4, fontSize * 0.021),
    jitter: 0.8,
    most: 3200,
    isInked: true,
  };
  protected readonly introSeconds = 3.3;
  private readonly rows = new Rows<8>(8, MOST_EACH_FRAME);
  private waiting: Place[] = [];
  private words: Place[] = [];
  private edges: Place[] = [];
  private due = 0;
  private step = 0;
  /** The canvas as it was painted. Another size means a new canvas. */
  private canvasKey = '';

  static create(size: WorldSize): OilScene | null {
    const painter = Easel.create({
      targets: { paint: { scale: 'sharp', isPair: true }, high: { scale: 'sharp', isPair: true } },
      covers: { smear: SMEAR_FRAGMENT, canvas: CANVAS_FRAGMENT },
      crowds: {
        colour: { vertex: STROKE_VERTEX, fragment: STROKE_COLOUR },
        height: { vertex: STROKE_VERTEX, fragment: STROKE_HEIGHT },
      },
    });
    return painter && new OilScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean, { xs, ys }: TextTargets): void {
    if (!this.ink) return;
    const old = [...this.words, ...this.edges];
    const inOrder = Array.from(xs, (x, i): Place => ({ x, y: ys[i], kind: 'word' })).sort(
      (a, b) => this.readAt(a.x, a.y) + Math.random() * 0.2 - this.readAt(b.x, b.y) - 0.1
    );
    this.words = inOrder;
    this.edges = inOrder
      .filter(({ x, y }) => this.depthAt(x, y) < this.fontSize * 0.024)
      .map((place) => ({ ...place, kind: 'edge' }));
    if (isNew) this.startOver();
    else
      this.waiting = [
        ...old.map((place): Place => ({ ...place, kind: 'sky' })),
        ...this.edges,
        ...this.words,
      ];
  }

  private get skyGap(): number {
    const { width, height } = this.field.size;
    return Math.max(13, Math.min(width, height) * SKY_GAP);
  }

  /** The whole picture: first the sky, then the words on it. */
  private startOver(): void {
    const { width, height } = this.field.size;
    const gap = this.skyGap;
    const across = Math.ceil(width / gap) + 2;
    const sky = Array.from({ length: across * (Math.ceil(height / gap) + 2) }, (_, i): Place => {
      const [column, row] = [i % across, Math.floor(i / across)];
      const jitter = (): number => (Math.random() - 0.5) * gap;
      return { x: (column - 0.5) * gap + jitter(), y: (row - 0.5) * gap + jitter(), kind: 'sky' };
    });
    const mixed = sky.map((place) => ({ place, at: Math.random() })).sort((a, b) => a.at - b.at);
    this.waiting = [...mixed.map(({ place }) => place), ...this.edges, ...this.words];
    ['paint', 'high'].forEach((name) => this.painter.wipe(name));
    this.canvasKey = this.sizeKey;
  }

  private get sizeKey(): string {
    const { canvas } = this.painter;
    return `${canvas.width}x${canvas.height}`;
  }

  protected advance(seconds: number): void {
    this.step = seconds;
    if (this.canvasKey !== this.sizeKey && this.words.length > 0) this.startOver();
    const mending = this.taps.find(({ age }) => age > MEND.from && age < MEND.to);
    const pace = this.waiting.length > 0 ? PACE.first : mending ? PACE.mend : PACE.calm;
    this.due = Math.min(MOST_EACH_FRAME, this.due + pace * seconds);
    this.rows.clear();
    for (; this.due >= 1; this.due -= 1)
      this.addStroke(this.waiting.shift() ?? this.pickPlace(mending));
  }

  /** A stroke that keeps the painting alive, mostly where it was smeared. */
  private pickPlace(near?: { x: number; y: number }): Place {
    const { width, height } = this.field.size;
    const { words, fontSize, hand } = this;
    const at = near ?? (hand.presence > 0.3 && Math.random() < 0.6 ? hand : null);
    const spread = fontSize * 0.55;
    if (words.length > 0 && Math.random() < 0.62) {
      const places = at
        ? words.filter(({ x, y }) => Math.hypot(x - at.x, y - at.y) < spread)
        : words;
      if (places.length > 0) return places[Math.floor(Math.random() * places.length)];
    }
    const x = at ? at.x + (Math.random() * 2 - 1) * spread : Math.random() * width;
    const y = at ? at.y + (Math.random() * 2 - 1) * spread : Math.random() * height;
    // The sky must not cover the words.
    return { x, y, kind: this.depthAt(x, y) > -this.skyGap * 1.2 ? 'word' : 'sky' };
  }

  private addStroke({ x, y, kind }: Place): void {
    const { rows, fontSize, time } = this;
    const { width, height } = this.field.size;
    const seed = Math.random();
    if (kind === 'sky') {
      const { way, colour } = paintSky(x, y, width, height, time);
      rows.add(x, y, way + (seed - 0.5) * 0.3, seed, ...colour, this.skyGap * (1.5 + seed * 0.7));
      return;
    }
    if (this.depthAt(x, y) < 0) return;
    const reach = Math.max(2, fontSize * 0.018);
    const slopeX = this.depthAt(x + reach, y) - this.depthAt(x - reach, y);
    const slopeY = this.depthAt(x, y + reach) - this.depthAt(x, y - reach);
    const isFlat = Math.hypot(slopeX, slopeY) < reach * 0.4;
    const way =
      (isFlat ? seed * 0.6 - 0.9 : Math.atan2(slopeX, -slopeY)) + (Math.random() - 0.5) * 0.35;
    if (kind === 'edge') {
      const far = Math.hypot(slopeX, slopeY) + 1e-3;
      const out = fontSize * 0.022;
      const tint = 0.6 + 0.6 * seed;
      rows.add(
        x - (slopeX / far) * out,
        y - (slopeY / far) * out,
        way,
        seed,
        0.03 * tint,
        0.05 * tint,
        0.17 * tint,
        fontSize * 0.05
      );
      return;
    }
    const colour = warmColour(Math.round(this.letterAt(x, y)));
    rows.add(x, y, way, seed, ...colour, fontSize * (0.032 + 0.016 * seed));
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, step, hand, taps } = this;
    const isSmeared =
      (hand.presence > 0.05 && Math.hypot(hand.vx, hand.vy) > 20) || (taps[0]?.age ?? 9) < 0.9;
    if (isSmeared && step > 0)
      ['paint', 'high'].forEach((name) =>
        painter.cover('smear', {
          to: name,
          from: { uSheet: name },
          dials: { uStep: Math.min(0.03, step) },
        })
      );
    if (rows.count > 0) {
      const dials = { uWide: 0.27 };
      painter.quads('colour', rows, { to: 'paint', mix: 'over', isOnTop: true, dials });
      painter.quads('height', rows, {
        to: 'high',
        mix: 'over',
        isOnTop: true,
        isSent: true,
        dials,
      });
    }
    painter.cover('canvas', { from: { uPaint: 'paint', uHigh: 'high' } });
    return painter.canvas;
  }
}

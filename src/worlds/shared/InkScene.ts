import type { InkMap, Letter } from '../../glow/inkMap.js';
import type { TextTargets } from '../../glow/sampleTargets.js';
import type { Letters, Sampling, WorldStep } from '../TextWorld.js';
import { DustField } from './DustField.js';
import type { Easel, Dials } from './Easel.js';
import { WorldScene, type WorldSize } from './WorldScene.js';

/** Taps that a shader is told about at the same time. */
export const TAPS = 4;
const LONG_AGO = 1000;
/** Seconds for old words to turn into new ones. */
const CHANGE_SECONDS = 0.55;
/** How quickly the smoothed pointer follows the real one, per second. */
const FOLLOW = 14;

interface Tap {
  x: number;
  y: number;
  age: number;
  seed: number;
}

export interface Span {
  left: number;
  right: number;
  top: number;
  bottom: number;
  wide: number;
  high: number;
}

/** A pointer that glides, and fades in and out. */
export interface Hand {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** From 0, gone, to 1. */
  presence: number;
}

/** A world that draws its words as a material, from the map of the letters. */
export abstract class InkScene<Field extends DustField = DustField> extends WorldScene<Easel> {
  readonly field: Field;
  /** A few places in the letters are enough here. The map says the rest. */
  readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(5, fontSize * 0.05),
    jitter: 0.8,
    most: 1500,
    isInked: true,
  };
  /** Seconds since the words started to come. */
  protected age = 0;
  protected changeAge = LONG_AGO;
  protected letters: readonly Letter[] = [];
  protected isRightToLeft = false;
  protected taps: readonly Tap[] = [];
  protected ink: InkMap | null = null;
  protected hand: Hand = { x: 0, y: 0, vx: 0, vy: 0, presence: 0 };
  /** Seconds until the words are there. */
  protected abstract readonly introSeconds: number;

  /** Worlds that move particles of their own bring a field for them. */
  constructor(size: WorldSize, painter: Easel, field?: Field) {
    super(size, painter);
    this.field = field ?? (new DustField(size) as Field);
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    super.setTargets(targets, isSameText, letters);
    const isNew = this.field.count === 0;
    this.field.setTargets(targets);
    this.painter.setFontSize(letters.fontSize);
    this.isRightToLeft = letters.direction === 'rtl';
    const { ink } = letters;
    if (ink && !(isSameText && this.ink)) {
      this.ink = ink;
      this.letters = ink.letters;
      this.painter.setInk(ink, isNew);
    }
    if (isNew) this.age = 0;
    this.changeAge = isNew || isSameText ? LONG_AGO : 0;
    this.lettersChanged(isNew, targets);
  }

  burst(x: number, y: number): void {
    this.taps = [{ x, y, age: 0, seed: Math.random() }, ...this.taps].slice(0, TAPS);
  }

  /** For a world that keeps something of its own for each letter. */
  protected lettersChanged(_isNew: boolean, _targets: TextTargets): void {
    // Most worlds only need the map.
  }

  protected move(seconds: number, step: WorldStep): void {
    this.age += seconds;
    this.changeAge += seconds;
    this.taps = this.taps.map((tap) => ({ ...tap, age: tap.age + seconds }));
    this.hand = follow(this.hand, step.pointer, seconds);
    this.field.isFormed = this.age > this.introSeconds;
    this.advance(seconds);
    this.painter.start(this.dials());
    this.stir(seconds);
  }

  /** For a world with something that grows from frame to frame on the graphics chip. */
  protected stir(_seconds: number): void {
    // Most worlds have none.
  }

  /** Moves what the world has of its own. */
  protected abstract advance(seconds: number): void;

  /** How deep inside a letter a place is, in screen pixels. Below 0 outside. */
  protected depthAt(x: number, y: number): number {
    return this.readInk(x, y, 0) ?? -LONG_AGO;
  }

  /** The letter nearest to a place. */
  protected letterAt(x: number, y: number): number {
    return this.readInk(x, y, 1) ?? 0;
  }

  /** When a place is read, from 0 to 1. */
  protected readAt(x: number, y: number): number {
    return this.readInk(x, y, 2) ?? 0;
  }

  private readInk(x: number, y: number, channel: number): number | null {
    if (!this.ink) return null;
    const { data, width, height, cell } = this.ink;
    const column = Math.min(width - 1, Math.max(0, Math.floor(x / cell)));
    const row = Math.min(height - 1, Math.max(0, Math.floor(y / cell)));
    return data[(row * width + column) * 4 + channel];
  }

  /** The box around all of the words: its edges, and half its size. */
  protected get span(): Span {
    const { letters, field, area } = this;
    if (letters.length === 0) {
      const middle = field.size.height / 2;
      return { left: area.left, right: area.left, top: middle, bottom: middle, wide: 0, high: 0 };
    }
    const left = Math.min(...letters.map((letter) => letter.left));
    const right = Math.max(...letters.map((letter) => letter.right));
    const top = Math.min(...letters.map((letter) => letter.top));
    const bottom = Math.max(...letters.map((letter) => letter.bottom));
    return { left, right, top, bottom, wide: (right - left) / 2, high: (bottom - top) / 2 };
  }

  protected dials(): Dials {
    const { hand, taps, fontSize, span } = this;
    const uTaps = new Float32Array(TAPS * 4);
    for (let i = 0; i < TAPS; i++) {
      const { x, y, age, seed } = taps[i] ?? { x: 0, y: 0, age: LONG_AGO, seed: 0 };
      uTaps.set([x, y, age, seed], i * 4);
    }
    const change = Math.min(1, this.changeAge / CHANGE_SECONDS);
    return {
      uTime: this.time,
      uAge: this.age,
      uChange: change * change * (3 - 2 * change),
      uFont: fontSize,
      uSpan: [span.wide, span.high],
      uLetterCount: Math.max(1, this.letters.length),
      uHand: new Float32Array([hand.x, hand.y, hand.presence, 0]),
      uSwipe: [hand.vx, hand.vy],
      uTaps,
    };
  }
}

function follow(hand: Hand, pointer: { x: number; y: number } | null, seconds: number): Hand {
  const pull = 1 - Math.exp(-FOLLOW * seconds);
  const presence =
    hand.presence + ((pointer ? 1 : 0) - hand.presence) * (1 - Math.exp(-6 * seconds));
  if (!pointer) return { ...hand, vx: hand.vx * (1 - pull), vy: hand.vy * (1 - pull), presence };
  // It appears where it is, instead of sliding in from the last place it was seen.
  const from = hand.presence < 0.02 ? pointer : hand;
  const x = from.x + (pointer.x - from.x) * pull;
  const y = from.y + (pointer.y - from.y) * pull;
  const rate = seconds > 0 ? 1 / seconds : 0;
  return {
    x,
    y,
    vx: hand.vx + ((x - from.x) * rate - hand.vx) * pull,
    vy: hand.vy + ((y - from.y) * rate - hand.vy) * pull,
    presence,
  };
}

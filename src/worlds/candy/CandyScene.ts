import type { TextTargets } from '../../glow/sampleTargets.js';
import { Rows } from '../shared/Rows.js';
import { SpritePainter } from '../shared/SpritePainter.js';
import { WorldScene, type WorldSize } from '../shared/WorldScene.js';
import type { Letters, Sampling, WorldStep } from '../TextWorld.js';
import { CandyField, DOING, MOST_POURED } from './CandyField.js';
import {
  CANDIES,
  CANDY_COLOURS,
  CANDY_FRAGMENT,
  CANDY_VERTEX,
  SHOP_BACKDROP,
} from './candyShaders.js';

/** What is in the mix. A kind that is here twice comes up twice as often. */
const MIX = [
  CANDIES.gumball,
  CANDIES.gumball,
  CANDIES.gumball,
  CANDIES.jelly,
  CANDIES.jelly,
  CANDIES.striped,
  CANDIES.mint,
  CANDIES.sprinkles,
];
const POURED_MIX = [...MIX, CANDIES.wrapped, CANDIES.wrapped, CANDIES.wrapped, CANDIES.mint];
const HANDFUL = 16;

interface Look {
  kind: number;
  colour: number;
  tilt: number;
}

const pickLook = (mix: readonly number[]): Look => ({
  kind: mix[Math.floor(Math.random() * mix.length)],
  colour: Math.floor(Math.random() * CANDY_COLOURS),
  tilt: (Math.random() - 0.5) * 2.4,
});

/** Runs the sweet shop: candy words, the ones that are poured, and the shelves behind. */
export class CandyScene extends WorldScene<SpritePainter> {
  readonly field: CandyField;
  readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(4.2, fontSize * 0.052),
    jitter: 0.45,
    most: 1800,
  };
  private readonly sprites = new Rows(8, MOST_POURED + 1);
  private looks: Look[] = [];
  private lean = 0;
  private lastX: number | null = null;

  static create(size: WorldSize): CandyScene | null {
    const painter = SpritePainter.create({
      backdrop: SHOP_BACKDROP,
      backdropScale: 1.5,
      vertex: CANDY_VERTEX,
      fragment: CANDY_FRAGMENT,
    });
    return painter && new CandyScene(size, painter);
  }

  private constructor(size: WorldSize, painter: SpritePainter) {
    super(size, painter);
    this.field = new CandyField(size);
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    super.setTargets(targets, isSameText, letters);
    this.field.setLetters(letters.spacing, letters.direction === 'rtl');
    this.field.setTargets(targets, isSameText);
    const { count } = this.field;
    this.looks = Array.from({ length: count + MOST_POURED }, (_, i) =>
      pickLook(i < count ? MIX : POURED_MIX)
    );
    this.sprites.resize(this.looks.length + 1);
  }

  burst(x: number, y: number): void {
    this.field.knock(x, y, Math.max(60, this.fontSize * 0.42));
    this.field.pour(x, y, HANDFUL);
  }

  protected move(seconds: number, { elapsedMs, pointer }: WorldStep): void {
    const moved = pointer && this.lastX !== null ? pointer.x - this.lastX : 0;
    this.lastX = pointer?.x ?? null;
    // The lollipop's stick trails behind the finger.
    const goal = Math.max(-0.9, Math.min(0.9, moved * 0.05)) - 0.35;
    this.lean += (goal - this.lean) * Math.min(1, seconds * 9);
    this.field.step(elapsedMs, pointer);
  }

  protected paint(isPointerShown: boolean): HTMLCanvasElement {
    const { field, sprites, looks, pointer, time } = this;
    const { x, y, radius, roll, doing, total } = field;
    sprites.clear();
    const add = (i: number): void => {
      const { kind, colour, tilt } = looks[i];
      sprites.add(x[i], y[i], radius[i], kind, roll[i], colour, tilt, field.solidity(i));
    };
    for (let i = 0; i < total; i++) if (doing[i] === DOING.held) add(i);
    const held = sprites.count;
    // Whatever moves is in front of what stays.
    for (let i = 0; i < total; i++)
      if (doing[i] !== DOING.held && doing[i] !== DOING.waiting) add(i);
    if (isPointerShown && pointer)
      sprites.add(pointer.x, pointer.y, field.fingerRadius, CANDIES.lollipop, this.lean, 0, 0, 1);
    return this.painter.draw(
      sprites,
      [
        { start: 0, count: held, hasShadow: true },
        { start: held, count: sprites.count - held, hasShadow: true },
      ],
      { uTime: time }
    );
  }
}

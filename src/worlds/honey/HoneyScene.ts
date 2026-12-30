import type { Area } from '../../glow/GlowField.js';
import type { TextTargets } from '../../glow/sampleTargets.js';
import { LiquidPainter } from '../shared/LiquidPainter.js';
import { Rows } from '../shared/Rows.js';
import { FULL_FONT_SIZE, WorldScene, type WorldSize } from '../shared/WorldScene.js';
import type { Letters, Sampling, WorldStep } from '../TextWorld.js';
import { Bees } from './Bees.js';
import { findEdges, Drips } from '../shared/Drips.js';
import { HoneyField } from './HoneyField.js';
import { FINISH_FRAGMENT, WALL_FRAGMENT } from './honeyShaders.js';

/** Blobs for drips, threads and drops, on top of the ones in the letters. */
const MOST_LOOSE_BLOBS = 4500;
/** A blob in a letter reaches this many times the distance to the next one. */
const BLOB_REACH = 2.1;
/** Where a lone blob is seen to end, as a part of how far it reaches. */
const SEEN_PART = 0.541;
/** How many places on the letters bees choose from. */
const BEE_PLACES = 60;

/** Sizes that follow the screen's short side. */
const CELL = { share: 0.135, smallest: 46, largest: 104 };
const HALF_BEE = { share: 0.034, smallest: 14, largest: 30 };
const sizeOn = ({ width, height }: WorldSize, { share, smallest, largest }: typeof CELL): number =>
  Math.min(largest, Math.max(smallest, Math.min(width, height) * share));

/** Runs the honey world: the letters, what drips and stretches from them, and drawing it all. */
export class HoneyScene extends WorldScene<LiquidPainter> {
  readonly field: HoneyField;
  readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(2.4, fontSize * 0.018),
    jitter: 0.25,
    most: 7000,
  };
  private readonly drips = new Drips();
  private readonly bees = new Bees();
  private readonly blobs = new Rows(4, MOST_LOOSE_BLOBS);

  static create(size: WorldSize): HoneyScene | null {
    const painter = LiquidPainter.create({
      wall: WALL_FRAGMENT,
      wallDials: (width, height) => ({ uCell: sizeOn({ width, height }, CELL) }),
      finish: FINISH_FRAGMENT,
    });
    return painter && new HoneyScene(size, painter);
  }

  private constructor(size: WorldSize, painter: LiquidPainter) {
    super(size, painter);
    this.field = new HoneyField(size);
  }

  override setArea(area: Area): void {
    super.setArea(area);
    this.field.setArea(area);
    this.bees.setArea(area);
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    super.setTargets(targets, isSameText, letters);
    const { direction, fontSize, spacing } = letters;
    this.field.setLetters(fontSize, direction === 'rtl');
    this.field.setTargets(targets, isSameText);
    this.painter.setFontSize(fontSize);
    this.drips.setEdges(findEdges(targets.xs, targets.ys, spacing), fontSize);
    const visits = Math.max(1, Math.floor(targets.xs.length / BEE_PLACES));
    this.bees.setFlowers(
      Array.from(targets.xs, (x, i) => ({ x, y: targets.ys[i] })).filter((_, i) => i % visits === 0)
    );
    this.blobs.resize(targets.xs.length + MOST_LOOSE_BLOBS);
  }

  /** On a letter honey splashes. On the wall it leaves a spoonful that runs down. */
  burst(x: number, y: number): void {
    this.bees.scare(x, y, 2);
    if (this.field.burst(x, y)) this.drips.splash(x, y, 9);
    else this.drips.dollop(x, y);
  }

  protected move(seconds: number, { elapsedMs, pointer }: WorldStep): void {
    const { field, drips } = this;
    field.step(elapsedMs, pointer);
    for (const { x, y, toX, toY } of field.threads.takeSnaps()) drips.splash(x, y, 5, toX, toY);
    drips.step(seconds, field.isFormed, field.size.height);
    this.bees.step(seconds, pointer);
  }

  protected paint(isPointerShown: boolean): HTMLCanvasElement {
    const { time, blobs } = this;
    this.collect(isPointerShown);
    return this.painter.draw(blobs, {
      uTime: time,
      uLamp: [0.5 + 0.2 * Math.sin(time * 0.21), 0.56 + 0.12 * Math.cos(time * 0.17)],
      uBees: this.bees.toNumbers(),
      uBeeSize: sizeOn(this.field.size, HALF_BEE),
    });
  }

  private collect(isPointerShown: boolean): void {
    const { field, spacing, pointer, blobs } = this;
    const { x, y, scale, count } = field;
    const reach = spacing * BLOB_REACH;
    // Together, neighbors in the middle of a letter add up to 1.
    const weight = 3 / (Math.PI * BLOB_REACH ** 2);
    blobs.clear();
    for (let i = 0; i < count; i++)
      if (scale[i] > 0) blobs.add(x[i], y[i], reach * Math.sqrt(scale[i]), weight);

    const addLoose = (atX: number, atY: number, radius: number, part = 1): void =>
      blobs.add(atX, atY, radius / SEEN_PART, part);
    this.drips.draw(addLoose);
    field.threads.draw(addLoose);
    field.pour.draw(field.seconds, this.fontSize, addLoose);
    if (isPointerShown && pointer)
      addLoose(pointer.x, pointer.y, 5 + 9 * Math.min(1, this.fontSize / FULL_FONT_SIZE));
  }
}

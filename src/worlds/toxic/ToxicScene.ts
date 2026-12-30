import type { TextTargets } from '../../glow/sampleTargets.js';
import { Drips, findEdges } from '../shared/Drips.js';
import { LiquidPainter } from '../shared/LiquidPainter.js';
import { Rows } from '../shared/Rows.js';
import { WorldScene, type WorldSize } from '../shared/WorldScene.js';
import type { Letters, Sampling, WorldStep } from '../TextWorld.js';
import { ToxicBubbles } from './ToxicBubbles.js';
import { ToxicField } from './ToxicField.js';
import { LAB_WALL, TOXIC_FINISH } from './toxicShaders.js';

const MOST_LOOSE_BLOBS = 3600;
/** A blob in a letter reaches this many times the distance to the next one. */
const BLOB_REACH = 2.1;
/** Where a lone blob is seen to end, as a part of how far it reaches. */
const SEEN_PART = 0.541;
/** Acid is thinner than honey, so it drips this many times faster. */
const DRIP_SPEED = 1.9;

/** Runs the lab: acid words, what drips and boils off them, and the wall they light up. */
export class ToxicScene extends WorldScene<LiquidPainter> {
  readonly field: ToxicField;
  readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(2.4, fontSize * 0.018),
    jitter: 0.25,
    most: 7000,
  };
  private readonly drips = new Drips();
  private readonly bubbles = new ToxicBubbles();
  private readonly blobs = new Rows(4, MOST_LOOSE_BLOBS);

  static create(size: WorldSize): ToxicScene | null {
    const painter = LiquidPainter.create({ wall: LAB_WALL, finish: TOXIC_FINISH });
    return painter && new ToxicScene(size, painter);
  }

  private constructor(size: WorldSize, painter: LiquidPainter) {
    super(size, painter);
    this.field = new ToxicField(size);
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    super.setTargets(targets, isSameText, letters);
    const { direction, fontSize, spacing } = letters;
    this.field.setLetters(fontSize, spacing, direction === 'rtl');
    this.field.setTargets(targets, isSameText);
    this.painter.setFontSize(fontSize);
    this.drips.setEdges(findEdges(targets.xs, targets.ys, spacing), fontSize);
    // Turned upside down, the lowest places are the highest ones.
    const tops = findEdges(
      targets.xs,
      targets.ys.map((y) => -y),
      spacing
    );
    this.bubbles.setPlaces(
      tops.map(({ x, y }) => ({ x, y: -y })),
      fontSize
    );
    this.blobs.resize(targets.xs.length + MOST_LOOSE_BLOBS);
  }

  /** A letter melts. On the wall, a splash of acid runs down. */
  burst(x: number, y: number): void {
    this.bubbles.fizz(x, y, 6);
    if (this.field.melt(x, y)) this.drips.splash(x, y, 14);
    else this.drips.dollop(x, y);
  }

  protected move(seconds: number, { elapsedMs, pointer }: WorldStep): void {
    const { field, drips, bubbles } = this;
    field.step(elapsedMs, pointer);
    drips.step(seconds * DRIP_SPEED, field.isFormed, field.size.height);
    for (const { x, y } of bubbles.step(seconds, field.isFormed)) drips.splash(x, y, 2);
  }

  protected paint(isPointerShown: boolean): HTMLCanvasElement {
    this.collect(isPointerShown);
    return this.painter.draw(this.blobs, {
      uTime: this.time,
      uFloating: this.bubbles.toNumbers(),
    });
  }

  private collect(isPointerShown: boolean): void {
    const { field, spacing, pointer, blobs } = this;
    const { x, y, stray, count } = field;
    const together = 3 / (Math.PI * BLOB_REACH ** 2);
    const [near, alone] = [spacing * BLOB_REACH, (spacing * 1.15) / SEEN_PART];
    blobs.clear();
    for (let i = 0; i < count; i++) {
      if (!field.isShown(i)) continue;
      // A bit on its own has to be seen without the help of its neighbors.
      const off = stray[i];
      blobs.add(x[i], y[i], near + (alone - near) * off, together + (0.72 - together) * off);
    }
    const addLoose = (atX: number, atY: number, radius: number, part = 1): void =>
      blobs.add(atX, atY, radius / SEEN_PART, part);
    this.drips.draw(addLoose);
    this.bubbles.draw(addLoose);
    if (isPointerShown && pointer) addLoose(pointer.x, pointer.y, 5 + 9 * this.unit);
  }
}

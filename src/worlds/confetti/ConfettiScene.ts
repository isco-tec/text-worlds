import type { Area } from '../../glow/GlowField.js';
import type { TextTargets } from '../../glow/sampleTargets.js';
import { Rows } from '../shared/Rows.js';
import { SpritePainter } from '../shared/SpritePainter.js';
import { WorldScene, type WorldSize } from '../shared/WorldScene.js';
import type { Letters, Sampling, WorldStep } from '../TextWorld.js';
import { ConfettiAir, pickKind } from './ConfettiAir.js';
import { ConfettiField } from './ConfettiField.js';
import {
  FOILS,
  kindOf,
  PAPER_FRAGMENT,
  PAPER_VERTEX,
  PARTY_BACKDROP,
  SHAPES,
} from './confettiShaders.js';

/** Pieces in the air, on top of the ones in the letters. */
const MOST_IN_AIR = 1100;
/** Half the length of a piece in a letter, for each pixel to the next one. */
const PIECE_SIZE = 1.12;

/** Runs the party: paper words, paper in the air, and the room around them. */
export class ConfettiScene extends WorldScene<SpritePainter> {
  readonly field: ConfettiField;
  readonly sampling: Sampling = {
    spacingFor: (fontSize) => Math.max(2.8, fontSize * 0.027),
    jitter: 0.9,
    most: 6000,
  };
  private readonly air = new ConfettiAir();
  private readonly sprites = new Rows(8, MOST_IN_AIR);
  private kinds = new Float32Array();
  /** How excited the room is, from 0 to 1. A popper lights it up. */
  private cheer = 0;
  private cannonsFired = 0;

  static create(size: WorldSize): ConfettiScene | null {
    const painter = SpritePainter.create({
      backdrop: PARTY_BACKDROP,
      backdropScale: 2,
      vertex: PAPER_VERTEX,
      fragment: PAPER_FRAGMENT,
    });
    return painter && new ConfettiScene(size, painter);
  }

  private constructor(size: WorldSize, painter: SpritePainter) {
    super(size, painter);
    this.field = new ConfettiField(size);
  }

  override setArea(area: Area): void {
    super.setArea(area);
    this.field.setArea(area);
  }

  override setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void {
    super.setTargets(targets, isSameText, letters);
    if (this.field.count === 0) this.cannonsFired = 0;
    this.field.setLetters(letters.fontSize, letters.direction === 'rtl');
    this.field.setTargets(targets, isSameText);
    this.kinds = Float32Array.from(targets.xs, pickKind);
    this.sprites.resize(targets.xs.length + MOST_IN_AIR);
  }

  burst(x: number, y: number): void {
    this.cheer = 1;
    this.field.burst(x, y);
    this.air.pop(x, y, this.unit);
  }

  protected move(seconds: number, { elapsedMs, pointer }: WorldStep): void {
    const { field, air } = this;
    field.step(elapsedMs, pointer);
    this.cheer *= Math.exp(-1.6 * seconds);
    this.fireCannons();
    air.step(seconds, field.size, this.unit);
  }

  protected paint(isPointerShown: boolean): HTMLCanvasElement {
    const { sprites, air, pointer, time, unit } = this;
    sprites.clear();
    air.drawFar(sprites);
    const far = sprites.count;
    this.drawWords();
    const words = sprites.count;
    air.drawNear(sprites);
    if (isPointerShown && pointer) {
      const star = kindOf(SHAPES.star, FOILS.gold);
      const size = 13 + 8 * unit;
      sprites.add(pointer.x, pointer.y, size, star, 0.3, Math.sin(time * 2) * 0.7, time, 0);
    }
    const layers = [
      { start: 0, count: far },
      { start: far, count: words - far, hasShadow: true },
      { start: words, count: sprites.count - words, hasShadow: true },
    ];
    return this.painter.draw(sprites, layers, { uTime: time, uCheer: this.cheer });
  }

  private drawWords(): void {
    const { field, sprites, kinds, spacing } = this;
    const { x, y, turn, seed, count } = field;
    const size = spacing * PIECE_SIZE;
    for (let i = 0; i < count; i++) {
      if (!field.isBorn(i)) continue;
      const at = i * 3;
      const own = size * (0.8 + 0.45 * seed[i]);
      sprites.add(x[i], y[i], own, kinds[i], turn[at], turn[at + 1], turn[at + 2], 0);
    }
  }

  /** The cannons that bring the words throw some paper of their own too. */
  private fireCannons(): void {
    const { field, air, cannonsFired } = this;
    const next = field.cannons[cannonsFired];
    if (!next || field.count === 0 || field.seconds < next.at) return;
    this.cannonsFired += 1;
    if (field.isFormed) return;
    this.cheer = 1;
    const aimX = field.size.width / 2 - next.x;
    air.pop(next.x, next.y, 1.5, { count: 70, aimX, aimY: -field.size.height * 0.9 });
  }
}

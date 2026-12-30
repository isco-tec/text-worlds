import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { DOMINO_FRAGMENT, DOMINO_VERTEX, TABLE_FRAGMENT } from './dominoShaders.js';
import { layTiles, type Tile } from '../shared/layTiles.js';

interface Domino extends Tile {
  seed: number;
  /** When it is put on the table. */
  bornAt: number;
  /** When the one before it hits it. */
  hitAt: number;
  /** When it stands up again. */
  upAt: number;
}

const MOST_TILES = 900;
const SETTING = { first: 0.35, lasts: 3 };
const FALL_SECONDS = 0.36;
const DOWN = 1.24;
/** Seconds from one tile to the next in a falling row. */
const CHAIN = 0.042;
const STAY_DOWN = 1.5;
const RISE_SECONDS = 0.45;
const FACES = [1, 2, 3];

/** Rows of dominoes in the shape of words. One push, and they fall in a chain. */
export class DominoScene extends InkScene {
  protected readonly introSeconds = SETTING.first + SETTING.lasts + 0.5;
  private tiles: Domino[] = [];
  private readonly rows = new Rows<8>(8, MOST_TILES);

  static create(size: WorldSize): DominoScene | null {
    const painter = Easel.create({
      covers: { table: TABLE_FRAGMENT },
      crowds: { tiles: { vertex: DOMINO_VERTEX, fragment: DOMINO_FRAGMENT } },
    });
    return painter && new DominoScene(size, painter);
  }

  private get gap(): number {
    return Math.max(5, this.fontSize * 0.036);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink) return;
    const laid = layTiles(this.ink, this.gap, MOST_TILES);
    const { first, lasts } = isNew ? SETTING : { first: 0, lasts: 0.8 };
    this.tiles = laid.map((tile, i) => ({
      ...tile,
      seed: (tile.row * 0.37 + tile.place * 0.021) % 1,
      bornAt: this.age + first + (i / laid.length) * lasts,
      hitAt: Infinity,
      upAt: Infinity,
    }));
  }

  /** The nearest tile falls, and takes the rest of its row with it. Other rows get a push too. */
  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.push(x, y, this.fontSize * 2.4);
  }

  private push(x: number, y: number, reach: number): void {
    const { age } = this;
    const nearest = new Map<number, { place: number; far: number }>();
    this.tiles.forEach(({ x: tx, y: ty, row, place }) => {
      const far = Math.hypot(tx - x, ty - y);
      if (far < (nearest.get(row)?.far ?? reach)) nearest.set(row, { place, far });
    });
    this.tiles.forEach((tile) => {
      const start = nearest.get(tile.row);
      if (!start || tile.place < start.place || tile.hitAt !== Infinity) return;
      tile.hitAt = age + start.far / (this.fontSize * 3.2) + (tile.place - start.place) * CHAIN;
      tile.upAt = tile.hitAt + STAY_DOWN + tile.seed * 0.1;
    });
    // What stands before the push falls the other way around, a moment later.
    this.tiles.forEach((tile) => {
      const start = nearest.get(tile.row);
      if (!start || tile.hitAt !== Infinity) return;
      tile.hitAt =
        age + start.far / (this.fontSize * 3.2) + 0.25 + (start.place - tile.place) * CHAIN;
      tile.upAt = tile.hitAt + STAY_DOWN;
    });
  }

  private tilt(tile: Domino): number {
    const { age } = this;
    const since = age - tile.hitAt;
    if (since < 0) return 0;
    if (age > tile.upAt) {
      const up = Math.min(1, (age - tile.upAt) / RISE_SECONDS);
      if (up >= 1) {
        tile.hitAt = Infinity;
        tile.upAt = Infinity;
      }
      return DOWN * (1 - up * up * (3 - 2 * up));
    }
    const part = Math.min(1, since / FALL_SECONDS);
    // Falls faster and faster, and bounces once on the one in front of it.
    const bounce =
      part >= 1
        ? Math.exp(-(since - FALL_SECONDS) * 14) * 0.09 * Math.sin((since - FALL_SECONDS) * 38)
        : 0;
    return DOWN * (part ** 2.2 - Math.abs(bounce));
  }

  protected advance(): void {
    const { rows, tiles, age, hand, gap } = this;
    const isTouching = hand.presence > 0.5 && Math.hypot(hand.vx, hand.vy) > 120;
    if (isTouching && this.depthAt(hand.x, hand.y) > 0) this.push(hand.x, hand.y, gap * 2);
    rows.clear();
    const drop = gap * 7;
    [...tiles]
      .sort((a, b) => a.y - b.y)
      .forEach((tile) => {
        const born = (age - tile.bornAt) / 0.28;
        if (born <= 0) return;
        const land = Math.min(1, born);
        rows.add(
          tile.x,
          tile.y - drop * (1 - land) ** 2,
          tile.way,
          this.tilt(tile),
          tile.seed,
          Math.min(1, 0.3 + 0.7 * land)
        );
      });
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, gap } = this;
    const uBox: readonly [number, number, number] = [gap * 0.24, gap * 0.92, gap * 2.05];
    painter.cover('table');
    painter.quads('tiles', rows, { mix: 'over', isOnTop: true, dials: { uBox, uFace: 0 } });
    // Tile after tile from back to front, so that each covers the ones behind it.
    FACES.forEach((uFace) =>
      painter.quads('tiles', rows, {
        mix: 'over',
        isOnTop: true,
        isSent: true,
        dials: { uBox, uFace },
      })
    );
    return painter.canvas;
  }
}

import { Easel, type Dials } from '../shared/Easel.js';
import { finishFrom, finishShader } from '../shared/finish.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { CellGrid } from './CellGrid.js';
import { LIFE_FRAGMENT } from './lifeShaders.js';

const GLOW = [0.02, 0.08, 0.32];
const STEPS_PER_SECOND = 11;
const CELL = 0.0235;
const MOST_CELLS = 26_000;
/** Steps before the first letter comes home, and until the last one does. */
const COME = { first: 6, lasts: 20 };
const FREE_STEPS = 32;
const GLIDER_EVERY = 0.55;

/** The Game of Life under glass. The words are cells that stay at home, until you wake them. */
export class LifeScene extends InkScene {
  protected readonly introSeconds = 3;
  private grid: CellGrid | null = null;
  private cell = 8;
  private due = 0;
  private gliderIn = 1.5;
  private isChanged = true;

  static create(size: WorldSize): LifeScene | null {
    const painter = Easel.create({
      targets: { scene: { scale: 'sharp' } },
      covers: {
        life: LIFE_FRAGMENT,
        finish: finishShader({ glow: [0.2, 0.2, 0.24], exposure: 1.15, corners: 0.45 }),
      },
      glow: GLOW,
    });
    return painter && new LifeScene(size, painter);
  }

  protected override lettersChanged(): void {
    if (!this.ink) return;
    const { width, height } = this.field.size;
    const cell = Math.max(3.5, this.fontSize * CELL, Math.sqrt((width * height) / MOST_CELLS));
    const [columns, rows] = [Math.ceil(width / cell), Math.ceil(height / cell)];
    const isFirst = this.grid?.columns !== columns || this.grid.rows !== rows;
    const grid = isFirst || !this.grid ? new CellGrid(columns, rows) : this.grid;
    this.grid = grid;
    this.cell = cell;
    const middle = (i: number): [number, number] => [
      ((i % columns) + 0.5) * cell,
      (Math.floor(i / columns) + 0.5) * cell,
    ];
    const home = new Uint8Array(columns * rows).map((_, i) => {
      const [x, y] = middle(i);
      return this.depthAt(x, y) > 0 ? Math.round(this.letterAt(x, y)) + 1 : 0;
    });
    grid.setHome(home, (i) =>
      isFirst
        ? COME.first + this.readAt(...middle(i)) * COME.lasts + Math.random() * 5
        : Math.random() * 6
    );
    if (isFirst) this.sow(grid);
  }

  /** Life everywhere at the start, most of which dies soon. */
  private sow(grid: CellGrid): void {
    const { columns, rows } = grid;
    for (let i = 0; i < columns * rows * 0.13; i++)
      grid.seed(Math.floor(Math.random() * columns), Math.floor(Math.random() * rows));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { grid, cell, fontSize } = this;
    if (!grid) return;
    const [column, row] = [x / cell, y / cell];
    grid.free(column, row, (fontSize * 0.32) / cell, FREE_STEPS);
    for (let i = 0; i < 6; i++) this.sendGlider(grid, Math.floor(column), Math.floor(row));
  }

  private sendGlider(grid: CellGrid, column: number, row: number): void {
    const spread = Math.ceil((this.fontSize * 0.4) / this.cell);
    const shift = (): number => Math.round((Math.random() * 2 - 1) * spread);
    grid.glider(column + shift(), row + shift(), Math.random() < 0.5, Math.random() < 0.5);
  }

  protected advance(seconds: number): void {
    const { grid, hand, cell } = this;
    if (!grid) return;
    if (hand.presence > 0.4 && Math.hypot(hand.vx, hand.vy) > 40)
      for (let i = 0; i < 3; i++)
        grid.seed(
          Math.floor(hand.x / cell + Math.random() * 4 - 2),
          Math.floor(hand.y / cell + Math.random() * 4 - 2)
        );
    this.gliderIn -= seconds;
    if (this.gliderIn < 0) {
      this.gliderIn = GLIDER_EVERY * (0.5 + Math.random());
      this.sendGlider(
        grid,
        Math.floor(Math.random() * grid.columns),
        Math.floor(Math.random() * grid.rows)
      );
    }
    this.due += seconds * STEPS_PER_SECOND;
    if (this.due < 1) return;
    this.due %= 1;
    grid.step();
    this.isChanged = true;
  }

  protected override dials(): Dials {
    const { grid, painter, cell, due } = this;
    if (grid && this.isChanged) painter.setPicture('cells', grid.data, grid.columns, grid.rows);
    this.isChanged = false;
    return {
      ...super.dials(),
      uGrid: new Float32Array([cell, grid?.columns ?? 1, grid?.rows ?? 1, due]),
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, grid } = this;
    if (!grid) return painter.canvas;
    painter.cover('life', { to: 'scene', from: { uCells: 'cells' } });
    painter.spreadGlow('scene');
    painter.cover('finish', { from: finishFrom('scene', GLOW.length) });
    return painter.canvas;
  }
}

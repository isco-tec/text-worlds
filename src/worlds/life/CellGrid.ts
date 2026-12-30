const FADE = 0.86;

/** A glider, which walks one cell down and to the side every four steps. */
const GLIDER: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [2, 1],
  [0, 2],
  [1, 2],
  [2, 2],
];

/** The Game of Life. The words are kept alive in it, and everything around them is free. */
export class CellGrid {
  /** Alive, age, trail, letter: four numbers for each cell. */
  readonly data: Float32Array;
  home: Uint8Array;
  private alive: Uint8Array;
  private next: Uint8Array;
  /** Steps until a cell of a letter comes home. Above 0 it lives as a free one. */
  private readonly freeFor: Float32Array;

  constructor(
    readonly columns: number,
    readonly rows: number
  ) {
    const count = columns * rows;
    this.data = new Float32Array(count * 4);
    this.home = new Uint8Array(count);
    this.alive = new Uint8Array(count);
    this.next = new Uint8Array(count);
    this.freeFor = new Float32Array(count);
  }

  /** New words. `waitAt` says how many steps each cell of them still waits. */
  setHome(home: Uint8Array, waitAt: (i: number) => number): void {
    this.home = home;
    home.forEach((letter, i) => {
      if (letter > 0) this.freeFor[i] = Math.max(1, waitAt(i));
    });
  }

  seed(column: number, row: number): void {
    const i = this.at(column, row);
    if (i >= 0) this.alive[i] = 1;
  }

  glider(column: number, row: number, right: boolean, down: boolean): void {
    GLIDER.forEach(([x, y]) => this.seed(column + (right ? x : -x), row + (down ? y : -y)));
  }

  /** Lets go of the letters around a place, and stirs them up. */
  free(column: number, row: number, reach: number, steps: number): void {
    this.around(column, row, reach, (i, far) => {
      this.freeFor[i] = steps * (0.55 + 0.75 * far + Math.random() * 0.5);
      this.alive[i] = Math.random() < 0.42 ? 1 : 0;
      this.data[i * 4 + 1] = 0;
    });
  }

  private around(
    column: number,
    row: number,
    reach: number,
    each: (i: number, far: number) => void
  ): void {
    for (let y = Math.floor(row - reach); y <= row + reach; y++)
      for (let x = Math.floor(column - reach); x <= column + reach; x++) {
        const far = Math.hypot(x - column, y - row) / reach;
        const i = this.at(x, y);
        if (i >= 0 && far <= 1) each(i, far);
      }
  }

  private at(column: number, row: number): number {
    const { columns, rows } = this;
    return column < 0 || row < 0 || column >= columns || row >= rows ? -1 : row * columns + column;
  }

  step(): void {
    const { columns, rows, alive, next, home, freeFor, data } = this;
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const i = row * columns + column;
        const around = this.countAround(column, row);
        const was = alive[i];
        if (freeFor[i] > 0) freeFor[i] -= 1;
        const isHome = home[i] > 0 && freeFor[i] <= 0;
        const lives = isHome || around === 3 || (was === 1 && around === 2);
        next[i] = lives ? 1 : 0;
        const o = i * 4;
        data[o] = next[i];
        // At home, now and then one is born again, so that the letters never stand still.
        const isReborn = isHome && Math.random() < 0.006;
        data[o + 1] = lives && was === 1 && !isReborn ? data[o + 1] + 1 : 0;
        data[o + 2] = lives ? 1 : data[o + 2] * FADE;
        data[o + 3] = home[i] > 0 && lives ? home[i] : 0;
      }
    [this.alive, this.next] = [next, alive];
  }

  /** Cells next to it that are alive. Those of letters at home don't count, or they would grow. */
  private countAround(column: number, row: number): number {
    const { alive, home, freeFor } = this;
    let sum = 0;
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        if (x === 0 && y === 0) continue;
        const i = this.at(column + x, row + y);
        if (i >= 0 && alive[i] === 1 && (home[i] === 0 || freeFor[i] > 0)) sum += 1;
      }
    return sum;
  }
}

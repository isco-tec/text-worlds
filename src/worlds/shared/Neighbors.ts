/** Finds what is close by without looking at everything: each square of a grid lists what is in it. */
export class Neighbors {
  private first = new Int32Array();
  private next = new Int32Array();
  private columns = 1;
  private rows = 1;
  private cell = 1;

  /** Starts over, for things no more than `cell` apart when they touch. */
  reset(width: number, height: number, cell: number, most: number): void {
    this.cell = Math.max(4, cell);
    this.columns = Math.max(1, Math.ceil(width / this.cell));
    this.rows = Math.max(1, Math.ceil(height / this.cell));
    const squares = this.columns * this.rows;
    if (this.first.length < squares) this.first = new Int32Array(squares);
    if (this.next.length < most) this.next = new Int32Array(most);
    this.first.fill(-1);
  }

  add(i: number, x: number, y: number): void {
    const square = this.row(y) * this.columns + this.column(x);
    this.next[i] = this.first[square];
    this.first[square] = i;
  }

  /** Calls back for everything in the squares around a place. */
  around(x: number, y: number, visit: (i: number) => void): void {
    const column = this.column(x);
    const row = this.row(y);
    for (let r = Math.max(0, row - 1); r <= Math.min(this.rows - 1, row + 1); r++)
      for (let c = Math.max(0, column - 1); c <= Math.min(this.columns - 1, column + 1); c++)
        for (let i = this.first[r * this.columns + c]; i !== -1; i = this.next[i]) visit(i);
  }

  private column(x: number): number {
    return Math.min(this.columns - 1, Math.max(0, Math.floor(x / this.cell)));
  }

  private row(y: number): number {
    return Math.min(this.rows - 1, Math.max(0, Math.floor(y / this.cell)));
  }
}

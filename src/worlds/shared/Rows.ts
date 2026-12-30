/** Rows of numbers for the graphics chip, filled again for every frame. */
export class Rows<Width extends 4 | 8> {
  data: Float32Array;
  count = 0;

  constructor(
    readonly width: Width,
    private most: number
  ) {
    this.data = new Float32Array(most * width);
  }

  /** Makes room, and forgets what was in it. */
  resize(most: number): void {
    this.count = 0;
    if (most <= this.most) return;
    this.most = most;
    this.data = new Float32Array(most * this.width);
  }

  clear(): void {
    this.count = 0;
  }

  /**
   * Anything past the last row is left out. The numbers are listed one by one, because thousands
   * of calls in every frame would each leave an array to clean up.
   */
  add(a: number, b: number, c: number, d: number, e = 0, f = 0, g = 0, h = 0): void {
    if (this.count >= this.most) return;
    const { data, width } = this;
    const at = this.count * width;
    this.count += 1;
    data[at] = a;
    data[at + 1] = b;
    data[at + 2] = c;
    data[at + 3] = d;
    if (width <= 4) return;
    data[at + 4] = e;
    data[at + 5] = f;
    data[at + 6] = g;
    data[at + 7] = h;
  }
}

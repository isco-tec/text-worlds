import { describe, expect, it } from 'vitest';
import { makeInkMap, type InkMap } from '../src/glow/inkMap.js';

const SIZE = { width: 300, height: 200 };
interface Block {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Words made of plain blocks. */
const map = (blocks: Block[], direction: 'ltr' | 'rtl' = 'ltr', edge = 0): InkMap => {
  const pixels = new Uint8ClampedArray(SIZE.width * SIZE.height * 4);
  for (const { left, top, right, bottom } of blocks)
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) pixels[(y * SIZE.width + x) * 4 + 3] = 255;
  // A soft edge, one spot wide, around every block.
  if (edge)
    for (let i = 7; i < pixels.length - 4; i += 4)
      if (!pixels[i] && (pixels[i - 4] === 255 || pixels[i + 4] === 255)) pixels[i] = edge;
  return makeInkMap({ pixels, ...SIZE, detail: 1, direction, fontSize: 100 });
};
const at = ({ data, width, cell }: InkMap, x: number, y: number): number[] => {
  const start = (Math.floor(y / cell) * width + Math.floor(x / cell)) * 4;
  return Array.from(data.subarray(start, start + 4));
};
const ONE = { left: 40, top: 60, right: 80, bottom: 140 };
const TWO = { left: 180, top: 60, right: 220, bottom: 140 };

describe('the map of the letters', () => {
  it('tells how deep inside a letter each place is, and how far outside', () => {
    const ink = map([ONE, TWO]);

    expect(at(ink, 60, 100)[0]).toBeCloseTo(20, 0);
    expect(at(ink, 100, 100)[0]).toBeCloseTo(-21, 0);
    expect(at(ink, 60, 100)[3]).toBeGreaterThan(at(ink, 42, 100)[3]);
  });

  it('knows which letter is nearest, in the order of reading', () => {
    const english = map([TWO, ONE]);
    const hebrew = map([TWO, ONE], 'rtl');

    expect(english.letters.map(({ left }) => left)).toEqual([40, 180]);
    expect(hebrew.letters.map(({ left }) => left)).toEqual([180, 40]);
    expect(at(english, 20, 100)[1]).toBe(0);
    expect(at(hebrew, 20, 100)[1]).toBe(1);
    expect(at(english, 41, 100)[2]).toBeLessThan(at(english, 79, 100)[2]);
    expect(at(hebrew, 41, 100)[2]).toBeGreaterThan(at(hebrew, 79, 100)[2]);
  });

  it('knows the letter also at soft edges', () => {
    const ink = map([ONE, TWO], 'ltr', 90);

    expect(at(ink, 179, 100)[1]).toBe(1);
    expect(at(ink, 170, 100)[1]).toBe(1);
  });

  it('joins the dot of an "i" to its letter, and keeps lines apart', () => {
    const dotted = map([ONE, { left: 50, top: 44, right: 70, bottom: 54 }]);
    const lines = map([
      { left: 40, top: 10, right: 80, bottom: 70 },
      { left: 40, top: 110, right: 80, bottom: 180 },
    ]);

    expect(dotted.letters).toHaveLength(1);
    expect(lines.letters.map(({ line }) => line)).toEqual([0, 1]);
  });

  it('copes with no words at all', () => {
    const ink = map([]);

    expect(ink.letters).toEqual([]);
    expect(at(ink, 10, 10)[0]).toBeLessThan(-1000);
    expect(ink.data.every(Number.isFinite)).toBe(true);
  });
});

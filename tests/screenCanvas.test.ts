import { afterEach, describe, expect, it, vi } from 'vitest';
import { sizeForScreen } from '../src/lib/screenCanvas.js';

afterEach(() => vi.unstubAllGlobals());

describe('sizing a canvas for the screen', () => {
  it.each([
    [undefined, 1],
    [1.5, 1.5],
    [3, 2],
  ])('gives a screen with pixel ratio %s a canvas %s times as large', (ratio, expected) => {
    vi.stubGlobal('devicePixelRatio', ratio);
    const canvas = document.createElement('canvas');

    expect(sizeForScreen(canvas, 400, 300)).toBe(expected);
    expect([canvas.width, canvas.height]).toEqual([400 * expected, 300 * expected]);
  });
});

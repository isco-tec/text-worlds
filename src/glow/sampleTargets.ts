import type { Targets } from './ParticleField.js';

export interface SampleOptions {
  /** RGBA bytes, one row after another, `detail` times the size below. */
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
  /** Distance between particles, in pixels. */
  stride: number;
  fill: string;
  outline: string;
  /** Picture pixels per screen pixel. */
  detail?: number;
  /** How far a particle may stray from the grid, as a part of the stride. Hides the rows. */
  jitter?: number;
}

export interface TextTargets extends Targets {
  /** 1 where the text's outline is, 0 inside the letters. */
  isOutline: Uint8Array;
}

const MIN_ALPHA = 100;

const toRgb = (hex: string): number[] =>
  [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

/** Finds where the text has ink, from left to right so that neighbours stay together. */
export function sampleTargets(options: SampleOptions): TextTargets {
  const { pixels, width, height, stride, detail = 1, jitter = 0 } = options;
  const stray = (): number => (jitter ? (Math.random() - 0.5) * jitter * stride : 0);
  const fill = toRgb(options.fill);
  const outline = toRgb(options.outline);
  const distanceTo = (colour: number[], at: number): number =>
    colour.reduce((sum, channel, i) => sum + (pixels[at + i] - channel) ** 2, 0);

  const xs: number[] = [];
  const ys: number[] = [];
  const outlines: number[] = [];
  for (let column = 0; column < width; column += stride)
    for (let row = 0; row < height; row += stride) {
      const x = column + stray();
      const y = row + stray();
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const at = (Math.floor(y * detail) * width * detail + Math.floor(x * detail)) * 4;
      if (pixels[at + 3] < MIN_ALPHA) continue;
      xs.push(x);
      ys.push(y);
      outlines.push(distanceTo(outline, at) < distanceTo(fill, at) ? 1 : 0);
    }
  return {
    xs: Float32Array.from(xs),
    ys: Float32Array.from(ys),
    isOutline: Uint8Array.from(outlines),
  };
}

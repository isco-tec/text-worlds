/** Social apps show pictures about this wide; a phone's own canvas is only a third of it. */
const MIN_SHORT_SIDE = 1080;
const MAX_LONG_SIDE = 4096;

/** How much larger than the screen to draw. The long-side limit wins on extreme shapes. */
export function pictureScale(width: number, height: number): number {
  const enlarged = Math.max(1, MIN_SHORT_SIDE / Math.min(width, height));
  return Math.min(enlarged, MAX_LONG_SIDE / Math.max(width, height));
}

export function get2dContext(
  canvas: HTMLCanvasElement,
  settings?: CanvasRenderingContext2DSettings
): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', settings);
  if (!ctx) throw new Error('text-worlds needs a canvas that nothing else has drawn on in 3D');
  return ctx;
}

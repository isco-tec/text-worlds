/** Beyond this, the extra detail can't be seen and only costs time. */
const MAX_PIXEL_RATIO = 2;

/**
 * Gives a canvas shown at `width` by `height` enough pixels to look sharp on this screen.
 * Returns the canvas pixels per screen pixel.
 */
export function sizeForScreen(canvas: HTMLCanvasElement, width: number, height: number): number {
  const ratio = Math.min(globalThis.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  return ratio;
}

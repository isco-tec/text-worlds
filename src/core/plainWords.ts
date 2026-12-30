import { drawLaidOut } from '../glow/textTargets.js';
import { get2dContext } from '../lib/picture.js';
import { sizeForScreen } from '../lib/screenCanvas.js';

interface PlainWords {
  text: string;
  fontFamily: string;
  fontSize?: number;
  lineHeight: number;
}

const LARGEST = 330;
const NO_ROOM = { top: 0, right: 0, bottom: 0, left: 0 };

/** For a canvas that can't show its world and has no element with the words under it. */
export function drawPlainWords(canvas: HTMLCanvasElement, words: PlainWords): void {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (width === 0 || height === 0) return;
  const { color } = getComputedStyle(canvas);
  const ctx = get2dContext(canvas);
  const ratio = sizeForScreen(canvas, width, height);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawLaidOut(ctx, {
    ...words,
    config: words,
    width,
    height,
    insets: NO_ROOM,
    fill: color,
    outline: color,
    lineWidth: 1,
    fontSize: words.fontSize ?? LARGEST,
  });
}

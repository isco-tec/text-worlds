import { LEAST_HEIGHT } from './dress.js';

/** Lower than this, in pixels, there is no room for a world. */
const TOO_LOW = 160;

/** Changes a few styles of an element. Returns a way to put back what was there. */
function dress(element: HTMLElement, styles: Record<string, string>): () => void {
  const { style } = element;
  const before = Object.keys(styles).map((name) => [name, style.getPropertyValue(name)] as const);
  Object.entries(styles).forEach(([name, value]) => style.setProperty(name, value));
  return () => before.forEach(([name, value]) => style.setProperty(name, value));
}

/** True when only the words hold the element open, and the page gave it no height. */
function isOnlyAsHighAsItsWords(host: HTMLElement, words: HTMLElement): boolean {
  const { clientHeight } = host;
  if (clientHeight >= TOO_LOW) return false;
  const { display } = words.style;
  words.style.display = 'none';
  const without = host.clientHeight;
  words.style.display = display;
  return clientHeight === 0 || without < clientHeight;
}

/** Gives an element room for a world, and only where the page's own CSS leaves that open. */
export function fitElement(host: HTMLElement, words: HTMLElement): () => void {
  const { position, minHeight, display } = getComputedStyle(host);
  // An element in the line of the text has no size of its own.
  const undoBlock = dress(host, display === 'inline' ? { display: 'block' } : {});
  const isLow = /^(auto|0px|)$/.test(minHeight) && isOnlyAsHighAsItsWords(host, words);
  const undoRoom = dress(host, {
    ...(position === 'static' ? { position: 'relative' } : {}),
    ...(isLow ? { 'min-height': LEAST_HEIGHT } : {}),
  });
  return () => {
    undoRoom();
    undoBlock();
  };
}

/**
 * A canvas without a size in CSS is as large as its pixels. It gets more pixels on a sharp screen,
 * and would grow each time, so its size is held where it is.
 */
export function fitCanvas(canvas: HTMLCanvasElement): () => void {
  const before = ['width', 'height'].map((name) => [name, canvas.getAttribute(name)] as const);
  const { clientWidth, clientHeight, width, height } = canvas;
  canvas.width = width * 2;
  canvas.height = height * 2;
  const isGrowing = canvas.clientWidth !== clientWidth || canvas.clientHeight !== clientHeight;
  canvas.width = width;
  canvas.height = height;
  const undress = dress(
    canvas,
    isGrowing ? { width: `${clientWidth}px`, height: `${clientHeight}px` } : {}
  );
  return () => {
    undress();
    // This also wipes the last picture.
    before.forEach(([name, value]) =>
      value === null ? canvas.removeAttribute(name) : canvas.setAttribute(name, value)
    );
  };
}

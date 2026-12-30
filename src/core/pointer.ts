import type { HandPlace } from '../engine/Hand.js';

export interface PointerAnswers {
  move: (place: HandPlace | null) => void;
  press: (x: number, y: number) => void;
}

/** Follows the mouse, the pen or the finger over a canvas. Returns a way to stop. */
export function listenToPointer(
  canvas: HTMLCanvasElement,
  { move, press }: PointerAnswers
): () => void {
  const placeOf = (event: PointerEvent): HandPlace => {
    const box = canvas.getBoundingClientRect();
    // An element that is scaled by CSS is still drawn at its own size.
    const scaleX = box.width ? canvas.clientWidth / box.width : 1;
    const scaleY = box.height ? canvas.clientHeight / box.height : 1;
    return {
      x: (event.clientX - box.left) * scaleX,
      y: (event.clientY - box.top) * scaleY,
      isFinger: event.pointerType === 'touch',
      isPressed: event.buttons > 0,
    };
  };
  const onMove = (event: PointerEvent): void => {
    if (event.isPrimary) move(placeOf(event));
  };
  const onDown = (event: PointerEvent): void => {
    if (!event.isPrimary || event.button !== 0) return;
    const place = { ...placeOf(event), isPressed: true };
    move(place);
    press(place.x, place.y);
  };
  const onUp = (event: PointerEvent): void => {
    // A finger that is lifted is nowhere. A mouse is still there.
    if (event.isPrimary)
      move(event.pointerType === 'mouse' ? { ...placeOf(event), isPressed: false } : null);
  };
  const onLeave = (): void => move(null);
  const listeners = [
    ['pointermove', onMove],
    ['pointerdown', onDown],
    ['pointerup', onUp],
    ['pointercancel', onLeave],
    ['pointerleave', onLeave],
  ] as const;
  listeners.forEach(([name, listener]) => canvas.addEventListener(name, listener));
  return () => listeners.forEach(([name, listener]) => canvas.removeEventListener(name, listener));
}

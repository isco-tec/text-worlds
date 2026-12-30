import { vi } from 'vitest';
import type { TextWorld, WorldStep } from '../src/worlds/TextWorld.js';

/** Paints a solid box for each line of text, half as wide per letter as the font is tall. */
function fakeContext() {
  let boxes: Array<{ x: number; y: number; w: number; h: number }> = [];
  let scale = 1;
  const context = {
    font: '10px x',
    lineWidth: 1,
    setTransform: vi.fn(),
    drawImage: vi.fn(),
    strokeText: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    scale: (by: number) => {
      scale = by;
    },
    measureText: (text: string) => ({ width: (text.length * parseFloat(context.font)) / 2 }),
    fillText: vi.fn((text: string, x: number, y: number) => {
      const size = parseFloat(context.font);
      const w = (text.length * size) / 2;
      boxes = [...boxes, { x: x - w / 2, y: y - size / 2, w, h: size }];
    }),
    getImageData: (_x: number, _y: number, width: number, height: number) => {
      const data = new Uint8ClampedArray(width * height * 4);
      for (const { x, y, w, h } of boxes)
        for (let row = Math.max(0, Math.ceil(y * scale)); row < (y + h) * scale; row++)
          for (let at = Math.max(0, Math.ceil(x * scale)); at < (x + w) * scale; at++)
            if (row < height && at < width) data.set([255, 255, 255, 255], (row * width + at) * 4);
      return { data, width, height };
    },
  };
  return context;
}

export type FakeContext = ReturnType<typeof fakeContext>;

/** Gives every canvas a context, the same one each time. */
export function fakeCanvases(): (canvas: HTMLCanvasElement) => FakeContext {
  const contexts = new WeakMap<HTMLCanvasElement, FakeContext>();
  const contextOf = (canvas: HTMLCanvasElement): FakeContext => {
    const known = contexts.get(canvas) ?? fakeContext();
    contexts.set(canvas, known);
    return known;
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement
  ) {
    return contextOf(this) as never;
  });
  return contextOf;
}

/** A world that only writes down what it is told. */
export function fakeWorld() {
  const steps: WorldStep[] = [];
  const field = { count: 0, isFormed: false };
  const world = {
    field,
    steps,
    budget: { quality: { sparks: 5000, pixelRatio: 2 }, update: vi.fn(() => false) },
    isLost: false,
    resize: vi.fn(),
    setArea: vi.fn(),
    setTargets: vi.fn<TextWorld['setTargets']>((targets) => {
      field.count = targets.xs.length;
    }),
    burst: vi.fn(),
    frame: vi.fn((step: WorldStep) => {
      steps.push(step);
      field.isFormed = steps.reduce((sum, { elapsedMs }) => sum + elapsedMs, 0) > 3000;
      return document.createElement('canvas');
    }),
    drawPicture: vi.fn(() => ({ canvas: document.createElement('canvas'), restore: vi.fn() })),
    dispose: vi.fn(),
  };
  return world;
}

export type FakeWorld = ReturnType<typeof fakeWorld>;

/** Repaints of the screen that happen when a test says so. */
export function fakeScreen() {
  let turns = new Map<number, FrameRequestCallback>();
  let id = 0;
  let time = 0;
  vi.stubGlobal('requestAnimationFrame', (turn: FrameRequestCallback) => {
    turns.set(++id, turn);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (request: number) => turns.delete(request));
  return {
    get isBusy() {
      return turns.size > 0;
    },
    repaint: (times = 1) => {
      for (let i = 0; i < times; i++) {
        time += 16;
        const now = turns;
        turns = new Map();
        now.forEach((turn) => turn(time));
      }
    },
  };
}

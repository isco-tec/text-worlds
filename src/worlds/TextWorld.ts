import type { FrameBudget } from '../glow/FrameBudget.js';
import type { Area } from '../glow/GlowField.js';
import type { TextDirection } from '../glow/hebrew.js';
import type { ParticleField, Pointer } from '../glow/ParticleField.js';
import type { InkMap } from '../glow/inkMap.js';
import type { TextTargets } from '../glow/sampleTargets.js';

export interface WorldStep {
  elapsedMs: number;
  pointer: Pointer | null;
  /** Draws something of the world's own where the pointer is, in place of the system cursor. */
  isPointerShown: boolean;
  /** Width of a particle, in screen pixels. */
  size: number;
}

/** How closely a world wants its words filled with particles. */
export interface Sampling {
  /** Distance between particles, for the size the letters came out at. */
  spacingFor: (fontSize: number) => number;
  /** How far a particle may stray from its row, from 0 to 1. */
  jitter: number;
  /** Most particles, whatever the device can take. */
  most: number;
  /** Also asks for a map of the letters. */
  isInked?: boolean;
}

/** How the words came out. */
export interface Letters {
  direction: TextDirection;
  fontSize: number;
  /** Distance between the particles. */
  spacing: number;
  ink?: InkMap;
}

/** A look that moves and draws its own way, on a canvas of its own. */
export interface TextWorld {
  readonly field: ParticleField & { readonly isFormed: boolean };
  readonly budget: FrameBudget;
  /** The browser took the graphics chip back. */
  readonly isLost: boolean;
  /** Left out by a world that follows the common spacing. */
  readonly sampling?: Sampling;
  /** `ratio` is canvas pixels per screen pixel. */
  resize(width: number, height: number, ratio: number): void;
  /** The part of the element that is left for the words, inside its padding. */
  setArea(area: Area): void;
  /** `isSameText` is for the same words made of another number of particles. */
  setTargets(targets: TextTargets, isSameText: boolean, letters: Letters): void;
  /** A tap or a click. */
  burst(x: number, y: number): void;
  /** Moves everything on and draws it. The result only lasts until the browser's next frame. */
  frame(step: WorldStep): HTMLCanvasElement;
  /** This moment at another size, without the pointer. */
  drawPicture(scale: number, ratio: number): { canvas: HTMLCanvasElement; restore: () => void };
  dispose(): void;
}

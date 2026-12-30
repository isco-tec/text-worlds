import type { Look } from './looks.js';

export interface Padding {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export interface TextWorldOptions {
  /** Which world writes the words. `glow` (fireworks) when left out. See `looks` for all of them. */
  look?: Look;
  /** The words. A line break starts a new line. The words already in the element when left out. */
  text?: string;
  /** Any font on the page. Lacquer, which comes with the package, when left out. */
  fontFamily?: string;
  /** The largest size of the letters, in pixels. As large as fits when left out. */
  fontSize?: number;
  /** From one line to the next, in parts of the letters' size. 1 when left out. */
  lineHeight?: number;
  /** Room to leave free around the words, in pixels, for example for a menu on top of them. */
  padding?: number | Padding;
  /** `false` keeps the system's cursor instead of the one that belongs to the world. */
  cursor?: boolean;
  /**
   * `auto` shows a picture that stands still to people who asked their system for less motion.
   * `still` does so for everybody, and `full` for nobody. Use `full` only behind a button.
   */
  motion?: 'auto' | 'still' | 'full';
  /** Told whenever `status` changes. */
  onStatus?: (status: TextWorldStatus) => void;
}

/**
 * - `waiting`: not near the screen yet, or still loading. The plain words are shown.
 * - `running`: the world moves.
 * - `still`: a picture that doesn't move, for people who want less motion.
 * - `plain`: this browser can't draw it, so the plain words stay.
 */
export type TextWorldStatus = 'waiting' | 'running' | 'still' | 'plain';

export interface TextWorldHandle {
  readonly status: TextWorldStatus;
  /** Changes some of the options and keeps the others. */
  update: (options: TextWorldOptions) => void;
  /** Does what a tap at this place does, in pixels from the top left. In the middle when left out. */
  tap: (x?: number, y?: number) => void;
  /** Plays the opening again. */
  replay: () => void;
  pause: () => void;
  play: () => void;
  /** This moment as a picture, large enough to share: 1080 pixels or more on its short side, unless
   * the long one would pass 4096. */
  snapshot: () => HTMLCanvasElement;
  /** Stops for good, and leaves the element as it was before. */
  destroy: () => void;
}

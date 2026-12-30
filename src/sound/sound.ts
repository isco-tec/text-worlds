import { createInstrument, type Instrument } from './instrument.js';

export interface Note {
  /** Place on the scale: 0 is the lowest note, and every fifth step is an octave up. */
  step: number;
  /** From 0 to 1. */
  strength?: number;
  /** From -1 on the left to 1 on the right. */
  side?: number;
}

/** One switch for every world on the page. Off until your code turns it on. */
export interface Sound {
  isOn: () => boolean;
  turnOn: () => void;
  turnOff: () => void;
  toggle: () => void;
  /** Calls back whenever the switch changes. Returns a way to stop that. */
  subscribe: (listener: () => void) => () => void;
  /** Plays a note, or nothing while the switch is off. Safe to call many times a second. */
  note: (note: Note) => void;
}

export interface SoundOptions {
  createContext: () => AudioContext;
  /** Watched, to be silent while the tab is hidden. */
  page: Document;
  /** Whether someone has pressed anything yet. Browsers allow no sound before that. */
  hasTouched: () => boolean;
}

/** Closer together than this, in seconds, notes blur into noise. */
const SHORTEST_GAP = 0.045;

export function createSound({ createContext, page, hasTouched }: SoundOptions): Sound {
  const listeners = new Set<() => void>();
  let isOn = false;
  let isWatching = false;
  let context: AudioContext | null = null;
  let instrument: Instrument | null = null;
  let lastNoteAt = -Infinity;

  /** Made on the first note, because a page may only start sound after a press. */
  const wake = (): Instrument | null => {
    if (!isOn || page.hidden || !hasTouched()) return null;
    try {
      context ??= createContext();
      instrument ??= createInstrument(context);
      // Not only 'suspended': an iPhone says 'interrupted' after a call.
      if (context.state !== 'running') void context.resume();
      return instrument;
    } catch (error) {
      console.warn('This browser would not start the sound:', error);
      return null;
    }
  };

  /** Nothing listens on a page that never turns the sound on. */
  const watch = (): void => {
    if (isWatching) return;
    isWatching = true;
    // An iPhone starts sound only from inside a press, and most notes play a moment after one.
    ['pointerup', 'keydown'].forEach((press) => page.addEventListener(press, wake));
    page.addEventListener('visibilitychange', () => {
      if (page.hidden) void context?.suspend();
      else if (context) wake();
    });
  };

  const change = (next: boolean): void => {
    if (next === isOn) return;
    isOn = next;
    if (next) {
      watch();
      wake();
    } else instrument?.hush();
    listeners.forEach((listener) => listener());
  };

  return {
    isOn: () => isOn,
    turnOn: () => change(true),
    turnOff: () => change(false),
    toggle: () => change(!isOn),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    note: ({ step, strength = 0.6, side = 0 }) => {
      const playing = wake();
      if (!playing || !context || context.currentTime - lastNoteAt < SHORTEST_GAP) return;
      lastNoteAt = context.currentTime;
      playing.play({ step, strength, side });
    },
  };
}

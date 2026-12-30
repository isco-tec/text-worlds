import type { Note, Sound } from './sound.js';

const NOTES_IN_USE = 13;
const LOWEST_STEP = 4;
const BEAT_MS = 130;
/** Longer texts are cut, so a tune is never longer than a few seconds. */
const LONGEST = 24;

/** The note of one letter. The same letter always plays the same note, whatever its case. */
export function letterNote(letter: string, side = 0): Note {
  const code = letter.toLowerCase().codePointAt(0) ?? 0;
  return { step: LOWEST_STEP + ((code * 5) % NOTES_IN_USE), strength: 0.55, side };
}

/** A word as a tune, from left to right. A space is a rest. */
export function wordTune(text: string): Array<Note | null> {
  const letters = Array.from(text.trim()).slice(0, LONGEST);
  return letters.map((letter, i) => {
    if (/\s/.test(letter)) return null;
    return letterNote(letter, letters.length > 1 ? (i / (letters.length - 1)) * 1.4 - 0.7 : 0);
  });
}

let stopLast = (): void => undefined;

/** Plays a word, in place of any that is still playing. Returns a way to stop it. */
export function playWord(sound: Pick<Sound, 'note'>, text: string): () => void {
  stopLast();
  const timers = wordTune(text).map((note, i) =>
    setTimeout(() => {
      if (note) sound.note(note);
    }, i * BEAT_MS)
  );
  const stop = (): void => timers.forEach(clearTimeout);
  stopLast = stop;
  return stop;
}

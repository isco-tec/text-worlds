/** A minor pentatonic, in half tones: any of these notes sound good together. */
const HALF_TONES = [0, 3, 5, 7, 10] as const;
const LOWEST = 110;
/** Five octaves above the lowest note is as high as stays pleasant. */
const LAST_STEP = HALF_TONES.length * 4;

/** The pitch of a step on the scale. 0 is the lowest note, and every fifth step is an octave up. */
export function noteFrequency(step: number): number {
  const whole = Number.isNaN(step) ? 0 : Math.round(Math.min(LAST_STEP, Math.max(0, step)));
  const octave = Math.floor(whole / HALF_TONES.length);
  return LOWEST * 2 ** (octave + HALF_TONES[whole % HALF_TONES.length] / 12);
}

import type { Note } from './sound.js';
import { noteFrequency } from './scale.js';

export interface Instrument {
  play: (note: Required<Note>) => void;
  /** Fades out whatever is still ringing. */
  hush: () => void;
}

/** Quiet on purpose: this plays over whatever the visitor is already listening to. */
const VOLUME = 0.16;
const MOST_VOICES = 12;
const ATTACK = 0.006;
/** Seconds a note rings. Low notes ring longer, like strings. */
const RING = { low: 2.6, high: 1.1 };
/** A struck glass sound: the note, and a little of the octave and a half above it. */
const PARTIALS = [
  { times: 1, level: 1, ring: 1 },
  { times: 3, level: 0.16, ring: 0.45 },
] as const;
const ECHO = { left: 0.31, right: 0.47, level: 0.32, repeat: 0.42, brightness: 1800 };
/** Leaves the volume just above nothing, which is as far as an exponential fade can go. */
const SILENCE = 0.0001;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** A soft bell with an echo, made only of oscillators, so there is nothing to download. */
export function createInstrument(context: AudioContext): Instrument {
  const master = context.createGain();
  const limiter = context.createDynamicsCompressor();
  master.gain.value = VOLUME;
  master.connect(limiter);
  limiter.connect(context.destination);
  const echo = createEcho(context, master);

  /** When each ringing note ends, oldest first. */
  let endings: number[] = [];

  const play = ({ step, strength, side }: Required<Note>): void => {
    const now = context.currentTime;
    endings = endings.filter((end) => end > now);
    if (endings.length >= MOST_VOICES) return;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(VOLUME, now, 0.02);

    const frequency = noteFrequency(step);
    const highness = clamp(Math.log2(frequency / 110) / 4, 0, 1);
    const ring = RING.low + (RING.high - RING.low) * highness;
    const level = clamp(strength, 0, 1) * (1 - highness * 0.45);
    const place = context.createStereoPanner();
    place.pan.value = clamp(side, -1, 1) * 0.8;
    place.connect(master);
    place.connect(echo);

    PARTIALS.forEach((partial, i) => {
      const end = now + ring * partial.ring;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.type = 'sine';
      tone.frequency.value = frequency * partial.times;
      volume.gain.setValueAtTime(SILENCE, now);
      volume.gain.linearRampToValueAtTime(Math.max(SILENCE, level * partial.level), now + ATTACK);
      volume.gain.exponentialRampToValueAtTime(SILENCE, end);
      tone.connect(volume);
      volume.connect(place);
      tone.start(now);
      tone.stop(end);
      if (i > 0) return;
      tone.onended = () => place.disconnect();
      endings = [...endings, end];
    });
  };

  const hush = (): void => {
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(0, now, 0.08);
  };

  return { play, hush };
}

/** Two crossed echoes that grow duller, so single notes sound as if they were in a large place. */
function createEcho(context: AudioContext, output: AudioNode): AudioNode {
  const input = context.createGain();
  input.gain.value = ECHO.level;
  const [left, right] = [ECHO.left, ECHO.right].map((seconds) => {
    const delay = context.createDelay(1);
    delay.delayTime.value = seconds;
    return delay;
  });
  const dull = context.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = ECHO.brightness;
  const repeat = context.createGain();
  repeat.gain.value = ECHO.repeat;

  input.connect(left);
  left.connect(right);
  right.connect(dull);
  dull.connect(repeat);
  repeat.connect(left);
  [left, right].forEach((delay, i) => {
    const place = context.createStereoPanner();
    place.pan.value = i === 0 ? -0.6 : 0.6;
    delay.connect(place);
    place.connect(output);
  });
  return input;
}

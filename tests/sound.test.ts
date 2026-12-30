import { describe, expect, it, vi } from 'vitest';
import { noteFrequency } from '../src/sound/scale.js';
import { createSound, type SoundOptions } from '../src/sound/sound.js';
import { letterNote, playWord, wordTune } from '../src/sound/tune.js';

/** Enough of Web Audio to count what is played. */
class FakeContext {
  currentTime = 0;
  state: AudioContextState = 'suspended';
  destination = {};
  tones: Array<{ frequency: number; from: number; until: number }> = [];

  resume = vi.fn(async () => {
    this.state = 'running';
  });
  suspend = vi.fn(async () => {
    this.state = 'suspended';
  });

  private param = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
    setTargetAtTime: vi.fn(),
  });
  private node = () => ({
    connect: vi.fn((next: unknown) => next),
    disconnect: vi.fn(),
    gain: this.param(),
    frequency: this.param(),
    Q: this.param(),
    pan: this.param(),
    delayTime: this.param(),
    threshold: this.param(),
    ratio: this.param(),
    type: '',
  });
  createGain = this.node;
  createBiquadFilter = this.node;
  createDelay = this.node;
  createDynamicsCompressor = this.node;
  createStereoPanner = this.node;
  createOscillator = () => {
    const tone = { frequency: 0, from: 0, until: 0 };
    const node = this.node();
    return Object.assign(node, {
      onended: null,
      start: (at: number) => {
        this.tones.push(Object.assign(tone, { frequency: node.frequency.value, from: at }));
      },
      stop: (at: number) => {
        tone.until = at;
      },
    });
  };
}

const setUp = ({ isOn = false, hasTouched = true } = {}) => {
  const context = new FakeContext();
  const page = Object.assign(new EventTarget(), { hidden: false });
  const createContext = vi.fn(() => context as unknown as AudioContext);
  const options: SoundOptions = {
    createContext,
    page: page as unknown as Document,
    hasTouched: () => hasTouched,
  };
  const sound = createSound(options);
  if (isOn) sound.turnOn();
  return { context, createContext, page, options, sound };
};

const show = (page: ReturnType<typeof setUp>['page'], hidden: boolean): void => {
  page.hidden = hidden;
  page.dispatchEvent(new Event('visibilitychange'));
};

describe('noteFrequency', () => {
  it('rises with every step and doubles after five, one octave', () => {
    const steps = Array.from({ length: 11 }, (_, step) => noteFrequency(step));

    steps.slice(1).forEach((frequency, i) => expect(frequency).toBeGreaterThan(steps[i]));
    expect(steps[5] / steps[0]).toBeCloseTo(2);
    expect(steps[10] / steps[5]).toBeCloseTo(2);
  });

  it('uses only five notes, none a half tone apart', () => {
    const semitones = Array.from(
      { length: 20 },
      (_, step) => 12 * Math.log2(noteFrequency(step + 1) / noteFrequency(step))
    );

    semitones.forEach((gap) => expect(gap).toBeGreaterThan(1.9));
  });

  it('stays where people can hear it, whatever it is asked for', () => {
    for (const step of [-1000, -3.7, 0.4, 1000, NaN, Infinity]) {
      expect(noteFrequency(step)).toBeGreaterThan(60);
      expect(noteFrequency(step)).toBeLessThan(3000);
    }
  });
});

describe('sound', () => {
  it('is off until it is switched on, and makes nothing until then', () => {
    const { sound, createContext } = setUp();

    sound.note({ step: 3 });

    expect(sound.isOn()).toBe(false);
    expect(createContext).not.toHaveBeenCalled();
  });

  it('plays once it is on', () => {
    const { sound, context } = setUp();

    sound.turnOn();
    sound.note({ step: 5 });

    expect(context.resume).toHaveBeenCalled();
    expect(context.tones.some(({ frequency }) => frequency === noteFrequency(5))).toBe(true);
  });

  it('listens to nothing on a page that never turns it on', () => {
    const { page, options } = setUp();
    const listen = vi.spyOn(page, 'addEventListener');

    const sound = createSound(options);
    expect(listen).not.toHaveBeenCalled();
    sound.toggle();
    expect(listen).toHaveBeenCalled();
  });

  it('waits for a first touch when it is turned on early, as browsers ask', () => {
    const { sound, createContext } = setUp({ isOn: true, hasTouched: false });

    sound.note({ step: 1 });

    expect(sound.isOn()).toBe(true);
    expect(createContext).not.toHaveBeenCalled();
  });

  it('tells everyone who asked, until they stop asking', () => {
    const { sound } = setUp();
    const listener = vi.fn();

    const stop = sound.subscribe(listener);
    sound.turnOn();
    sound.turnOn();
    stop();
    sound.turnOff();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('never piles up, however many notes it is asked for', () => {
    const { sound, context } = setUp();
    sound.turnOn();

    for (let i = 0; i < 100; i++) {
      context.currentTime = i * 0.01;
      sound.note({ step: i });
    }

    const now = context.currentTime;
    const sounding = context.tones.filter(({ until }) => until > now);
    expect(context.tones.length).toBeLessThan(80);
    expect(sounding.length).toBeLessThanOrEqual(24);
  });

  it('is silent while the tab is hidden, and comes back with it', () => {
    const { sound, context, page } = setUp();
    sound.turnOn();
    sound.note({ step: 1 });
    const before = context.tones.length;

    show(page, true);
    sound.note({ step: 2 });
    expect(context.suspend).toHaveBeenCalled();
    expect(context.tones).toHaveLength(before);

    show(page, false);
    context.currentTime = 1;
    sound.note({ step: 2 });
    expect(context.tones.length).toBeGreaterThan(before);
  });

  it('stays off when the tab comes back', () => {
    const { sound, context, page } = setUp();
    sound.turnOn();
    sound.note({ step: 1 });
    sound.turnOff();
    context.resume.mockClear();

    show(page, true);
    show(page, false);

    expect(context.resume).not.toHaveBeenCalled();
  });

  it('carries on without sound where the browser has none', () => {
    const { options } = setUp();
    const refuse = (): never => {
      throw new Error('blocked');
    };
    const sound = createSound({ ...options, createContext: refuse });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    expect(() => {
      sound.turnOn();
      sound.note({ step: 1 });
    }).not.toThrow();
    expect(sound.isOn()).toBe(true);
  });
});

describe('a word as a tune', () => {
  it('gives the same letter the same note, in capitals or not', () => {
    expect(letterNote('a').step).toBe(letterNote('A').step);
    expect(letterNote('a').step).not.toBe(letterNote('b').step);
  });

  it('rests on a space, and moves from left to right', () => {
    const tune = wordTune(' Hi you ');

    expect(tune).toHaveLength(6);
    expect(tune[2]).toBeNull();
    expect(tune[0]!.side!).toBeLessThan(0);
    expect(tune[5]!.side!).toBeGreaterThan(0);
  });

  it('can be stopped halfway', () => {
    vi.useFakeTimers();
    const note = vi.fn();

    const stop = playWord({ note }, 'Hello');
    vi.advanceTimersByTime(150);
    stop();
    vi.advanceTimersByTime(5000);

    expect(note).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

describe('sound on an iPhone', () => {
  it('starts inside a press when it was turned on before, and before any note', () => {
    let hasTouched = false;
    const { page, context, options } = setUp();
    createSound({ ...options, hasTouched: () => hasTouched }).turnOn();
    expect(context.resume).not.toHaveBeenCalled();

    hasTouched = true;
    page.dispatchEvent(new Event('pointerup'));

    expect(context.resume).toHaveBeenCalledTimes(1);
  });

  it('stays asleep on a press while the switch is off', () => {
    const { page, createContext } = setUp();

    page.dispatchEvent(new Event('pointerup'));

    expect(createContext).not.toHaveBeenCalled();
  });

  it('comes back after a phone call', () => {
    const { page, context } = setUp({ isOn: true });
    page.dispatchEvent(new Event('pointerup'));
    Object.assign(context, { state: 'interrupted' });

    page.dispatchEvent(new Event('pointerup'));

    expect(context.state).toBe('running');
  });
});

describe('two tunes in a row', () => {
  it('stops the first when the second starts', () => {
    vi.useFakeTimers();
    const note = vi.fn();

    playWord({ note }, 'aaaaaa');
    playWord({ note }, 'bb');
    vi.runAllTimers();

    expect(note).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

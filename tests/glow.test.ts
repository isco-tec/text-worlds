import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrameBudget, QUALITIES } from '../src/glow/FrameBudget.js';
import { Fireworks } from '../src/glow/Fireworks.js';
import { FireworkShow } from '../src/glow/FireworkShow.js';
import { GlowField } from '../src/glow/GlowField.js';
import { sparkSize, sparkSpacing } from '../src/glow/sparkSize.js';

const SCREEN = { width: 400, height: 800 };
const FRAME = 1000 / 60;

const targets = (count: number, left = 100) => ({
  xs: Float32Array.from({ length: count }, (_, i) => left + (i / count) * 200),
  ys: Float32Array.from({ length: count }, (_, i) => 300 + (i % 100)),
});

const makeField = (count = 500) => {
  const field = new GlowField(SCREEN);
  field.setTargets(targets(count));
  return field;
};

const run = (field: GlowField, ms: number, pointer: Parameters<GlowField['step']>[1] = null) => {
  for (let time = 0; time < ms; time += FRAME) field.step(FRAME, pointer);
};

/** The average distance between the particles and their places. */
const distanceFromHome = ({ x, y, targetX, targetY, count }: GlowField) =>
  Array.from({ length: count }, (_, i) => Math.hypot(x[i] - targetX[i], y[i] - targetY[i])).reduce(
    (sum, distance) => sum + distance / count,
    0
  );

describe('glowing words', () => {
  afterEach(() => vi.restoreAllMocks());

  it('open as fireworks, then form the words', () => {
    const field = makeField();

    run(field, 500);
    expect(distanceFromHome(field)).toBeGreaterThan(40);
    run(field, 3000);
    expect(distanceFromHome(field)).toBeLessThan(1);
  });

  it('flow from the old words into the new ones without a second launch', () => {
    const field = makeField();
    run(field, 4000);

    field.setTargets(targets(800, 110));
    run(field, 50);

    expect(field.count).toBe(800);
    expect([...field.blend].every((blend) => blend === 1)).toBe(true);
    run(field, 2000);
    expect(distanceFromHome(field)).toBeLessThan(1);
  });

  it('stay as they are when a slow device gets fewer sparks', () => {
    /** The same block of ink, with a spark every `stride` pixels, in columns like the real ones. */
    const block = (stride: number) => {
      const steps = Math.floor(100 / stride);
      const places = Array.from({ length: steps * steps }, (_, i) => [
        100 + Math.floor(i / steps) * stride,
        300 + (i % steps) * stride,
      ]);
      return {
        xs: Float32Array.from(places, ([x]) => x),
        ys: Float32Array.from(places, ([, y]) => y),
      };
    };
    const field = new GlowField(SCREEN);
    field.setTargets(block(2));
    run(field, 4000);

    field.setTargets(block(3.3), true);

    expect(field.count).toBe(900);
    expect(distanceFromHome(field)).toBeLessThan(1);
  });

  it('are swept aside by a finger and come back', () => {
    const field = makeField();
    run(field, 4000);

    for (let x = 60; x < 340; x += 14) field.step(FRAME, { x, y: 350, radius: 100 });
    expect(distanceFromHome(field)).toBeGreaterThan(20);
    expect(Math.max(...field.heat)).toBeGreaterThan(0.3);

    run(field, 4000);
    expect(distanceFromHome(field)).toBeLessThan(1);
  });

  it('are thrown outwards by a tap', () => {
    const field = makeField();
    run(field, 4000);

    field.burst(200, 350);
    run(field, 60);

    expect(distanceFromHome(field)).toBeGreaterThan(5);
  });

  it('answer a finger the same way on a fast screen as on a normal one', () => {
    const pushedAt = (framesPerSecond: number): number => {
      let next = 0; // The same sparks on both screens, so only the screens differ.
      vi.spyOn(Math, 'random').mockImplementation(() => (next = (next + 0.618034) % 1));
      const field = makeField();
      run(field, 4000);
      for (let i = 0; i < framesPerSecond / 15; i++)
        field.step(1000 / framesPerSecond, { x: 200, y: 350, radius: 100 });
      return distanceFromHome(field);
    };
    const difference = pushedAt(120) / pushedAt(60) - 1;

    expect(Math.abs(difference)).toBeLessThan(0.03);
  });

  it('never leave a particle at an impossible place, even after a very long pause', () => {
    const field = makeField();
    field.step(60_000, { x: 200, y: 350, radius: 100 });
    run(field, 1000, { x: 200, y: 350, radius: 100 });

    expect([...field.x, ...field.y].every(Number.isFinite)).toBe(true);
  });
});

describe('spark size', () => {
  it('keeps letters filled when the sparks have to stand further apart', () => {
    expect(sparkSize(2, 3, sparkSpacing(3))).toBe(2);
    expect(sparkSize(2, 3, sparkSpacing(3) * 2)).toBe(4);
  });

  it('stays within a limit, so a link cannot freeze a phone with huge sparks', () => {
    expect(sparkSize(42, 1, 12)).toBeLessThanOrEqual(16);
    expect(sparkSpacing(1)).toBeGreaterThanOrEqual(1);
  });
});

describe('fireworks', () => {
  it('burst where they are launched, spread out and burn out', () => {
    const fireworks = new Fireworks();
    fireworks.launch({ x: 50, y: 60, size: 100, colour: [1, 0, 0] });
    expect(fireworks.sparks.length).toBeGreaterThan(100);

    fireworks.step(0.3);
    const reach = fireworks.sparks.map(({ x, y }) => Math.hypot(x - 50, y - 60));
    expect(Math.max(...reach)).toBeGreaterThan(20);

    for (let i = 0; i < 40; i++) fireworks.step(0.1);
    expect(fireworks.sparks).toHaveLength(0);
  });

  it('stay within a limit however often someone taps', () => {
    const fireworks = new Fireworks();
    for (let i = 0; i < 100; i++) fireworks.launch({ x: 0, y: 0, size: 100, colour: [1, 0, 0] });

    expect(fireworks.sparks.length).toBeLessThanOrEqual(Fireworks.MAX_SPARKS);
  });
});

describe('the show around the words', () => {
  const area = { left: 0, top: 0, width: 400, height: 800 };
  type Spot = { x: number; y: number } | null;

  /** How many fireworks go off in `seconds`, with the pointer where `pointerAt` says. */
  const launches = (
    show: FireworkShow,
    from: number,
    seconds: number,
    pointerAt: (time: number) => Spot = () => null,
    hasWords = true
  ): number => {
    let count = 0;
    for (let time = from; time < from + seconds; time += 1 / 60)
      count += show.step({ time, area, pointer: pointerAt(time), hasWords }).length;
    return count;
  };

  it('starts once the words are there', () => {
    const show = new FireworkShow();
    show.restart(0);

    expect(launches(show, 0, 2.9)).toBe(0);
    expect(launches(show, 2.9, 3)).toBeGreaterThan(3);
  });

  it('waits while someone plays with the words, and while there are none', () => {
    const show = new FireworkShow();
    show.restart(0);

    expect(launches(show, 0, 20, (time) => ({ x: 100 + time * 5, y: 300 }))).toBe(0);
    expect(launches(show, 20, 20, () => null, false)).toBe(0);
    expect(launches(show, 40, 3)).toBeGreaterThan(3);
  });

  it('carries on when a mouse is only resting on the page', () => {
    const show = new FireworkShow();
    show.restart(0);

    expect(launches(show, 0, 20, () => ({ x: 100, y: 300 }))).toBeGreaterThan(3);
  });
});

describe('frame budget', () => {
  const feed = (budget: FrameBudget, ms: number, frames: number) =>
    Array.from({ length: frames }, () => budget.update(ms)).filter(Boolean).length;
  /** Runs a device whose frames take as long as `frameMs` says at each quality. */
  const runDevice = (budget: FrameBudget, frameMs: (level: number) => number): void => {
    for (let i = 0; i < 2000; i++) budget.update(frameMs(QUALITIES.indexOf(budget.quality)));
  };

  it('keeps every spark on a device that keeps up', () => {
    const budget = new FrameBudget();

    expect(feed(budget, 1000 / 60, 600)).toBe(0);
    expect(budget.quality).toBe(QUALITIES[0]);
  });

  it('draws less when frames stay slow, down to a minimum', () => {
    const budget = new FrameBudget();

    expect(feed(budget, 40, 2000)).toBe(QUALITIES.length - 1);
    expect(budget.quality).toBe(QUALITIES.at(-1));
  });

  it('ignores one slow second, such as while the page loads', () => {
    const budget = new FrameBudget();
    feed(budget, 40, 26);

    expect(feed(budget, 16, 600)).toBe(0);
  });

  it('goes straight to the minimum within two seconds where drawing is hopelessly slow', () => {
    const budget = new FrameBudget();

    expect(feed(budget, 400, 5)).toBe(1);
    expect(budget.quality).toBe(QUALITIES.at(-1));
  });

  it('keeps full quality on a phone that saves power by showing 30 frames a second', () => {
    const budget = new FrameBudget();
    runDevice(budget, () => 1000 / 30);

    expect(budget.quality).toBe(QUALITIES[0]);
  });

  it('stays at the quality that made a slow device smooth', () => {
    const budget = new FrameBudget();
    runDevice(budget, (level) => [33, 28, 17][level]);

    expect(budget.quality).toBe(QUALITIES.at(-1));
  });

  it('still draws less when a phone that saves power gets slower than that', () => {
    const budget = new FrameBudget();
    runDevice(budget, () => 1000 / 30);
    runDevice(budget, () => 50);

    expect(budget.quality).toBe(QUALITIES.at(-1));
  });

  it('ignores a long pause, such as a hidden tab', () => {
    const budget = new FrameBudget();

    expect(feed(budget, 5000, 10)).toBe(0);
  });
});

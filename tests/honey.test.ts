import { describe, expect, it } from 'vitest';
import { findEdges, Drips } from '../src/worlds/shared/Drips.js';
import { HoneyField } from '../src/worlds/honey/HoneyField.js';
import { Bees, BEE_COUNT } from '../src/worlds/honey/Bees.js';

const SCREEN = { width: 1000, height: 800 };
const FONT_SIZE = 300;
const FRAME_MS = 1000 / 60;

/** A block of honey, 60 wide and 200 tall. */
const block = () => {
  const places = Array.from({ length: 11 * 34 }, (_, i) => ({
    x: 400 + (i % 11) * 6,
    y: 300 + Math.floor(i / 11) * 6,
  }));
  return {
    xs: Float32Array.from(places, ({ x }) => x),
    ys: Float32Array.from(places, ({ y }) => y),
  };
};
const run = (
  field: HoneyField,
  seconds: number,
  pointer: { x: number; y: number } | null = null
): void => {
  for (let i = 0; i < seconds * 60; i++)
    field.step(FRAME_MS, pointer && { ...pointer, radius: 100 });
};
const farthestFromPlace = ({ x, y, targetX, targetY }: HoneyField): number =>
  x.reduce((far, at, i) => Math.max(far, Math.hypot(at - targetX[i], y[i] - targetY[i])), 0);
const makeField = (): HoneyField => {
  const field = new HoneyField(SCREEN);
  field.setLetters(FONT_SIZE, false);
  field.setTargets(block());
  return field;
};
const heldIn = (field: HoneyField): number => field.threads.isHeld.reduce((a, b) => a + b, 0);

describe('honey', () => {
  it('pours in from above, and fills the letters from the bottom', () => {
    const field = makeField();
    const { targetY, scale } = field;
    expect(scale.every((size) => size === 0)).toBe(true);

    run(field, 1.1);
    const landed = Array.from(targetY).filter((_, i) => scale[i] > 0);
    const waiting = Array.from(targetY).filter((_, i) => scale[i] === 0);
    const middle = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
    expect(landed.length).toBeGreaterThan(0);
    expect(waiting.length).toBeGreaterThan(0);
    expect(middle(landed)).toBeGreaterThan(middle(waiting));

    run(field, 3);
    expect(field.isFormed).toBe(true);
    expect(farthestFromPlace(field)).toBeLessThan(6);
  });

  it('is in place at once for visitors who asked for less motion', () => {
    const field = makeField();
    field.settle();

    expect(field.isFormed).toBe(true);
    expect(farthestFromPlace(field)).toBe(0);
    expect(field.scale.every((size) => size === 1)).toBe(true);
  });

  it('sticks to a finger, stretches, and snaps back when pulled too far', () => {
    const field = makeField();
    field.settle();
    run(field, 0.2, { x: 430, y: 400 });
    expect(heldIn(field)).toBeGreaterThan(5);

    run(field, 0.5, { x: 600, y: 400 });
    expect(heldIn(field)).toBeGreaterThan(5);
    expect(Math.max(...field.x)).toBeGreaterThan(560);
    expect(field.threads.takeSnaps()).toHaveLength(0);

    run(field, 0.5, { x: 950, y: 400 });
    expect(heldIn(field)).toBe(0);
    expect(field.threads.takeSnaps().length).toBeGreaterThan(0);

    run(field, 2);
    expect(farthestFromPlace(field)).toBeLessThan(6);
  });

  it('knows a tap on the honey from a tap on the wall', () => {
    const field = makeField();
    field.settle();
    expect(field.burst(430, 400)).toBe(true);
    expect(field.burst(900, 100)).toBe(false);
  });

  it('keeps its shape when the words change', () => {
    const field = makeField();
    field.settle();
    const { xs, ys } = block();
    field.setTargets({ xs: xs.slice(0, 200), ys: ys.slice(0, 200) });

    expect(field.count).toBe(200);
    expect(field.scale.every((size) => size === 1)).toBe(true);
  });
});

describe('drips', () => {
  it('hang only from the bottom of the letters', () => {
    const { xs, ys } = block();
    const edges = findEdges(xs, ys, 6);

    expect(edges.length).toBeGreaterThan(0);
    expect(edges.every(({ y }) => y > 480)).toBe(true);
  });

  it('run down, fall and are gone, so they never pile up', () => {
    const drips = new Drips();
    drips.setEdges([{ x: 430, y: 498 }], FONT_SIZE);
    const count = (): number => {
      let blobs = 0;
      drips.draw(() => (blobs += 1));
      return blobs;
    };
    drips.dollop(100, 100);
    for (let i = 0; i < 60; i++) drips.step(1 / 60, true, 800);
    expect(count()).toBeGreaterThan(3);

    drips.setEdges([], FONT_SIZE);
    for (let i = 0; i < 60 * 40; i++) drips.step(1 / 60, false, 800);
    expect(count()).toBe(0);
  });
});

describe('bees', () => {
  it('fly off when a finger comes near', () => {
    const bees = new Bees();
    bees.setArea({ left: 0, top: 0, ...SCREEN });
    for (let i = 0; i < 300; i++) bees.step(1 / 60, null);
    const [x, y] = bees.toNumbers();
    expect(bees.toNumbers()).toHaveLength(BEE_COUNT * 4);

    bees.scare(x - 5, y, 2);
    for (let i = 0; i < 12; i++) bees.step(1 / 60, null);
    const [afterX, afterY] = bees.toNumbers();
    expect(Math.hypot(afterX - x, afterY - y)).toBeGreaterThan(20);
  });
});

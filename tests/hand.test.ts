import { describe, expect, it, vi } from 'vitest';
import { findArt } from '../src/engine/cursor/art.js';
import { Hand } from '../src/engine/Hand.js';
import { looks as allLooks } from '../src/looks.js';
import { Tide } from '../src/worlds/beach/Tide.js';
import { headRows, POSES, type PoseName } from '../src/worlds/sloths/slothPoses.js';
import { findPlaces } from '../src/worlds/sloths/slothPlaces.js';

/** These draw their pointer themselves, in their own light. */
const OWN_POINTER = [
  'glow',
  'confetti',
  'honey',
  'candy',
  'toxic',
  'constellation',
  'flight',
  'network',
];
const looks = allLooks.map(({ id }) => id);

describe('the cursor of each world', () => {
  it('is never missing: every look has a drawing, or draws its own', () => {
    const missing = looks.filter((look) => !findArt(look) && !OWN_POINTER.includes(look));

    expect(missing).toEqual([]);
  });

  it.each(looks.filter((look) => findArt(look)))('is a drawing that can be read: %s', (look) => {
    const { body, tip } = findArt(look)!;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
    const drawing = new DOMParser().parseFromString(svg, 'image/svg+xml');

    expect(drawing.querySelector('parsererror')).toBeNull();
    expect(tip.every((place) => place >= -3 && place <= 51)).toBe(true);
  });
});

describe('the hand', () => {
  const SCREEN = 1000;
  const makeHand = (look: 'bubbles' | 'beach') => {
    const answer = vi.fn();
    const hand = new Hand(answer);
    hand.setLook(look);
    return { hand, answer };
  };

  it('touches again while it is dragged, where a world can take that', () => {
    const { hand, answer } = makeHand('bubbles');
    hand.press(100, 100, SCREEN);
    hand.move({ x: 110, y: 100, isPressed: true }, SCREEN);
    expect(answer).toHaveBeenCalledTimes(1);

    hand.move({ x: 200, y: 100, isPressed: true }, SCREEN);
    expect(answer).toHaveBeenLastCalledWith(200, 100);
    expect(answer).toHaveBeenCalledTimes(2);
  });

  it('touches once where one wave is enough', () => {
    const { hand, answer } = makeHand('beach');
    hand.press(100, 100, SCREEN);
    hand.move({ x: 900, y: 100, isPressed: true }, SCREEN);

    expect(answer).toHaveBeenCalledTimes(1);
  });

  it('does nothing when it only passes by', () => {
    const { hand, answer } = makeHand('bubbles');
    hand.press(100, 100, SCREEN);
    hand.move({ x: 105, y: 100, isPressed: false }, SCREEN);
    hand.move({ x: 700, y: 100, isPressed: true }, SCREEN);

    expect(answer).toHaveBeenCalledTimes(1);
  });
});

describe('the tide', () => {
  const run = (tide: Tide, seconds: number): void => {
    for (let i = 0; i < seconds * 60; i++) tide.step(1 / 60);
  };

  it('wears the words down little by little, from the bottom up', () => {
    const tide = new Tide();
    tide.roll(1);
    run(tide, 2);
    const [low, high] = [tide.worn[12], tide.worn[50]];

    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(1);
    expect(high).toBe(0);
  });

  it('leaves nothing after both waves, and nothing it did not reach is touched', () => {
    const tide = new Tide();
    tide.roll(0.8);
    run(tide, 12);

    expect(tide.isCalm).toBe(true);
    expect(tide.isGone(0.1, 0.7)).toBe(true);
    expect(tide.isGone(0.1, 1)).toBe(false);
  });
});

describe('sloths', () => {
  const names: PoseName[] = ['hang', 'hammock', 'nap', 'sit'];

  it.each(names)('hold on with four limbs, each with claws: %s', (name) => {
    const pose = POSES[name]({ time: 3, seed: 0.4, wave: 0.5, lookX: 0.3, lookY: -0.2 });

    expect(pose.limbs).toHaveLength(4);
    expect(pose.claws).toHaveLength(4);
    expect(pose.limbs.flat(2).every(Number.isFinite)).toBe(true);
  });

  it('turn their heads without bending them', () => {
    const rows = headRows([0.6, -0.3, 0.2]);
    const row = (i: number): number[] => [...rows.slice(i * 4, i * 4 + 3)];
    const dot = (a: number[], b: number[]): number => a.reduce((sum, x, i) => sum + x * b[i], 0);

    expect(dot(row(0), row(0))).toBeCloseTo(1, 4);
    expect(dot(row(0), row(1))).toBeCloseTo(0, 4);
    expect(dot(row(1), row(2))).toBeCloseTo(0, 4);
  });

  it('find a place on a wide letter, and none where there is no room', () => {
    const bar = { left: 100, right: 500, top: 300, bottom: 340 };
    const letters = [{ ...bar }] as unknown as Parameters<typeof findPlaces>[0]['letters'];
    const depthAt = (x: number, y: number): number =>
      Math.min(x - bar.left, bar.right - x, y - bar.top, bar.bottom - y);
    const ground = { letters, unit: 60, top: 0, bottom: 800, most: 6, depthAt };

    expect(findPlaces(ground)).toHaveLength(1);
    expect(findPlaces({ ...ground, top: 295, bottom: 345 })).toHaveLength(0);
  });
});

import { describe, expect, it } from 'vitest';
import { CandyField, DOING } from '../src/worlds/candy/CandyField.js';
import { ConfettiField } from '../src/worlds/confetti/ConfettiField.js';
import { StarMap } from '../src/worlds/constellation/StarMap.js';
import { FlightField } from '../src/worlds/flight/FlightField.js';
import { Nerves } from '../src/worlds/network/Nerves.js';
import { buildWeb, type Web } from '../src/worlds/shared/Web.js';
import { ToxicField } from '../src/worlds/toxic/ToxicField.js';
import type { ParticleField, Pointer, Targets } from '../src/glow/ParticleField.js';

const SCREEN = { width: 1000, height: 800 };
const FONT_SIZE = 300;
const FRAME_MS = 1000 / 60;

/** Two upright strokes, like the letters "l l". */
const strokes = (spacing: number, wide = 40): Targets => {
  const places = [300, 600].flatMap((left) =>
    Array.from({ length: Math.floor(wide / spacing) * Math.floor(240 / spacing) }, (_, i) => ({
      x: left + (i % Math.floor(wide / spacing)) * spacing,
      y: 280 + Math.floor(i / Math.floor(wide / spacing)) * spacing,
    }))
  );
  return {
    xs: Float32Array.from(places, ({ x }) => x),
    ys: Float32Array.from(places, ({ y }) => y),
  };
};
const run = (field: ParticleField, seconds: number, pointer: Pointer | null = null): void => {
  for (let i = 0; i < seconds * 60; i++) field.step(FRAME_MS, pointer);
};
/** The part of the particles, from 0 to 1, that are where they belong. */
const inPlace = ({ x, y, targetX, targetY, count }: ParticleField, near: number): number =>
  Array.from({ length: count }, (_, i) => Math.hypot(x[i] - targetX[i], y[i] - targetY[i])).filter(
    (far) => far < near
  ).length / count;

describe('Confetti', () => {
  const party = (): ConfettiField => {
    const field = new ConfettiField(SCREEN);
    field.setLetters(FONT_SIZE, false);
    field.setTargets(strokes(8));
    return field;
  };

  it('flies out of the cannons and lands in the words', () => {
    const field = party();
    run(field, 0.5);
    const early = inPlace(field, 6);
    run(field, 6);

    expect(early).toBeLessThan(0.1);
    expect(field.isFormed).toBe(true);
    expect(inPlace(field, 6)).toBeGreaterThan(0.97);
  });

  it('is blown away by a popper, and comes back', () => {
    const field = party();
    run(field, 7);
    field.burst(320, 400);
    run(field, 0.4);
    const blown = inPlace(field, 20);
    run(field, 8);

    expect(blown).toBeLessThan(0.8);
    expect(inPlace(field, 6)).toBeGreaterThan(0.95);
  });
});

describe('Candy', () => {
  /** `spacing` is how big the candies are. Small ones are what a phone shows. */
  const shop = (spacing: number): CandyField => {
    const field = new CandyField(SCREEN);
    field.setLetters(spacing, false);
    field.setTargets(strokes(spacing));
    return field;
  };

  it.each([5, 16])('stays in the words when nobody touches it, at %i pixels', (spacing) => {
    const field = shop(spacing);
    run(field, 8);

    expect(field.isFormed).toBe(true);
    expect(Array.from(field.doing.subarray(0, field.count))).toEqual(
      Array.from({ length: field.count }, () => DOING.held)
    );
  });

  it('falls when it is knocked, never through the floor, and jumps back', () => {
    const field = shop(16);
    run(field, 5);
    expect(field.knock(320, 400, 150)).toBe(true);
    let lowest = 0;
    for (let i = 0; i < 90; i++) {
      run(field, 1 / 60);
      lowest = Math.max(lowest, ...field.y.subarray(0, field.count));
    }
    const loose = field.doing.subarray(0, field.count).filter((doing) => doing === DOING.loose);
    run(field, 9);

    expect(loose.length).toBeGreaterThan(3);
    expect(lowest).toBeGreaterThan(600);
    expect(lowest).toBeLessThanOrEqual(SCREEN.height);
    expect(inPlace(field, 4)).toBeGreaterThan(0.97);
  });

  it('pours candies that are gone after a while', () => {
    const field = shop(16);
    run(field, 4);
    field.pour(500, 200, 16);
    const poured = (): number =>
      field.doing.subarray(field.count, field.total).filter((doing) => doing === DOING.loose)
        .length;

    expect(poured()).toBe(16);
    run(field, 7);
    expect(poured()).toBe(0);
  });
});

describe('Toxic', () => {
  it('melts the letter that was touched and not the other, and then rebuilds it', () => {
    const field = new ToxicField(SCREEN);
    field.setLetters(FONT_SIZE, 6, false);
    field.setTargets(strokes(6));
    run(field, 6);
    expect(inPlace(field, 12)).toBeGreaterThan(0.99);

    expect(field.melt(320, 400)).toBe(true);
    run(field, 1.6);
    const away = (left: boolean): number =>
      Array.from({ length: field.count }, (_, i) => i).filter(
        (i) => field.targetX[i] < 450 === left && field.y[i] - field.targetY[i] > 40
      ).length;
    expect(away(true)).toBeGreaterThan(field.count / 5);
    expect(away(false)).toBe(0);

    run(field, 8);
    expect(inPlace(field, 12)).toBeGreaterThan(0.99);
  });
});

describe('Far stars', () => {
  const flight = (): FlightField => {
    const field = new FlightField(SCREEN);
    field.setTargets(strokes(8));
    return field;
  };

  it('comes apart when the finger moves, and lines up again when it rests', () => {
    const field = flight();
    run(field, 6);
    // The camera is never quite still, so that the depth can be seen.
    expect(inPlace(field, 14)).toBeGreaterThan(0.99);

    for (let i = 0; i < 15; i++) field.step(FRAME_MS, { x: 300 + i * 25, y: 400, radius: 100 });
    const moved = inPlace(field, 14);
    run(field, 5, { x: 650, y: 400, radius: 100 });

    expect(moved).toBeLessThan(0.7);
    expect(inPlace(field, 14)).toBeGreaterThan(0.99);
  });

  it('jumps to another place, once for each tap', () => {
    const field = flight();
    run(field, 4);
    const { place } = field;
    field.leap(500, 400);
    run(field, 0.3);
    field.leap(100, 100); // Already on the way.
    expect(field.warp).toBeGreaterThan(0.1);
    run(field, 5);

    expect(field.place).toBe(place + 1);
    expect(field.warp).toBe(0);
    expect(inPlace(field, 14)).toBeGreaterThan(0.99);
  });
});

const makeWeb = (isJoined: boolean, isRightToLeft = false): Web =>
  buildWeb({
    ...strokes(8),
    spacing: 8,
    apart: 34,
    speed: 400,
    across: 1,
    isRightToLeft,
    isJoined,
  });

describe('a web along the letters', () => {
  it('links along each letter, and never across the gap between them', () => {
    const { nodes, links } = makeWeb(false);

    expect(nodes.length).toBeGreaterThan(8);
    expect(links.length).toBeGreaterThan(5);
    links.forEach(({ from, to }) => expect(nodes[from].x < 450).toBe(nodes[to].x < 450));
  });

  it('bridges the letters once when it is joined', () => {
    expect(makeWeb(true).links.filter(({ isBridge }) => isBridge)).toHaveLength(1);
  });

  it('starts from the right in Hebrew', () => {
    const { nodes } = makeWeb(false, true);
    const first = nodes.reduce((a, b) => (a.bornAt <= b.bornAt ? a : b));

    expect(first.x).toBeGreaterThan(450);
  });

  it('copes with no words at all', () => {
    const empty = { xs: new Float32Array(), ys: new Float32Array() };
    const web = buildWeb({
      ...empty,
      spacing: 8,
      apart: 34,
      speed: 400,
      across: 1,
      isRightToLeft: false,
      isJoined: true,
    });

    expect(web).toEqual({ nodes: [], links: [], formedAt: 0 });
  });
});

describe('Constellation', () => {
  it('ties a new star to the ones nearest to it, and lets it go in the end', () => {
    const map = new StarMap();
    const web = makeWeb(false);
    map.setWeb(web, false, FONT_SIZE, 1);
    const step = (seconds: number): void => {
      for (let i = 0; i < seconds * 60; i++) map.step(1 / 60, null, SCREEN);
    };
    step(web.formedAt + 0.5);
    expect(map.isFormed).toBe(true);
    map.light(380, 400);

    expect(map.newStars[0].ties).toHaveLength(3);
    map.newStars[0].ties.forEach((i) => expect(map.stars[i].x).toBeLessThan(450));
    step(17);
    expect(map.newStars).toEqual([]);
  });
});

describe('All connected', () => {
  it('carries a tap through every letter', () => {
    const nerves = new Nerves();
    const web = makeWeb(true);
    nerves.setWeb(web, true, 1);
    nerves.wake(300, 280);
    const woken = new Set<number>();
    for (let i = 0; i < 60 * 4; i++) {
      nerves.step(1 / 60, null, 0);
      nerves.cells.forEach(({ charge }, cell) => charge > 0.85 && woken.add(cell));
    }

    expect(woken.size).toBe(nerves.cells.length);
  });
});

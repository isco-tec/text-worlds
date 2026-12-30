import { describe, expect, it } from 'vitest';
import { ParticleField, type Pointer } from '../src/glow/ParticleField.js';

const BOUNDS = { width: 800, height: 600 };

/** A 20 by 10 block of targets with its top left corner at `left`, 300. */
const block = (left: number, columns = 20) => {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let c = 0; c < columns; c++)
    for (let r = 0; r < 10; r++) {
      xs.push(left + c * 5);
      ys.push(300 + r * 5);
    }
  return { xs: Float32Array.from(xs), ys: Float32Array.from(ys) };
};
const run = (
  field: ParticleField,
  ms: number,
  pointer: Pointer | null = null,
  frame = 1000 / 60
) => {
  for (let i = 0; i < Math.round(ms / frame); i++) field.step(frame, pointer);
};
const settled = (left = 300) => {
  const field = new ParticleField(BOUNDS);
  field.setTargets(block(left));
  run(field, 4000);
  return field;
};
const farthestFromTarget = (field: ParticleField) => {
  let most = 0;
  for (let i = 0; i < field.count; i++)
    most = Math.max(most, Math.hypot(field.x[i] - field.targetX[i], field.y[i] - field.targetY[i]));
  return most;
};

describe('particle field', () => {
  it('brings every particle to its place', () => {
    const field = settled();

    expect(field.count).toBe(200);
    expect(farthestFromTarget(field)).toBeLessThan(0.5);
  });

  it('glides to new text from where the old text was, without scattering', () => {
    const field = settled(300);

    field.setTargets(block(320, 24));

    expect(field.count).toBe(240);
    for (let i = 0; i < field.count; i++) {
      expect(field.x[i]).toBeGreaterThanOrEqual(290);
      expect(field.x[i]).toBeLessThanOrEqual(410);
      expect(field.y[i]).toBeGreaterThanOrEqual(290);
      expect(field.y[i]).toBeLessThanOrEqual(355);
    }
    run(field, 4000);
    expect(farthestFromTarget(field)).toBeLessThan(0.5);
  });

  it('empties when there is no text, and fills again afterwards', () => {
    const field = settled();

    field.setTargets({ xs: new Float32Array(), ys: new Float32Array() });
    expect(field.count).toBe(0);
    field.setTargets(block(300));
    run(field, 4000);

    expect(field.count).toBe(200);
    expect(farthestFromTarget(field)).toBeLessThan(0.5);
  });

  it('keeps a clear space around a pointer that is held still', () => {
    const field = settled();
    const pointer = { x: 350, y: 322, radius: 40 };

    run(field, 3000, pointer);

    for (let i = 0; i < field.count; i++)
      expect(Math.hypot(field.x[i] - pointer.x, field.y[i] - pointer.y)).toBeGreaterThan(8);
  });

  it('survives a pointer exactly on top of a particle', () => {
    const field = settled();
    const pointer = { x: field.x[0], y: field.y[0], radius: 60 };

    run(field, 500, pointer);

    for (let i = 0; i < field.count; i++) {
      expect(Number.isFinite(field.x[i])).toBe(true);
      expect(Number.isFinite(field.y[i])).toBe(true);
    }
    run(field, 4000);
    expect(farthestFromTarget(field)).toBeLessThan(0.5);
  });

  it('moves at the same speed on a 60 Hz and a 120 Hz screen', () => {
    const at = (frame: number) => {
      const field = settled(100);
      field.setTargets(block(500));
      run(field, 200, null, frame);
      return field.x[0];
    };

    expect(Math.abs(at(1000 / 60) - at(1000 / 120))).toBeLessThan(8);
  });

  it('does not jump after the tab has been in the background', () => {
    const field = settled(100);
    field.setTargets(block(500));

    field.step(60_000, null);

    expect(field.x[0]).toBeLessThan(400);
    expect(Number.isFinite(field.x[0])).toBe(true);
  });
});

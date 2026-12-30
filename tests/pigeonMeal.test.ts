import { describe, expect, it } from 'vitest';
import { Meal } from '../src/worlds/pigeons/Meal.js';

const UNIT = 20;
const ROOF = { top: 500, bottom: 530 };
const run = (meal: Meal, seconds: number, eat = (): void => undefined): void => {
  for (let i = 0; i < seconds * 60; i++) {
    meal.step(1 / 60, UNIT, 1000);
    eat();
  }
};

describe('bread for the pigeons', () => {
  it('falls onto the roof and stays on the screen', () => {
    const meal = new Meal();
    meal.serve(10, 100, UNIT, ROOF);
    run(meal, 4);

    const { data, count } = meal.rows;
    const crumbs = Array.from({ length: count }, (_, i) => [data[i * 4], data[i * 4 + 1]]);
    expect(count).toBeGreaterThan(0);
    expect(crumbs.every(([x]) => x >= UNIT && x <= 1000 - UNIT)).toBe(true);
    expect(crumbs.every(([, y]) => y >= ROOF.top && y <= ROOF.bottom)).toBe(true);
  });

  it('is gone sooner where someone pecks, and never lies there forever', () => {
    const eaten = new Meal();
    eaten.serve(500, 100, UNIT, ROOF);
    const pecks = (): void => {
      for (let x = 0; x <= 1000; x += UNIT) eaten.peck(x, UNIT, 1 / 60);
    };
    run(eaten, 7, pecks);
    expect(eaten.isServed).toBe(false);

    const left = new Meal();
    left.serve(500, 100, UNIT, ROOF);
    run(left, 7);
    expect(left.isServed).toBe(true);
    run(left, 9);
    expect(left.isServed).toBe(false);
    expect(left.find(0.5)).toBeNull();
  });
});

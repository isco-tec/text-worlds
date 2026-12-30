import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CellGrid } from '../src/worlds/life/CellGrid.js';

describe('Game of Life', () => {
  const alive = (grid: CellGrid): number[] =>
    Array.from({ length: grid.columns * grid.rows }, (_, i) => i).filter(
      (i) => grid.data[i * 4] > 0
    );

  it('follows the rules: three in a row turn on the spot', () => {
    const grid = new CellGrid(5, 5);
    [1, 2, 3].forEach((column) => grid.seed(column, 2));

    grid.step();
    expect(alive(grid)).toEqual([7, 12, 17]);
    grid.step();
    expect(alive(grid)).toEqual([11, 12, 13]);
  });

  it('keeps the letters alive, lets them go, and brings them back', () => {
    const grid = new CellGrid(20, 20);
    const home = new Uint8Array(400);
    for (let row = 5; row < 15; row++) home[row * 20 + 10] = 1;
    const isWhole = (): boolean => alive(grid).filter((i) => home[i] > 0).length === 10;
    grid.setHome(home, () => 1);

    grid.step();
    expect(isWhole()).toBe(true);
    grid.free(10, 10, 6, 10);
    grid.step();
    expect(isWhole()).toBe(false);
    for (let i = 0; i < 30; i++) grid.step();
    expect(isWhole()).toBe(true);
  });
});

/** What is raised, and to which power, for every `pow` in a shader. */
function findPowers(source: string): Array<{ base: string; power: string }> {
  return [...source.matchAll(/(?<![\w.])pow\(/g)].map(({ index, 0: { length } }) => {
    const parts = [''];
    for (let i = index + length, depth = 1; depth > 0; i++) {
      const sign = source[i];
      depth += Number(sign === '(') - Number(sign === ')');
      if (sign === ',' && depth === 1) parts.push('');
      else if (depth > 0) parts[parts.length - 1] += sign;
    }
    return { base: parts[0].trim(), power: parts[1].trim() };
  });
}

describe('shaders on a phone', () => {
  // The chip in many Samsung phones answers `pow(0.0, 1.5)` with "not a number", which is drawn
  // as black. Whole powers are fine, and so is a number that is never 0.
  it('never raises something that can be 0 to a broken power', () => {
    const places = ['src/worlds/**/*.ts', 'src/glow/*.ts', 'src/engine/**/*.ts'];
    const risky = globSync(places).flatMap((file) =>
      findPowers(readFileSync(file, 'utf8'))
        .filter(({ power }) => !/^\d+\.0*$/.test(power))
        .filter(({ base }) => !base.includes('1e-6') && Number.isNaN(Number(base)))
        .map(({ base, power }) => `${file}: pow(${base}, ${power})`)
    );

    expect(globSync(places).length).toBeGreaterThan(100);
    expect(risky).toEqual([]);
  });
});

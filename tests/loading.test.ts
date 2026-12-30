import { describe, expect, it } from 'vitest';
import { looks } from '../src/looks.js';
import { loadWorld } from '../src/worlds/createWorld.js';

describe('loading', () => {
  it.each(looks.map(({ id }) => id))('finds the world of %s', async (look) => {
    await expect(loadWorld(look)).resolves.toBeTypeOf('function');
  });
});

import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settings } from '../scripts/settings.mjs';
import { createTextWorld } from '../src/createTextWorld.js';
import '../src/element.js';
import { TextWorld } from '../src/react.js';
import { fakeCanvases, fakeScreen } from './fakes.js';

vi.mock('../src/worlds/createWorld.js', () => ({ loadWorld: vi.fn() }));
vi.mock('../src/core/fonts.js', () => ({ DEFAULT_FONT: 'Lacquer', loadFonts: async () => {} }));

const MARK = 'text-worlds · pixels.iscovici.com';

const madeWith = (canvas: Element | null | undefined): string | null | undefined =>
  canvas?.getAttribute('data-made-with');

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  fakeCanvases();
  fakeScreen();
});

afterEach(() => document.body.replaceChildren());

describe('the mark that says where a drawing comes from', () => {
  it('is on the canvas that is put into an element', () => {
    document.body.innerHTML = '<h1>Hello</h1>';
    const title = document.body.firstElementChild!;
    const world = createTextWorld(title);
    expect(madeWith(title.querySelector('canvas'))).toBe(MARK);
    world.destroy();
    expect(title.outerHTML).toBe('<h1>Hello</h1>');
  });

  it('is on a canvas of your own, until the world is destroyed', () => {
    document.body.innerHTML = '<canvas>Hello</canvas>';
    const canvas = document.body.firstElementChild!;
    const world = createTextWorld(canvas);
    expect(madeWith(canvas)).toBe(MARK);
    world.destroy();
    expect(madeWith(canvas)).toBeNull();
  });

  it('is on the canvas of <text-worlds>', () => {
    document.body.innerHTML = '<text-worlds>Hello</text-worlds>';
    const element = document.body.firstElementChild!;
    expect(madeWith(element.shadowRoot?.querySelector('canvas'))).toBe(MARK);
  });

  it('is on the canvas of <TextWorld>', async () => {
    const page = document.body.appendChild(document.createElement('div'));
    const root = createRoot(page);
    await act(async () => root.render(<TextWorld>Hello</TextWorld>));
    expect(madeWith(page.querySelector('canvas'))).toBe(MARK);
    await act(async () => root.unmount());
  });
});

describe('the line at the top of each built file', () => {
  it('has the copyright of the license, the license, and the site', () => {
    const [copyright] = readFileSync('LICENSE', 'utf8').match(/^Copyright .+$/m)!;
    const banner = settings.banner.js;
    expect(banner).toContain(copyright.replace('Copyright (c)', '©'));
    expect(banner).toContain('MIT license');
    expect(banner).toContain('https://pixels.iscovici.com');
    // The usual sign for a comment to keep. Some tools drop it all the same; the label on the canvas stays.
    expect(banner).toMatch(/^\/\*! .+ \*\/$/);
  });
});

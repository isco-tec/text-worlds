import { act, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { joinLive, leaveLive, MOST_LIVE } from '../src/core/liveWorlds.js';
import { readWords } from '../src/core/readWords.js';
import { createTextWorld } from '../src/createTextWorld.js';
import '../src/element.js';
import { looks } from '../src/looks.js';
import { TextWorld, type TextWorldRef } from '../src/react.js';
import type { TextWorldHandle } from '../src/types.js';
import { fakeCanvases, fakeScreen, fakeWorld, type FakeWorld } from './fakes.js';
import { countWatchers, observers, setMedia } from './setup.js';

const load = vi.hoisted(() => vi.fn());
vi.mock('../src/worlds/createWorld.js', () => ({ loadWorld: load }));
vi.mock('../src/core/fonts.js', () => ({ DEFAULT_FONT: 'Lacquer', loadFonts: async () => {} }));

let screen: ReturnType<typeof fakeScreen>;
let made: FakeWorld[];
let handles: TextWorldHandle[];

const html = (source: string): HTMLElement => {
  document.body.innerHTML = source;
  return document.body.firstElementChild as HTMLElement;
};
const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
/** Scrolls the newest world into sight, or out of it. */
const see = async (isSeen = true, which = observers.seen.length - 1): Promise<void> => {
  observers.seen[which].tell(isSeen);
  await settle();
};
const start = (...args: Parameters<typeof createTextWorld>): TextWorldHandle => {
  const handle = createTextWorld(...args);
  handles.push(handle);
  return handle;
};
const press = (canvas: Element, x: number, y: number): void => {
  const event = new Event('pointerdown', { bubbles: true });
  Object.assign(event, { clientX: x, clientY: y, isPrimary: true, button: 0, buttons: 1 });
  Object.assign(event, { pointerType: 'mouse' });
  canvas.dispatchEvent(event);
};

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  fakeCanvases();
  screen = fakeScreen();
  made = [];
  handles = [];
  load.mockReset().mockImplementation(async () => () => {
    made.push(fakeWorld());
    return made[made.length - 1];
  });
});

afterEach(() => {
  handles.forEach((handle) => handle.destroy());
  document.body.replaceChildren();
});

describe('createTextWorld', () => {
  it('keeps the words in the page, and shows them until the world is there', async () => {
    const title = html('<h1 id="title">Hello <em>there</em></h1>');
    const world = start('#title', { look: 'sea' });
    const words = title.querySelector('span')!;
    expect([world.status, words.style.opacity]).toEqual(['waiting', '']);

    await see();
    screen.repaint(2);

    expect(world.status).toBe('running');
    expect(title.dataset.textWorld).toBe('running');
    expect(title.textContent).toBe('Hello there');
    expect(words.style.opacity).toBe('0');
    expect(title.querySelector('canvas')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('loads nothing before it is near the screen, and rests when it leaves', async () => {
    html('<h1 id="title">Hello</h1>');
    start('#title');
    await see(false);
    expect(load).not.toHaveBeenCalled();

    await see();
    screen.repaint(2);
    expect(screen.isBusy).toBe(true);
    await see(false);
    expect(screen.isBusy).toBe(false);
    await see();
    expect(screen.isBusy).toBe(true);
  });

  it('leaves the plain words where the world can not be drawn', async () => {
    load.mockResolvedValue(() => null);
    const title = html('<h1 id="title">Hello</h1>');
    const onStatus = vi.fn();
    const world = start('#title', { onStatus });
    await see();

    expect(world.status).toBe('plain');
    expect(onStatus.mock.calls).toEqual([['plain']]);
    expect(title.querySelector('span')!.style.opacity).toBe('');
    expect(title.querySelector('canvas')!.style.visibility).toBe('hidden');
    expect(() => world.snapshot()).toThrow(/no picture/);
  });

  it('puts everything back when it is destroyed', async () => {
    const title = html('<h1 id="title">Hello <em>there</em></h1>');
    const before = title.outerHTML;
    const world = start('#title');
    await see();
    screen.repaint(2);
    world.destroy();
    world.destroy();

    expect(title.outerHTML.replace(' style=""', '')).toBe(before);
    expect(made[0].dispose).toHaveBeenCalled();
    expect(observers.seen[0].disconnect).toHaveBeenCalled();
    expect(observers.sized[0].disconnect).toHaveBeenCalled();
    expect([countWatchers(), screen.isBusy]).toEqual([0, false]);
  });

  it('changes the words on the page along with the picture', async () => {
    const title = html('<h1 id="title">Hello</h1>');
    const world = start('#title');
    await see();
    screen.repaint(2);
    world.update({ text: 'Bye\nnow' });
    await settle();
    screen.repaint();

    expect(readWords(title)).toBe('Bye\nnow');
    expect(made[0].setTargets).toHaveBeenCalledTimes(2);
  });

  it('answers a press where it was, and a tap from code in the middle', async () => {
    const title = html('<h1 id="title">Hello</h1>');
    const world = start('#title');
    await see();
    screen.repaint(2);
    press(title.querySelector('canvas')!, 30, 40);
    world.tap();

    expect(made[0].burst.mock.calls).toEqual([
      [30, 40],
      [500, 300],
    ]);
  });

  it('pauses and plays', async () => {
    html('<h1 id="title">Hello</h1>');
    const world = start('#title');
    await see();
    screen.repaint(2);
    world.pause();
    expect(screen.isBusy).toBe(false);
    world.tap();
    expect(made[0].burst).not.toHaveBeenCalled();
    world.play();
    expect(screen.isBusy).toBe(true);
  });

  it('uses fireworks for a look that does not exist, and says so', async () => {
    html('<h1 id="title">Hello</h1>');
    start('#title', { look: 'nothing' as never });
    await see();

    expect(load).toHaveBeenCalledWith('glow');
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('"nothing"'));
  });

  it('works on a canvas of your own, which then says the words', async () => {
    const canvas = html('<canvas id="mine"></canvas>');
    const world = start(canvas, { text: 'Hello\nyou' });
    await see();
    screen.repaint(2);
    expect(world.status).toBe('running');
    expect(canvas.getAttribute('aria-label')).toBe('Hello you');
    expect(canvas.getAttribute('role')).toBe('img');
    world.destroy();
    expect(canvas.hasAttribute('aria-label')).toBe(false);
  });

  it('gives the canvas its own size back', async () => {
    const canvas = html('<canvas id="mine" width="300" height="150"></canvas>');
    const world = start(canvas, { text: 'Hello' });
    await see();
    screen.repaint(2);
    expect(canvas.getAttribute('width')).not.toBe('300');
    world.destroy();
    expect(canvas.outerHTML.replace(' style=""', '')).toBe(
      '<canvas id="mine" width="300" height="150"></canvas>'
    );
  });

  it('puts a new world in the place of the old one', async () => {
    const title = html('<h1 id="title">Hello</h1>');
    start('#title');
    await see();
    screen.repaint(2);
    const second = start('#title', { look: 'sea' });
    expect(made[0].dispose).toHaveBeenCalled();
    expect(title.querySelectorAll('canvas')).toHaveLength(1);
    second.destroy();
    expect(title.innerHTML).toBe('Hello');
  });

  it('says which element is missing', () => {
    expect(() => createTextWorld('#nowhere')).toThrow(/#nowhere/);
  });
});

describe('people who want less motion', () => {
  it('get a picture that stands still, and no answer to a press', async () => {
    setMedia({ reduced: true });
    const title = html('<h1 id="title">Hello</h1>');
    const world = start('#title');
    await see();
    screen.repaint(400);

    expect(world.status).toBe('still');
    expect(screen.isBusy).toBe(false);
    press(title.querySelector('canvas')!, 30, 40);
    expect(made[0].burst).not.toHaveBeenCalled();
  });

  it('get it also when they change their mind while the page is open', async () => {
    html('<h1 id="title">Hello</h1>');
    const world = start('#title');
    await see();
    screen.repaint(2);
    setMedia({ reduced: true });
    screen.repaint(400);
    expect([world.status, screen.isBusy]).toEqual(['still', false]);

    setMedia({ reduced: false });
    expect([world.status, screen.isBusy]).toEqual(['running', true]);
  });

  it('get the new look when it changes, once, and then nothing runs', async () => {
    setMedia({ reduced: true });
    html('<h1 id="title">Hello</h1>');
    const world = start('#title', { look: 'sea' });
    await see();
    screen.repaint(400);
    world.update({ look: 'lava' });
    await settle();
    screen.repaint(400);

    expect(made).toHaveLength(2);
    expect(made[1].steps.length).toBeGreaterThan(0);
    expect([world.status, screen.isBusy]).toEqual(['still', false]);
  });

  it('keep the plain words where the system chooses the colors', async () => {
    setMedia({ forced: true });
    html('<h1 id="title">Hello</h1>');
    const world = start('#title');
    await see();

    expect(world.status).toBe('plain');
    expect(load).not.toHaveBeenCalled();
  });
});

describe('a world that is paused', () => {
  it('still shows a new look', async () => {
    html('<h1 id="title">Hello</h1>');
    const world = start('#title', { look: 'sea' });
    await see();
    screen.repaint(2);
    world.pause();
    world.update({ look: 'lava' });
    await settle();
    screen.repaint(400);

    expect(made[1].steps.length).toBeGreaterThan(0);
    expect(screen.isBusy).toBe(false);
  });
});

describe('many worlds on one page', () => {
  it('does not wake the ones that sleep when their look changes', async () => {
    document.body.innerHTML = '<h2>Hello</h2>'.repeat(MOST_LIVE + 1);
    const worlds = [...document.querySelectorAll('h2')].map((title) => start(title));
    for (let i = 0; i < worlds.length; i++) {
      await see(true, i);
      await see(false, i);
    }
    expect(made).toHaveLength(MOST_LIVE + 1);
    worlds[0].update({ look: 'lava' });
    await settle();
    expect(load).toHaveBeenLastCalledWith('lava');
    expect(made).toHaveLength(MOST_LIVE + 1);

    await see(true, 0);
    expect(made).toHaveLength(MOST_LIVE + 2);
  });

  it('lets the ones out of sight give their graphics chip back, and wakes them again', async () => {
    document.body.innerHTML = '<h2>Hello</h2>'.repeat(MOST_LIVE + 1);
    const titles = [...document.querySelectorAll('h2')];
    titles.forEach((title) => start(title));
    for (let i = 0; i < MOST_LIVE; i++) await see(true, i);
    screen.repaint(2);
    await see(false, 0);
    await see(true, MOST_LIVE);
    expect(made[0].dispose).toHaveBeenCalled();
    expect(made[1].dispose).not.toHaveBeenCalled();

    await see(false, 1);
    await see(true, 0);
    expect(made).toHaveLength(MOST_LIVE + 2);
  });

  it('never puts one to sleep that somebody is looking at', () => {
    const worlds = Array.from({ length: MOST_LIVE + 3 }, () => ({
      isOnScreen: true,
      sleep: vi.fn(),
    }));
    worlds.forEach(joinLive);
    worlds.forEach(({ sleep }) => expect(sleep).not.toHaveBeenCalled());
    worlds.forEach(leaveLive);
  });
});

describe('<text-worlds>', () => {
  it('reads its words and attributes, and follows changes to them', async () => {
    const element = html('<text-worlds look="lava">Hello<br>you</text-worlds>');
    const heard = vi.fn();
    element.addEventListener('statuschange', heard);
    await see();
    screen.repaint(2);
    expect(load).toHaveBeenLastCalledWith('lava');
    expect(heard).toHaveBeenCalledTimes(1);
    expect(document.querySelector('text-worlds')!.status).toBe('running');

    element.setAttribute('look', 'sea');
    await settle();
    expect(load).toHaveBeenLastCalledWith('sea');
    element.removeAttribute('look');
    await settle();
    expect(load).toHaveBeenLastCalledWith('glow');
  });

  it('stops when it leaves the page, and starts when it comes back', async () => {
    const element = html('<text-worlds>Hello</text-worlds>');
    await see();
    screen.repaint(2);
    element.remove();
    expect(made[0].dispose).toHaveBeenCalled();

    document.body.append(element);
    await see();
    expect(made).toHaveLength(2);
  });
});

describe('<text-worlds> before its file is loaded', () => {
  it('keeps a look that was set early', async () => {
    const element = document.createElement('text-worlds');
    Object.defineProperty(element, 'look', { value: 'sea', configurable: true, writable: true });
    document.body.append(element);
    expect(element.getAttribute('look')).toBe('sea');
    element.look = 'lava';
    expect(element.getAttribute('look')).toBe('lava');
  });
});

describe('<TextWorld> for React', () => {
  it('leaves the size and place to the CSS of the page', () => {
    const source = renderToString(<TextWorld className="absolute inset-0">Hello</TextWorld>);
    expect(source).toMatch(/^<div class="absolute inset-0">/);
  });

  it('starts again on the new element when the tag changes', async () => {
    const box = html('<div></div>');
    const root = createRoot(box);
    await act(async () => root.render(<TextWorld as="h1">Hello</TextWorld>));
    await act(() => see());
    await act(async () => root.render(<TextWorld as="h2">Hello</TextWorld>));
    await act(() => see());
    screen.repaint(2);

    expect(made).toHaveLength(2);
    expect(made[0].dispose).toHaveBeenCalled();
    expect(box.querySelector('h2')!.dataset.textWorld).toBe('running');
    await act(async () => root.unmount());
  });

  it('hears about words that change in a component inside', async () => {
    const box = html('<div></div>');
    const root = createRoot(box);
    let count = (_: number): void => undefined;
    const Count = () => {
      const [number, setNumber] = useState(3);
      count = setNumber;
      return <>{number}</>;
    };
    await act(async () =>
      root.render(
        <TextWorld>
          <Count />
        </TextWorld>
      )
    );
    await act(() => see());
    screen.repaint(2);
    await act(async () => count(2));
    await settle();
    screen.repaint();

    expect(made[0].setTargets).toHaveBeenCalledTimes(2);
    await act(async () => root.unmount());
  });

  it('sends the words from the server, for people and for search engines', () => {
    const source = renderToString(
      <TextWorld as="h1" look="sea" className="big">
        Hello
      </TextWorld>
    );

    expect(source).toMatch(/^<h1 class="big"/);
    expect(source).toContain('>Hello</span>');
  });

  it('runs, follows its props, and cleans up, also in strict mode', async () => {
    const box = html('<div></div>');
    const root = createRoot(box);
    const ref = { current: null as TextWorldRef | null };
    const show = (look: 'sea' | undefined, words: string) =>
      act(async () =>
        root.render(
          <StrictMode>
            <TextWorld ref={ref} look={look}>
              {words}
            </TextWorld>
          </StrictMode>
        )
      );
    await show('sea', 'Hello');
    await act(() => see());
    screen.repaint(2);
    expect(ref.current!.status).toBe('running');
    expect(made).toHaveLength(1);

    await show(undefined, 'Bye');
    await settle();
    expect(load).toHaveBeenLastCalledWith('glow');
    expect(box.textContent).toBe('Bye');

    await act(async () => root.unmount());
    expect([countWatchers(), screen.isBusy]).toEqual([0, false]);
  });
});

describe('reading words', () => {
  it.each([
    ['  Hello\n   you  ', 'Hello you'],
    ['Hello<br>you', 'Hello\nyou'],
    ['<b>Hel</b>lo <!-- no --><script>no</script>', 'Hello'],
    ['', ''],
  ])('takes %j as %j', (source, words) => {
    const element = document.createElement('div');
    element.innerHTML = source;
    expect(readWords(element)).toBe(words);
  });
});

describe('the looks', () => {
  it('have a name, a hint and two colors each, and no two the same', () => {
    expect(looks).toHaveLength(54);
    expect(new Set(looks.map(({ id }) => id)).size).toBe(looks.length);
    expect(new Set(looks.map(({ name }) => name)).size).toBe(looks.length);
    looks.forEach(({ hint, colors }) => {
      expect(hint).toMatch(/^[A-Z].*\.$/);
      colors.forEach((color) => expect(color).toMatch(/^#[0-9a-f]{6}$/));
    });
  });
});

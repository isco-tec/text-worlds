import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorldEngine, type Words } from '../src/engine/WorldEngine.js';
import type { Look } from '../src/looks.js';
import { fakeCanvases, fakeScreen, fakeWorld, type FakeWorld } from './fakes.js';

const load = vi.hoisted(() => vi.fn());
vi.mock('../src/worlds/createWorld.js', () => ({ loadWorld: load }));

const SCREEN = { width: 1000, height: 600 };
const WORDS: Words = {
  text: 'Yo!',
  fontFamily: 'Lacquer',
  lineHeight: 1,
  padding: { top: 0, right: 0, bottom: 0, left: 0 },
};

let screen: ReturnType<typeof fakeScreen>;
let made: FakeWorld[];

const setUp = async (words: Partial<Words> = {}, look: Look = 'sea') => {
  const events = { onDraw: vi.fn(), onFail: vi.fn() };
  const canvas = document.createElement('canvas');
  const engine = new WorldEngine(canvas, { ...SCREEN, ...events });
  engine.setWords({ ...WORDS, ...words });
  await engine.setLook(look);
  return { engine, canvas, ...events };
};
/** The box around the words, as the newest world was told. */
const edges = () => {
  const { xs, ys } = made[made.length - 1].setTargets.mock.lastCall![0];
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
};

beforeEach(() => {
  fakeCanvases();
  screen = fakeScreen();
  made = [];
  load.mockReset().mockImplementation(async () => () => {
    made.push(fakeWorld());
    return made[made.length - 1];
  });
});

describe('the engine', () => {
  it('puts the words in the middle of the room that the padding leaves', async () => {
    const { engine } = await setUp();
    engine.frame(16);
    expect((edges().left + edges().right) / 2).toBeCloseTo(500, -1);

    engine.setWords({ ...WORDS, padding: { top: 0, right: 400, bottom: 0, left: 0 } });
    engine.frame(16);
    expect((edges().left + edges().right) / 2).toBeCloseTo(300, -1);
    expect(made[0].setArea).toHaveBeenLastCalledWith({ left: 0, top: 0, width: 600, height: 600 });
  });

  it.each(['one two three four five six seven '.repeat(3), 'a'.repeat(120)])(
    'keeps all of a long text inside the padding: %s',
    async (text) => {
      const { engine } = await setUp({
        text,
        padding: { top: 100, right: 200, bottom: 150, left: 0 },
      });
      engine.frame(16);

      expect(edges().left).toBeGreaterThanOrEqual(0);
      expect(edges().right).toBeLessThanOrEqual(800);
      expect(edges().top).toBeGreaterThanOrEqual(99);
      expect(edges().bottom).toBeLessThanOrEqual(451);
    }
  );

  it('keeps the feet of the letters out of the street, where a world has one', async () => {
    const lowest = async (text: string, look: Look) => {
      const { engine } = await setUp({ text }, look);
      engine.frame(16);
      return edges().bottom / SCREEN.height;
    };
    const tall = 'Glad\njolly';

    expect(await lowest(tall, 'sea')).toBeGreaterThan(0.8);
    expect(await lowest(tall, 'neon')).toBeLessThanOrEqual(0.77);
    // Words that have room anyway stay in the middle.
    expect(await lowest('Hello', 'neon')).toBeCloseTo(await lowest('Hello', 'sea'), 2);
  });

  it('uses the size that was asked for, unless it does not fit', async () => {
    const { engine } = await setUp({ fontSize: 60 });
    engine.frame(16);
    expect(made[0].setTargets.mock.lastCall![2].fontSize).toBe(60);

    engine.setWords({ ...WORDS, fontSize: 5000 });
    engine.frame(16);
    expect(edges().right).toBeLessThanOrEqual(1000);
  });

  it('works the words out once for all the changes between two frames', async () => {
    const { engine } = await setUp();
    engine.resize(800, 500);
    engine.setWords({ ...WORDS, text: 'Hello' });
    engine.frame(16);
    engine.frame(16);

    expect(made[0].setTargets).toHaveBeenCalledTimes(1);
  });

  it('tells when the first picture of a look is there, once', async () => {
    const { engine, onDraw } = await setUp();
    expect(onDraw).not.toHaveBeenCalled();
    engine.frame(16);
    engine.frame(16);
    expect(onDraw).toHaveBeenCalledTimes(1);

    await engine.setLook('lava');
    engine.frame(16);
    expect(onDraw).toHaveBeenCalledTimes(2);
    expect(made[0].dispose).toHaveBeenCalled();
  });

  it('shows the look that was asked for last, however slow the others are', async () => {
    const { engine } = await setUp();
    let arrive: (maker: () => FakeWorld) => void = () => undefined;
    load.mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
    const slow = vi.fn(fakeWorld);

    const first = engine.setLook('lava');
    await engine.setLook('honey');
    arrive(slow);
    await first;

    expect(slow).not.toHaveBeenCalled();
    expect(made).toHaveLength(2);
  });

  it('starts anew when the graphics chip was taken away, and gives up after a few times', async () => {
    const { engine, onFail } = await setUp();
    for (let i = 0; i < 3; i++) {
      engine.frame(16);
      made[made.length - 1].isLost = true;
      engine.frame(16);
    }
    expect(made).toHaveLength(4);
    expect(onFail).not.toHaveBeenCalled();

    made[3].isLost = true;
    engine.frame(16);
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['its file does not load', () => load.mockRejectedValueOnce(new Error('offline'))],
    ['there is no graphics chip', () => load.mockResolvedValueOnce(() => null)],
    [
      'a shader does not work',
      () =>
        load.mockResolvedValueOnce(() => {
          throw new Error('shader');
        }),
    ],
  ])('says so when %s', async (_, prepare) => {
    prepare();
    const { onFail } = await setUp();

    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('says so when a frame goes wrong, and stops', async () => {
    const { engine, onFail } = await setUp();
    engine.start();
    screen.repaint();
    made[0].frame.mockImplementation(() => {
      throw new Error('broken');
    });
    screen.repaint();

    expect(onFail).toHaveBeenCalledWith('broken');
    expect(screen.isBusy).toBe(false);
  });

  it('passes the pointer and the taps on', async () => {
    const { engine } = await setUp();
    engine.setPointer({ x: 40, y: 50 });
    engine.burst(40, 50);
    engine.frame(16);

    expect(made[0].burst).toHaveBeenCalledWith(40, 50);
    expect(made[0].steps[0].pointer).toMatchObject({ x: 40, y: 50 });
    engine.setPointer(null);
    engine.frame(16);
    expect(made[0].steps[1].pointer).toBeNull();
  });
});

describe('a picture that stands still', () => {
  it('is shown once the words are there, and then nothing runs', async () => {
    const { engine, onDraw } = await setUp();
    engine.settle();
    screen.repaint();
    expect(onDraw).not.toHaveBeenCalled();
    screen.repaint(300);

    expect(onDraw).toHaveBeenCalledTimes(1);
    expect(made[0].field.isFormed).toBe(true);
    expect(screen.isBusy).toBe(false);

    const { length } = made[0].steps;
    engine.settle();
    screen.repaint();
    expect(made[0].steps).toHaveLength(length);
  });

  it('is made again when the words change', async () => {
    const { engine } = await setUp();
    engine.settle();
    screen.repaint(300);
    engine.setWords({ ...WORDS, text: 'Hello' });
    engine.settle();
    screen.repaint(300);

    expect(made[0].setTargets).toHaveBeenCalledTimes(2);
    expect(screen.isBusy).toBe(false);
  });
});

describe('a picture to keep', () => {
  it('is large enough to share, and the world goes on after it', async () => {
    const { engine } = await setUp();
    engine.frame(16);
    const picture = engine.drawPicture();

    expect([picture.width, picture.height]).toEqual([1800, 1080]);
    expect(made[0].drawPicture.mock.results[0].value.restore).toHaveBeenCalled();
  });
});

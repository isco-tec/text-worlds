/**
 * Tries the package the way pages use it, in real browsers: sizes, less motion, no graphics chip,
 * the element, many worlds, and cleaning up.
 *
 *   npm run build && npm run try:pages
 */
import { browserNames, launch } from './browsers.mjs';
import { serve } from './serve.mjs';

const { url, stop } = await serve();
let problems = 0;

/** Runs in the page before each case. */
const helpers = () => {
  window.until = async (isTrue, what) => {
    for (let i = 0; i < 200; i++) {
      if (isTrue()) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`waited too long for ${what}`);
  };
  window.wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  window.same = (is, wanted, what) => {
    if (JSON.stringify(is) !== JSON.stringify(wanted))
      throw new Error(`${what}: ${JSON.stringify(is)}, not ${JSON.stringify(wanted)}`);
  };
  /** A page with only this in it. Returns the first element. */
  window.page = (html) => {
    document.body.innerHTML = html;
    return document.body.firstElementChild;
  };
  window.runs = async (element, options) => {
    const world = window.textWorlds.createTextWorld(element, options);
    await window.until(() => world.status === 'running', 'it to run');
    return world;
  };
  /** The average color of each of 32 by 32 parts of a picture. */
  window.look = (canvas) => {
    const small = document.createElement('canvas');
    small.width = small.height = 32;
    const ctx = small.getContext('2d');
    ctx.drawImage(canvas, 0, 0, 32, 32);
    return Array.from(ctx.getImageData(0, 0, 32, 32).data);
  };
  window.differ = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
};

const cases = {
  'an element without a height gets one, and gives it back': async () => {
    const title = window.page('<h1>Hello</h1>');
    const before = title.clientHeight;
    const world = await window.runs(title);
    window.same(title.clientHeight, 320, 'height');
    world.destroy();
    window.same([title.clientHeight, title.innerHTML], [before, 'Hello'], 'after');
  },
  'a height in the CSS of the page is left alone': async () => {
    const title = window.page('<h1 style="height: 100px">Hello</h1>');
    await window.runs(title);
    window.same(title.clientHeight, 100, 'height');
  },
  'an element that fills its parent stays where it is': async () => {
    const box = window.page(
      '<div style="position: relative; height: 400px"><h1 style="position: absolute; inset: 0; margin: 0">Hello</h1></div>'
    );
    await window.runs(box.firstElementChild);
    window.same(getComputedStyle(box.firstElementChild).position, 'absolute', 'position');
    window.same(box.firstElementChild.clientHeight, 400, 'height');
  },
  'a span in a line gets room': async () => {
    const span = window.page('<span>Hello</span>');
    const world = await window.runs(span);
    window.same(span.clientHeight, 320, 'height');
    world.destroy();
    window.same(getComputedStyle(span).display, 'inline', 'display');
  },
  'an element that comes to the page later stays in its own box': async () => {
    const title = document.createElement('h1');
    title.textContent = 'Hello';
    const world = window.textWorlds.createTextWorld(title);
    await window.wait(200);
    window.page('<main></main>').append(title);
    await window.until(() => world.status === 'running', 'it to run');
    const [inner, outer] = [title.querySelector('canvas'), title].map((e) => e.clientHeight);
    window.same([inner, outer], [320, 320], 'heights');
  },
  'one that is hidden at first starts when it is shown': async () => {
    const box = window.page(
      '<div style="display: none"><h1 style="height: 250px">Hello</h1></div>'
    );
    const world = window.textWorlds.createTextWorld(box.firstElementChild);
    await window.wait(300);
    window.same(world.status, 'waiting', 'status');
    box.style.display = '';
    await window.until(() => world.status === 'running', 'it to run');
    window.same(box.firstElementChild.clientHeight, 250, 'height');
  },
  'a canvas without a size in CSS does not grow': async () => {
    const canvas = window.page('<canvas width="400" height="200"></canvas>');
    const world = await window.runs(canvas, { text: 'Hello' });
    await window.wait(800);
    window.same([canvas.clientWidth, canvas.clientHeight], [400, 200], 'size');
    window.same(canvas.width, 800, 'pixels');
    world.destroy();
    window.same([canvas.width, canvas.height], [400, 200], 'after');
  },
  'a new size is followed': async () => {
    const title = window.page('<h1 style="height: 300px">Hello</h1>');
    await window.runs(title);
    title.style.height = '200px';
    title.style.width = '500px';
    const canvas = title.querySelector('canvas');
    await window.until(() => canvas.width === 1000 && canvas.height === 400, 'the new size');
  },
  'every kind of words is drawn': async () => {
    const title = window.page('<h1 style="height: 300px; width: 380px">Hello</h1>');
    const world = await window.runs(title);
    for (const text of ['Congratulations dear friend', 'מזל טוב', 'a'.repeat(90), '', '♥ 2027']) {
      world.update({ text });
      await window.wait(500);
      window.same([world.status, title.innerText], ['running', text], 'status and words');
    }
  },
  'the look changes for a picture that stands still': async () => {
    const title = window.page('<h1 style="height: 300px">Hello</h1>');
    const world = window.textWorlds.createTextWorld(title, { look: 'sea', motion: 'still' });
    await window.until(() => world.status === 'still', 'the picture');
    const canvas = title.querySelector('canvas');
    const sea = window.look(canvas);
    await window.wait(500);
    window.same(window.differ(sea, window.look(canvas)), 0, 'movement');
    world.update({ look: 'lava' });
    await window.until(() => window.differ(sea, window.look(canvas)) > 8, 'the new look');
  },
  'the HTML element runs, moves about, and stops': async () => {
    await import('/dist/element.js');
    const box = window.page('<div><text-worlds look="sea">Hello</text-worlds></div><p></p>');
    const element = box.firstElementChild;
    await window.until(() => element.status === 'running', 'it to run');
    window.same(element.clientHeight, 320, 'height');
    document.querySelector('p').append(element);
    await window.until(() => element.status === 'running', 'it to run again');
    element.textContent = 'Bye';
    element.look = 'honey';
    await window.wait(1000);
    window.same([element.status, element.innerText], ['running', 'Bye'], 'status and words');
    element.remove();
    window.same(element.status, 'waiting', 'status');
  },
  'twenty worlds below each other all run when they are seen': async () => {
    const box = window.page(`<main>${'<h2 style="height: 500px">Hello</h2>'.repeat(20)}</main>`);
    const titles = [...box.children];
    const worlds = titles.map((title, i) =>
      window.textWorlds.createTextWorld(title, { look: window.textWorlds.looks[i].id })
    );
    for (const i of [0, 5, 10, 15, 19, 3]) {
      titles[i].scrollIntoView();
      await window.until(() => worlds[i].status === 'running', `number ${i}`);
      await window.wait(300);
    }
    const first = titles[3].querySelector('canvas');
    const before = window.look(first);
    await window.until(() => window.differ(before, window.look(first)) > 0.2, 'it to move again');
    worlds.forEach((world) => world.destroy());
  },
  'thirty worlds one after the other leave nothing behind': async () => {
    const title = window.page('<h1 style="height: 300px">Hello</h1>');
    for (let i = 0; i < 30; i++) (await window.runs(title, { look: 'sea' })).destroy();
    window.same(title.innerHTML, 'Hello', 'words');
  },
};

const tryAll = async (name, wanted, options, prepare = () => {}) => {
  const browser = await launch(name);
  const context = await browser.newContext({
    viewport: { width: 900, height: 640 },
    deviceScaleFactor: 2,
    ...options,
  });
  await context.addInitScript(prepare);
  await context.addInitScript(helpers);
  for (const [title, run] of Object.entries(wanted)) {
    const page = await context.newPage();
    const heard = [];
    page.on('console', (message) => message.type() === 'error' && heard.push(message.text()));
    page.on('pageerror', (error) => heard.push(String(error)));
    try {
      await page.goto(`${url}/scripts/stage.html`);
      await page.waitForFunction(() => window.textWorlds);
      await page.evaluate(run);
      if (heard.length) throw new Error(heard.join('; '));
      console.log(`ok   ${name} ${title}`);
    } catch (error) {
      problems += 1;
      console.log(`BAD  ${name} ${title}: ${error.message.split('\n')[0]}`);
    }
    await page.close();
  }
  await browser.close();
};

for (const name of browserNames) {
  await tryAll(name, cases);
  await tryAll(
    name,
    {
      'people who want less motion get a picture that stands still': async () => {
        const title = window.page('<h1 style="height: 300px">Hello</h1>');
        const world = window.textWorlds.createTextWorld(title, { look: 'sea' });
        await window.until(() => world.status === 'still', 'the picture');
        const before = window.look(title.querySelector('canvas'));
        await window.wait(700);
        window.same(window.look(title.querySelector('canvas')), before, 'picture');
      },
    },
    { reducedMotion: 'reduce' }
  );
  await tryAll(
    name,
    {
      'the plain words stay without a graphics chip': async () => {
        const title = window.page('<h1 style="height: 300px">Hello</h1>');
        const world = window.textWorlds.createTextWorld(title);
        await window.until(() => world.status === 'plain', 'the plain words');
        const { opacity } = getComputedStyle(title.querySelector('span'));
        const { visibility } = getComputedStyle(title.querySelector('canvas'));
        window.same([opacity, visibility], ['1', 'hidden'], 'styles');
      },
    },
    {},
    () => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
        return kind.startsWith('webgl') ? null : real.call(this, kind, ...rest);
      };
    }
  );
}

stop();
console.log(problems ? `\n${problems} problems` : '\nAll good.');
process.exitCode = problems ? 1 : 0;

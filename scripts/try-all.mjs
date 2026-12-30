/**
 * Runs every look from the built package in real browsers, and keeps a picture of each in `.try`.
 *
 *   npm run build && npm run try                    every look in Chromium and WebKit
 *   npm run try -- --look sea,honey --in webkit     only these
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { browserNames, launch } from './browsers.mjs';
import { serve } from './serve.mjs';

const { values } = parseArgs({
  options: {
    look: { type: 'string' },
    in: { type: 'string' },
    text: { type: 'string', default: 'Hello' },
    seconds: { type: 'string', default: '7' },
    size: { type: 'string', default: '1200x640' },
  },
});
const [width, height] = values.size.split('x').map(Number);
const out = path.resolve(import.meta.dirname, '..', '.try');
const { url, stop } = await serve();
const problems = [];

/** Runs in the page: how much the picture differs from one flat color, and if it moves. */
const readCanvas = () => {
  const canvas = document.querySelector('canvas');
  const small = document.createElement('canvas');
  small.width = small.height = 48;
  const ctx = small.getContext('2d');
  ctx.drawImage(canvas, 0, 0, 48, 48);
  return Array.from(ctx.getImageData(0, 0, 48, 48).data).filter((_, i) => i % 4 !== 3);
};

for (const name of values.in ? values.in.split(',') : browserNames) {
  mkdirSync(path.join(out, name), { recursive: true });
  const browser = await launch(name);
  const page = await browser.newPage({ viewport: { width, height } });
  const heard = [];
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) heard.push(message.text());
  });
  page.on('pageerror', (error) => heard.push(String(error)));
  await page.goto(`${url}/scripts/stage.html`);
  await page.waitForFunction(() => window.textWorlds);
  const all = await page.evaluate(() => window.textWorlds.looks.map(({ id }) => id));
  for (const look of values.look ? values.look.split(',') : all) {
    heard.length = 0;
    const text = values.text.replaceAll('|', '\n');
    await page.evaluate(
      ([look, text]) => {
        window.world?.destroy();
        window.world = window.textWorlds.createTextWorld('#title', { look, text });
      },
      [look, text]
    );
    await page
      .waitForFunction(() => ['running', 'plain'].includes(window.world.status), null, {
        timeout: 15_000,
      })
      .catch(() => heard.push('It never started'));
    await page.waitForTimeout(Number(values.seconds) * 500);
    const before = await page.evaluate(readCanvas);
    // A few touches, because some faults only show when somebody plays.
    await page.mouse.move(width * 0.4, height * 0.5);
    await page.mouse.down();
    await page.mouse.move(width * 0.55, height * 0.48, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(Number(values.seconds) * 500);
    const after = await page.evaluate(readCanvas);
    const status = await page.evaluate(() => window.world.status);
    const spread = Math.max(...after) - Math.min(...after);
    const moved = after.reduce((sum, value, i) => sum + Math.abs(value - before[i]), 0);
    if (status !== 'running') heard.push(`status is ${status}`);
    if (spread < 40) heard.push(`the picture is flat (${spread})`);
    if (moved === 0) heard.push('nothing moves');
    await page.screenshot({ path: path.join(out, name, `${look}.png`) });
    if (heard.length > 0) problems.push(`${name} ${look}: ${[...new Set(heard)].join('; ')}`);
    console.log(`${heard.length > 0 ? 'BAD ' : 'ok  '} ${name} ${look}`);
  }
  await browser.close();
}
stop();
console.log(
  problems.length === 0 ? `\nAll good. Pictures are in ${out}` : `\n${problems.join('\n')}`
);
process.exitCode = problems.length === 0 ? 0 : 1;

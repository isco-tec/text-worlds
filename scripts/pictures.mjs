/**
 * Makes the pictures in the README from the built package: `docs/looks.jpg`, with every look and its
 * name, and `docs/worlds.webp`, a short film. The film needs ffmpeg and img2webp.
 *
 *   npm run build && node scripts/pictures.mjs [looks] [film]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launch } from './browsers.mjs';
import { serve } from './serve.mjs';

const root = path.resolve(import.meta.dirname, '..');
const parts = path.join(root, '.try', 'pictures');
const wanted = process.argv.slice(2);
const isWanted = (name) => wanted.length === 0 || wanted.includes(name);

const CARD = { width: 480, height: 270 };
const COLUMNS = 6;
/** Seconds until the picture is taken, where the usual time is too early or too late. */
const USUAL_SECONDS = 7;

/** What the film shows: the word, when to start, how long, and when to touch it. In seconds. */
const FILM = { width: 800, height: 420, rate: 15 };
const SCENES = [
  { look: 'glow', text: 'Hello', from: 0.9, long: 2.6 },
  { look: 'sea', text: 'Ocean', from: 3.6, long: 2, tap: 0.4 },
  { look: 'honey', text: 'Honey', from: 5, long: 1.9, tap: 0.3 },
  { look: 'neon', text: 'Open late', from: 4, long: 1.8, tap: 0.5 },
  { look: 'sloths', text: 'Nap', from: 5, long: 2, tap: 0.3 },
  { look: 'popcorn', text: 'Pop', from: 6, long: 2.2, tap: 1.2 },
  { look: 'lava', text: 'Hot', from: 5, long: 2, tap: 0.3 },
];

rmSync(parts, { recursive: true, force: true });
mkdirSync(parts, { recursive: true });
mkdirSync(path.join(root, 'docs'), { recursive: true });
const { url, stop } = await serve();
const browser = await launch('chromium');

const open = async (viewport, scale) => {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  await page.goto(`${url}/scripts/stage.html`);
  await page.waitForFunction(() => window.textWorlds);
  return page;
};
const begin = async (page, look, text) => {
  await page.evaluate(
    ([look, text]) => {
      window.world?.destroy();
      window.world = window.textWorlds.createTextWorld('#title', { look, text });
    },
    [look, text]
  );
  await page.waitForFunction(() => window.world.status === 'running');
};

if (isWanted('looks')) {
  const page = await open(CARD, 1);
  const looks = await page.evaluate(() => window.textWorlds.looks);
  const cards = [];
  for (const { id, name } of looks) {
    await begin(page, id, 'Hello');
    await page.waitForTimeout(USUAL_SECONDS * 1000);
    const picture = await page.screenshot({ type: 'jpeg', quality: 90 });
    cards.push({ id, name, picture: picture.toString('base64') });
  }
  const sheet = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
  await sheet.setContent(`<style>
    body { margin: 0; padding: 16px; background: #14151b; color: #e9e7e2; font: 600 17px system-ui, sans-serif; }
    main { display: grid; grid-template-columns: repeat(${COLUMNS}, 1fr); gap: 14px 12px; }
    img { display: block; width: 100%; border-radius: 8px; margin-bottom: 5px; }
  </style><main>${cards
    .map(({ name, picture }) => `<div><img src="data:image/jpeg;base64,${picture}">${name}</div>`)
    .join('')}</main>`);
  await sheet.screenshot({
    path: path.join(root, 'docs', 'looks.jpg'),
    type: 'jpeg',
    quality: 82,
    fullPage: true,
  });
}

if (isWanted('film')) {
  const page = await open({ width: FILM.width, height: FILM.height }, 1);
  const files = [];
  for (const [i, { look, text, from, long, tap }] of SCENES.entries()) {
    await begin(page, look, text);
    await page.waitForTimeout(from * 1000);
    const film = await page.evaluate(
      async ({ long, tap }) => {
        const canvas = document.querySelector('canvas');
        const recorder = new MediaRecorder(canvas.captureStream(30), {
          mimeType: 'video/webm;codecs=vp9',
          videoBitsPerSecond: 16_000_000,
        });
        const pieces = [];
        recorder.ondataavailable = ({ data }) => pieces.push(data);
        const ended = new Promise((resolve) => (recorder.onstop = resolve));
        recorder.start();
        if (tap) setTimeout(() => window.world.tap(), tap * 1000);
        setTimeout(() => recorder.stop(), long * 1000);
        await ended;
        const bytes = new Uint8Array(await new Blob(pieces).arrayBuffer());
        return btoa(bytes.reduce((text, byte) => text + String.fromCharCode(byte), ''));
      },
      { long, tap }
    );
    const file = path.join(parts, `${i}-${look}.webm`);
    writeFileSync(file, Buffer.from(film, 'base64'));
    files.push(file);
  }
  const { width, height, rate } = FILM;
  const joined = `${files.map((_, i) => `[v${i}]`).join('')}concat=n=${files.length}`;
  const scaled = files.map(
    (_, i) => `[${i}:v]fps=${rate},scale=${width}:${height}:flags=lanczos,setsar=1[v${i}]`
  );
  execFileSync('ffmpeg', [
    ...['-y', '-loglevel', 'error'],
    ...files.flatMap((file) => ['-i', file]),
    ...['-filter_complex', [...scaled, joined].join(';'), path.join(parts, 'frame-%04d.png')],
  ]);
  const frames = readdirSync(parts).filter((name) => name.startsWith('frame-'));
  execFileSync('img2webp', [
    ...['-loop', '0', '-lossy', '-q', '55', '-m', '6', '-d', String(Math.round(1000 / rate))],
    ...frames.sort().map((name) => path.join(parts, name)),
    ...['-o', path.join(root, 'docs', 'worlds.webp')],
  ]);
}

await browser.close();
stop();

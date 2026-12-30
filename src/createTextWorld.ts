import { CANVAS_STYLE, WORDS_STYLE } from './core/dress.js';
import { readWords } from './core/readWords.js';
import { WorldStage } from './core/WorldStage.js';
import type { TextWorldHandle, TextWorldOptions } from './types.js';

function find(target: Element | string): HTMLElement {
  const element = typeof target === 'string' ? document.querySelector(target) : target;
  if (element instanceof HTMLElement) return element;
  throw new Error(`text-worlds: there is no element for ${String(target)}`);
}

/** Puts words into an element, with a `<br>` for each line break. */
function writeWords(element: HTMLElement, text: string): void {
  const lines = text.split('\n');
  element.replaceChildren(
    ...lines.flatMap((line, i) => (i === 0 ? [line] : [document.createElement('br'), line]))
  );
}

/** On a canvas of your own there is no element for the words, so they go into its label. */
function startOnCanvas(canvas: HTMLCanvasElement, options: TextWorldOptions): TextWorldHandle {
  const text = options.text ?? readWords(canvas);
  const isLabelled = canvas.hasAttribute('aria-label') || canvas.hasAttribute('aria-labelledby');
  const hasRole = canvas.hasAttribute('role');
  const label = (words: string): void => {
    if (!isLabelled) canvas.setAttribute('aria-label', words.replaceAll('\n', ' '));
  };
  label(text);
  if (!hasRole) canvas.setAttribute('role', 'img');
  const stage = new WorldStage({ host: canvas, canvas, words: null }, { ...options, text });
  return withWords(stage, label, () => {
    if (!isLabelled) canvas.removeAttribute('aria-label');
    if (!hasRole) canvas.removeAttribute('role');
  });
}

function startInElement(host: HTMLElement, options: TextWorldOptions): TextWorldHandle {
  const before = Array.from(host.childNodes);
  const text = options.text ?? readWords(host);
  const words = document.createElement('span');
  Object.assign(words.style, WORDS_STYLE);
  if (options.text === undefined) words.append(...before);
  else writeWords(words, text);
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, CANVAS_STYLE);
  host.replaceChildren(words, canvas);

  const stage = new WorldStage({ host, canvas, words }, { ...options, text });
  return withWords(
    stage,
    (next) => writeWords(words, next),
    () => host.replaceChildren(...before)
  );
}

/** The handle of a stage, which also keeps the real words up to date and cleans up after itself. */
function withWords(
  stage: WorldStage,
  write: (text: string) => void,
  tidy: () => void
): TextWorldHandle {
  let isDestroyed = false;
  return {
    get status() {
      return stage.status;
    },
    update: (options) => {
      if (isDestroyed) return;
      if (options.text !== undefined) write(options.text);
      stage.update(options);
    },
    tap: (x, y) => stage.tap(x, y),
    replay: () => stage.replay(),
    pause: () => stage.pause(),
    play: () => stage.play(),
    snapshot: () => stage.snapshot(),
    destroy: () => {
      if (isDestroyed) return;
      isDestroyed = true;
      stage.destroy();
      tidy();
    },
  };
}

/** One world for each element. */
const started = new WeakMap<HTMLElement, TextWorldHandle>();

/**
 * Turns the words of an element into a small world.
 *
 *     createTextWorld('#title', { look: 'sea' });
 *
 * The words stay in the page for screen readers and search engines. Give the element a height: the
 * letters come out as large as fits. A canvas of your own works too, with the words in `text`. When
 * the element already has a world, the new one takes its place.
 */
export function createTextWorld(
  target: Element | string,
  options: TextWorldOptions = {}
): TextWorldHandle {
  const element = find(target);
  started.get(element)?.destroy();
  const handle =
    element instanceof HTMLCanvasElement
      ? startOnCanvas(element, options)
      : startInElement(element, options);
  started.set(element, handle);
  return handle;
}

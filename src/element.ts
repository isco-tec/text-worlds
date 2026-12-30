import { DEFAULT_FONT } from './core/fonts.js';
import { readWords } from './core/readWords.js';
import { WorldStage } from './core/WorldStage.js';
import { DEFAULT_LOOK, type Look } from './looks.js';
import type { TextWorldHandle, TextWorldOptions, TextWorldStatus } from './types.js';

export type { TextWorldStatus };

const TAG = 'text-worlds';
const ATTRIBUTES = [
  'look',
  'font-family',
  'font-size',
  'line-height',
  'padding',
  'cursor',
  'motion',
] as const;

const TEMPLATE = `<style>
:host { display: block; position: relative; }
:host([hidden]) { display: none; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; border-radius: inherit; touch-action: pan-y; visibility: hidden; }
</style><span part="words"><slot></slot></span><canvas part="canvas" aria-hidden="true"></canvas>`;

/** On a server there are no elements. The file can still be imported there. */
const Base = (
  typeof HTMLElement === 'undefined' ? class {} : HTMLElement
) as typeof globalThis.HTMLElement;

const numberFrom = (value: string | null): number | undefined => {
  const number = value === null || value.trim() === '' ? NaN : Number(value);
  return Number.isFinite(number) ? number : undefined;
};

/**
 * `<text-worlds look="sea">Hello</text-worlds>`
 *
 * Sends a `statuschange` event whenever `status` changes.
 */
export class TextWorldsElement
  extends Base
  implements Omit<TextWorldHandle, 'update' | 'destroy' | 'status'>
{
  static readonly observedAttributes = ATTRIBUTES;
  private stage: WorldStage | null = null;
  private readonly rewritten: MutationObserver | null;

  constructor() {
    super();
    this.rewritten =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => this.stage?.update({ text: readWords(this) }));
    this.attachShadow({ mode: 'open' }).innerHTML = TEMPLATE;
  }

  get status(): TextWorldStatus {
    return this.stage?.status ?? 'waiting';
  }

  get look(): Look | null {
    return this.getAttribute('look') as Look | null;
  }

  set look(look: Look | null) {
    if (look === null) this.removeAttribute('look');
    else this.setAttribute('look', look);
  }

  connectedCallback(): void {
    this.takeEarlyLook();
    const { shadowRoot } = this;
    const words = shadowRoot?.querySelector('span');
    const canvas = shadowRoot?.querySelector('canvas');
    if (!words || !canvas || this.stage) return;
    this.stage = new WorldStage(
      { host: this, words, canvas },
      {
        ...this.readOptions(),
        text: readWords(this),
        onStatus: () => this.dispatchEvent(new Event('statuschange')),
      }
    );
    this.rewritten?.observe(this, { childList: true, characterData: true, subtree: true });
  }

  disconnectedCallback(): void {
    this.rewritten?.disconnect();
    this.stage?.destroy();
    this.stage = null;
  }

  attributeChangedCallback(): void {
    this.stage?.update(this.readOptions());
  }

  tap(x?: number, y?: number): void {
    this.stage?.tap(x, y);
  }

  replay(): void {
    this.stage?.replay();
  }

  pause(): void {
    this.stage?.pause();
  }

  play(): void {
    this.stage?.play();
  }

  snapshot(): HTMLCanvasElement {
    if (!this.stage) throw new Error('text-worlds: the element is not on the page');
    return this.stage.snapshot();
  }

  /** `look` may have been set before this file was loaded. It then lies on top of the real one. */
  private takeEarlyLook(): void {
    if (!Object.hasOwn(this, 'look')) return;
    const { look } = this;
    Reflect.deleteProperty(this, 'look');
    this.look = look;
  }

  /** An attribute that was taken away goes back to what it was at the start. */
  private readOptions(): TextWorldOptions {
    const motion = this.getAttribute('motion');
    return {
      look: (this.getAttribute('look') || DEFAULT_LOOK) as Look,
      fontFamily: this.getAttribute('font-family') || DEFAULT_FONT,
      fontSize: numberFrom(this.getAttribute('font-size')),
      lineHeight: numberFrom(this.getAttribute('line-height')) ?? 1,
      padding: numberFrom(this.getAttribute('padding')) ?? 0,
      cursor: this.getAttribute('cursor') !== 'off',
      motion: motion === 'still' || motion === 'full' ? motion : 'auto',
    };
  }
}

/** Importing this file is enough. It does nothing on a server, or when it is imported twice. */
if (typeof customElements !== 'undefined' && !customElements.get(TAG))
  customElements.define(TAG, TextWorldsElement);

declare global {
  interface HTMLElementTagNameMap {
    'text-worlds': TextWorldsElement;
  }
}

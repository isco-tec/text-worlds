import type { Insets } from '../glow/textTargets.js';
import { WorldEngine } from '../engine/WorldEngine.js';
import { DEFAULT_LOOK, isLook, type Look } from '../looks.js';
import type { Padding, TextWorldHandle, TextWorldOptions, TextWorldStatus } from '../types.js';
import { MADE_WITH } from './dress.js';
import { fitCanvas, fitElement } from './fit.js';
import { DEFAULT_FONT, loadFonts } from './fonts.js';
import { joinLive, leaveLive, type LiveWorld } from './liveWorlds.js';
import { drawPlainWords } from './plainWords.js';
import { listenToPointer } from './pointer.js';

/** The elements a world lives in. */
export interface StageParts {
  /** Gives the world its size. */
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Holds the real words, under the canvas. None when the canvas is all there is. */
  words: HTMLElement | null;
}

/** Everything is known here, whatever the page left out. */
type Settings = Required<Omit<TextWorldOptions, 'fontSize'>> & Pick<TextWorldOptions, 'fontSize'>;

const DEFAULTS: Settings = {
  look: DEFAULT_LOOK,
  text: '',
  fontFamily: DEFAULT_FONT,
  lineHeight: 1,
  padding: 0,
  cursor: true,
  motion: 'auto',
  onStatus: () => undefined,
};

/** Worlds start to load a little before they scroll into sight. */
const NEAR = '200px';
/** While a window is dragged, the words are worked out again only when it rests. */
const RESIZE_REST_MS = 120;
const LEAST_SIDE = 2;

const sidesOf = (padding: number | Padding): Insets => {
  const all = typeof padding === 'number' ? padding : 0;
  const given = typeof padding === 'number' ? {} : padding;
  return { top: all, right: all, bottom: all, left: all, ...given };
};

/** Options that are there but undefined, as a wrapper may send them, count as left out. */
const given = (options: TextWorldOptions): TextWorldOptions =>
  Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined));

function knownLook(look: string): Look {
  if (isLook(look)) return look;
  console.warn(`text-worlds: there is no look called "${look}", so "${DEFAULT_LOOK}" is used.`);
  return DEFAULT_LOOK;
}

/** Runs one world in an element: when to load it, when to rest, and what to show without it. */
export class WorldStage implements TextWorldHandle, LiveWorld {
  status: TextWorldStatus = 'waiting';
  isOnScreen = false;
  private settings: Settings;
  private engine: WorldEngine | null = null;
  private isPaused = false;
  private isAsleep = false;
  private isDestroyed = false;
  private hasFailed = false;
  /** Goes up with each change of the words, so that a slow font can't bring back old ones. */
  private wordsTurn = 0;
  /** Puts back what was changed to give the world room. Null until it could be measured. */
  private unfit: (() => void) | null = null;
  private restTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly lessMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly ownColors = matchMedia('(forced-colors: active)');
  private readonly endings: ReadonlyArray<() => void>;

  constructor(
    private readonly parts: StageParts,
    options: TextWorldOptions
  ) {
    const settings = { ...DEFAULTS, ...given(options) };
    this.settings = { ...settings, look: knownLook(settings.look) };
    parts.canvas.dataset.madeWith = MADE_WITH;
    this.showPlain();
    this.report('waiting');
    this.endings = this.watch();
    this.fit();
  }

  update(options: TextWorldOptions): void {
    if (this.isDestroyed) return;
    const before = this.settings;
    const next = { ...before, ...given(options) };
    // Undefined takes this one away again.
    if ('fontSize' in options) next.fontSize = options.fontSize;
    if (next.look !== before.look) next.look = knownLook(next.look);
    this.settings = next;
    const isLookNew = next.look !== before.look;
    if (isLookNew) this.hasFailed = false;
    const { engine } = this;
    if (!engine) return this.refresh();
    engine.setCursor(next.cursor);
    this.showCursor();
    if (isLookNew) this.sendLook(engine);
    const shape = ['text', 'fontFamily', 'fontSize', 'lineHeight'] as const;
    const isShapeNew =
      shape.some((name) => next[name] !== before[name]) ||
      JSON.stringify(sidesOf(next.padding)) !== JSON.stringify(sidesOf(before.padding));
    if (isShapeNew) void this.sendWords(engine);
    if (isLookNew || isShapeNew || next.motion !== before.motion) this.refresh();
  }

  tap(x?: number, y?: number): void {
    const { clientWidth, clientHeight } = this.parts.canvas;
    if (this.status === 'running' && !this.isPaused)
      this.engine?.burst(x ?? clientWidth / 2, y ?? clientHeight / 2);
  }

  replay(): void {
    this.engine?.replay();
    if (this.engine && !this.isMoving) this.engine.settle();
  }

  pause(): void {
    this.isPaused = true;
    this.engine?.setPointer(null);
    this.refresh();
  }

  play(): void {
    this.isPaused = false;
    this.refresh();
  }

  snapshot(): HTMLCanvasElement {
    if (!this.engine || this.status === 'waiting' || this.status === 'plain')
      throw new Error(`text-worlds: there is no picture yet (status: ${this.status})`);
    return this.engine.drawPicture();
  }

  sleep(): void {
    this.isAsleep = true;
    this.engine?.sleep();
  }

  destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    clearTimeout(this.restTimer);
    this.endings.forEach((end) => end());
    this.engine?.dispose();
    this.engine = null;
    leaveLive(this);
    this.showPlain();
    this.unfit?.();
    delete this.parts.host.dataset.textWorld;
    delete this.parts.canvas.dataset.madeWith;
  }

  private get isMoving(): boolean {
    return !this.isPaused && !this.isStill;
  }

  private get isStill(): boolean {
    const { motion } = this.settings;
    return motion === 'still' || (motion === 'auto' && this.lessMotion.matches);
  }

  private watch(): Array<() => void> {
    const { host, canvas } = this.parts;
    const refresh = (): void => this.refresh();
    const seen = new IntersectionObserver(
      (entries) => {
        this.isOnScreen = entries[entries.length - 1].isIntersecting;
        this.refresh();
      },
      { rootMargin: NEAR }
    );
    seen.observe(host);
    const sized = new ResizeObserver(() => {
      clearTimeout(this.restTimer);
      if (this.engine) this.restTimer = setTimeout(() => this.resize(), RESIZE_REST_MS);
      // A frame later, because starting can change the size, which must not happen in here.
      else requestAnimationFrame(refresh);
    });
    sized.observe(host);
    this.lessMotion.addEventListener('change', refresh);
    this.ownColors.addEventListener('change', refresh);
    const stopPointer = listenToPointer(canvas, {
      move: (place) => this.isPlayable && this.engine?.setPointer(place),
      press: (x, y) => this.isPlayable && this.engine?.burst(x, y),
    });
    return [
      () => seen.disconnect(),
      () => sized.disconnect(),
      () => this.lessMotion.removeEventListener('change', refresh),
      () => this.ownColors.removeEventListener('change', refresh),
      stopPointer,
    ];
  }

  private get isPlayable(): boolean {
    return this.status === 'running' && this.isMoving;
  }

  /** Brings the engine in line with what the page, the screen and the person want right now. */
  private refresh(): void {
    if (this.isDestroyed) return;
    this.fit();
    if (this.hasFailed || this.ownColors.matches) return this.giveUp();
    const engine = this.engine ?? this.begin();
    if (!engine) return;
    if (!this.isOnScreen) {
      // A picture that stands still is finished in peace.
      if (this.isMoving) engine.stop();
      return;
    }
    if (this.isAsleep) {
      this.isAsleep = false;
      joinLive(this);
      engine.wake();
    }
    this.showCursor();
    if (this.status === 'running' || this.status === 'still')
      this.report(this.isStill ? 'still' : 'running');
    if (this.isMoving) engine.start();
    else if (this.isStill || this.status === 'waiting') engine.settle();
    else engine.stop();
  }

  /** Once, as soon as the element is on the page and shown: before that it has no size to look at. */
  private fit(): void {
    const { host, canvas, words } = this.parts;
    if (this.unfit || !host.isConnected || host.getClientRects().length === 0) return;
    this.unfit = words ? fitElement(host, words) : fitCanvas(canvas);
  }

  /** Null while there is nothing to see yet. */
  private begin(): WorldEngine | null {
    const { canvas, host } = this.parts;
    const { clientWidth: width, clientHeight: height } = host;
    if (!this.isOnScreen || width < LEAST_SIDE || height < LEAST_SIDE) return null;
    joinLive(this);
    const engine = new WorldEngine(canvas, {
      width,
      height,
      onDraw: () => this.showWorld(),
      onFail: (reason) => {
        console.warn(`text-worlds: the plain words are shown. ${reason}.`);
        this.hasFailed = true;
        this.giveUp();
      },
    });
    this.engine = engine;
    engine.setCursor(this.settings.cursor);
    // The world starts with its words, so both have to be there.
    void this.sendWords(engine).then(() => {
      if (this.engine === engine) this.sendLook(engine);
    });
    return engine;
  }

  private sendLook(engine: WorldEngine): void {
    void engine.setLook(this.settings.look).then(() => {
      // Nothing else would draw the new look where nothing moves.
      if (this.engine === engine && this.isOnScreen && !this.isMoving) engine.settle();
    });
  }

  private async sendWords(engine: WorldEngine): Promise<void> {
    const { text, fontFamily, fontSize, lineHeight, padding } = this.settings;
    const turn = ++this.wordsTurn;
    await loadFonts(fontFamily, text);
    if (this.engine !== engine || turn !== this.wordsTurn) return;
    engine.setWords({ text, fontFamily, fontSize, lineHeight, padding: sidesOf(padding) });
    if (!this.isMoving) engine.settle();
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.parts.host;
    if (!this.engine || clientWidth < LEAST_SIDE || clientHeight < LEAST_SIDE) return;
    this.engine.resize(clientWidth, clientHeight);
    if (!this.isMoving) this.engine.settle();
  }

  private giveUp(): void {
    this.engine?.dispose();
    this.engine = null;
    this.isAsleep = false;
    leaveLive(this);
    this.showPlain();
    if (!this.parts.words) drawPlainWords(this.parts.canvas, this.settings);
    this.report('plain');
  }

  private showWorld(): void {
    const { canvas, words } = this.parts;
    if (words) {
      canvas.style.visibility = 'visible';
      // Still there for screen readers and search engines, and to be found or copied.
      words.style.opacity = '0';
    }
    this.report(this.isStill ? 'still' : 'running');
    this.showCursor();
  }

  private showPlain(): void {
    const { canvas, words } = this.parts;
    canvas.style.cursor = '';
    if (!words) return;
    canvas.style.visibility = 'hidden';
    words.style.opacity = '';
  }

  private showCursor(): void {
    const isOurs = this.settings.cursor && this.isPlayable;
    this.parts.canvas.style.cursor = isOurs ? 'none' : '';
  }

  private report(status: TextWorldStatus): void {
    this.parts.host.dataset.textWorld = status;
    if (this.status === status) return;
    this.status = status;
    this.settings.onStatus(status);
  }
}

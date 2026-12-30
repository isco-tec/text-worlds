import { sparkSize, sparkSpacing } from '../glow/sparkSize.js';
import { findTextTargets, type Insets, type TextShape } from '../glow/textTargets.js';
import { get2dContext, pictureScale } from '../lib/picture.js';
import { sizeForScreen } from '../lib/screenCanvas.js';
import { infoOf, type Look } from '../looks.js';
import { loadWorld, type WorldMaker } from '../worlds/createWorld.js';
import type { TextWorld } from '../worlds/TextWorld.js';
import { Hand, type HandPlace } from './Hand.js';

/** What the words say and how they stand. */
export interface Words extends TextShape {
  text: string;
  /** The largest size of the letters. As large as fits when left out. */
  fontSize?: number;
  /** Room that the letters and the world around them leave free. */
  padding: Insets;
}

export interface EngineEvents {
  /** The first picture of a look is on the canvas. */
  onDraw: () => void;
  /** This browser can't draw the look, or can't any more. The canvas is then of no use. */
  onFail: (reason: string) => void;
}

export interface EngineOptions extends EngineEvents {
  width: number;
  height: number;
}

/** Distance between particles and their width, for the worlds that don't bring their own. */
const GAP = 3;
const SIZE = 2;
const LARGEST_FONT = 330;
/** Letters larger than this part of the width leave no room for the world around them. */
const FONT_PER_WIDTH = 0.295;
/** Letters smaller than this get a thinner outline, or it would close them. */
const FULL_OUTLINE_FONT = 115;
/** Room for the world above and below the letters, in parts of the height. */
const HEADROOM = 0.08;
/**
 * Where a street, snow or a desk begins that would cover the feet of the letters, in parts of the
 * height from the top. The words only make room for it when they would reach that far.
 */
const FLOORS: Partial<Record<Look, number>> = { neon: 0.77, globe: 0.75, studio: 0.73 };
/** How far a pointer reaches, in pixels, and at most in parts of the letters' size. */
const REACH = { most: 113, perFont: 1.1, least: 30 };

/** The graphics chip can be taken away, as when a phone's tab sleeps. More often is a real fault. */
const MOST_LOSSES = 3;
const SAFE_AFTER_MS = 10_000;

/**
 * For a picture that stands still: time is played quickly, until the words are there. The graphics
 * chip works behind our back, so it only gets a few steps at once.
 */
const STILL = { stepMs: 50, busyMs: 10, stepsAtOnce: 4, least: 4000, after: 1500, most: 14_000 };

/** Turns words into a small world, moves it and draws it. */
export class WorldEngine {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly hand = new Hand((x, y) => this.world?.burst(x, y));
  private world: TextWorld | null = null;
  private maker: WorldMaker | null = null;
  private look: Look | null = null;
  private words: Words | null = null;
  private width: number;
  private height: number;
  private pixelRatio = 1;
  private spacing = 1;
  private fontSize = LARGEST_FONT;
  private hasCursor = true;
  /** The words need working out again. Done once, before the next drawing, because it is slow. */
  private isStale = true;
  private isNewLook = true;
  private request: number | null = null;
  private activity: 'moving' | 'settling' | null = null;
  /** The picture that stands still is on the canvas, and nothing has changed since. */
  private isSettled = false;
  private lastTime: number | null = null;
  private losses = 0;
  private aliveMs = 0;
  private isAsleep = false;
  private isDisposed = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: EngineOptions
  ) {
    this.ctx = get2dContext(canvas);
    this.width = options.width;
    this.height = options.height;
    this.sizeCanvas();
  }

  /** Until the new world is here, the last one stays on the screen. */
  async setLook(look: Look): Promise<void> {
    if (look === this.look) return;
    this.look = look;
    const isWanted = (): boolean => !this.isDisposed && this.look === look;
    try {
      const maker = await loadWorld(look);
      if (!isWanted()) return;
      this.maker = maker;
      this.hand.setLook(look);
      this.isNewLook = true;
      this.losses = 0;
      // One that sleeps has no graphics chip to spare. It starts when it wakes up.
      if (!this.isAsleep) this.enter();
    } catch (error) {
      if (isWanted()) this.fail(error);
    }
  }

  setWords(words: Words): void {
    this.words = words;
    this.outdate();
  }

  setCursor(isOn: boolean): void {
    this.hasCursor = isOn;
  }

  resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.sizeCanvas();
    this.world?.resize(width, height, this.pixelRatio);
    this.outdate();
  }

  /** Plays the opening again. */
  replay(): void {
    if (!this.world) return;
    this.world.field.count = 0;
    this.outdate();
  }

  /** A tap or a click. Each world answers it in its own way. */
  burst(x: number, y: number): void {
    this.hand.press(x, y, this.width);
  }

  setPointer(place: HandPlace | null): void {
    this.hand.move(place, this.width);
  }

  /** Moves from now on. */
  start(): void {
    if (this.activity === 'moving') return;
    this.isSettled = false;
    this.run('moving', (elapsedMs) => {
      this.frame(elapsedMs);
      return true;
    });
  }

  /** Works out how the words look once they are there, and draws only that. */
  settle(): void {
    if (this.isSettled || this.activity === 'settling') return;
    let playedMs = 0;
    let formedMs = Infinity;
    this.run('settling', () => {
      const { world } = this;
      if (!world) return true;
      if (world.isLost) {
        this.recover();
        return true;
      }
      return this.attempt(() => {
        if (this.isStale) {
          world.field.count = 0;
          this.rebuild(world);
          playedMs = 0;
          formedMs = Infinity;
        }
        const startedAt = performance.now();
        let picture: HTMLCanvasElement;
        let steps = 0;
        do {
          picture = this.step(world, STILL.stepMs, false);
          playedMs += STILL.stepMs;
          steps += 1;
        } while (steps < STILL.stepsAtOnce && performance.now() - startedAt < STILL.busyMs);
        if (world.field.isFormed) formedMs = Math.min(formedMs, playedMs);
        const needed = Math.min(STILL.most, Math.max(STILL.least, formedMs + STILL.after));
        if (playedMs < needed) return true;
        this.show(picture);
        this.isSettled = true;
        return false;
      });
    });
  }

  stop(): void {
    if (this.request !== null) cancelAnimationFrame(this.request);
    this.request = null;
    this.lastTime = null;
    this.activity = null;
  }

  /** Gives the graphics chip back. The last picture stays. `wake` plays the opening again. */
  sleep(): void {
    this.isAsleep = true;
    this.stop();
    this.leave();
  }

  wake(): void {
    this.isAsleep = false;
    if (!this.world && this.maker) this.enter();
  }

  /** Stops for good. */
  dispose(): void {
    this.isDisposed = true;
    this.sleep();
  }

  /** Moves everything on and draws it. */
  frame(elapsedMs: number): void {
    const { world, ctx } = this;
    if (!world) return;
    if (world.isLost) {
      this.recover();
      return;
    }
    this.aliveMs += elapsedMs;
    if (this.aliveMs > SAFE_AFTER_MS) this.losses = 0;
    this.attempt(() => {
      if (this.isStale) this.rebuild(world);
      if (world.budget.update(elapsedMs)) {
        world.resize(this.width, this.height, this.pixelRatio);
        this.rebuild(world, true);
      }
      this.show(this.step(world, elapsedMs, true));
      if (this.hasCursor) this.hand.draw(ctx, elapsedMs, false);
    });
  }

  /** This moment as a picture of its own, large enough to share, without the pointer. */
  drawPicture(): HTMLCanvasElement {
    const { world, width, height, pixelRatio } = this;
    const scale = pictureScale(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = get2dContext(canvas);
    if (!world || world.isLost || this.isStale) {
      ctx.drawImage(this.canvas, 0, 0, canvas.width, canvas.height);
      return canvas;
    }
    const picture = world.drawPicture(scale, pixelRatio);
    try {
      ctx.drawImage(picture.canvas, 0, 0, canvas.width, canvas.height);
    } finally {
      picture.restore();
    }
    return canvas;
  }

  /** Calls `turn` before each repaint, until it returns false. */
  private run(activity: 'moving' | 'settling', turn: (elapsedMs: number) => boolean): void {
    this.stop();
    if (this.isDisposed) return;
    this.activity = activity;
    const tick = (time: number): void => {
      const elapsedMs = this.lastTime === null ? 0 : time - this.lastTime;
      this.lastTime = time;
      this.request = requestAnimationFrame(tick);
      if (!turn(elapsedMs)) this.stop();
    };
    this.request = requestAnimationFrame(tick);
  }

  /** False when it went wrong, and the plain words take over. */
  private attempt(work: () => boolean | void): boolean {
    try {
      return work() ?? true;
    } catch (error) {
      this.fail(error);
      return false;
    }
  }

  private step(world: TextWorld, elapsedMs: number, isPlayedWith: boolean): HTMLCanvasElement {
    const { place } = this.hand;
    const { most, least, perFont } = REACH;
    const radius = Math.min(most, Math.max(least, this.fontSize * perFont));
    return world.frame({
      elapsedMs,
      pointer: isPlayedWith && place ? { x: place.x, y: place.y, radius } : null,
      isPointerShown: this.hasCursor,
      size: sparkSize(SIZE, GAP, this.spacing),
    });
  }

  private show(picture: HTMLCanvasElement): void {
    this.ctx.drawImage(picture, 0, 0, this.width, this.height);
    if (!this.isNewLook) return;
    this.isNewLook = false;
    this.options.onDraw();
  }

  private enter(): void {
    const { maker, width, height } = this;
    this.leave();
    this.outdate();
    this.aliveMs = 0;
    this.attempt(() => {
      this.world = maker?.({ width, height }) ?? null;
      if (!this.world) throw new Error('This browser has no graphics chip for it');
      this.world.resize(width, height, this.pixelRatio);
    });
  }

  private recover(): void {
    this.losses += 1;
    if (this.losses > MOST_LOSSES)
      this.fail(new Error('The graphics chip was taken back too often'));
    else this.enter();
  }

  private leave(): void {
    this.world?.dispose();
    this.world = null;
  }

  private fail(error: unknown): void {
    this.sleep();
    this.maker = null;
    this.look = null;
    this.options.onFail(error instanceof Error ? error.message : String(error));
  }

  private sizeCanvas(): void {
    this.pixelRatio = sizeForScreen(this.canvas, this.width, this.height);
    this.ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
  }

  private outdate(): void {
    this.isStale = true;
    this.isSettled = false;
  }

  /** Works out where each particle belongs, and sends them there. */
  private rebuild(world: TextWorld, isSameText = false): void {
    const { words, width, height, look } = this;
    if (!words || !look) return;
    this.isStale = false;
    const { text, padding } = words;
    const { colors, outline } = infoOf(look);
    const { sampling, budget } = world;
    const wanted = words.fontSize ?? Math.min(LARGEST_FONT, width * FONT_PER_WIDTH);
    const headroom = height * HEADROOM;
    const workOut = (bottom: number) =>
      findTextTargets({
        text,
        config: words,
        width,
        height,
        insets: { ...padding, top: Math.max(padding.top, headroom), bottom },
        fill: colors[0],
        outline: colors[1],
        lineWidth: outline * Math.min(1, wanted / FULL_OUTLINE_FONT),
        fontSize: Math.max(1, wanted),
        stride: sampling?.spacingFor ?? sparkSpacing(GAP),
        maxParticles: Math.min(budget.quality.sparks, sampling?.most ?? Infinity),
        isFine: true,
        jitter: sampling?.jitter,
        isInked: sampling?.isInked,
      });
    const bottom = Math.max(padding.bottom, headroom);
    const floor = height * (FLOORS[look] ?? 1);
    const freely = workOut(bottom);
    const isSunk = freely.targets.ys.some((y) => y > floor);
    const { targets, spacing, direction, fontSize, ink } = isSunk
      ? workOut(Math.max(bottom, height - floor))
      : freely;
    this.spacing = spacing;
    this.fontSize = fontSize;
    world.setArea({
      left: padding.left,
      top: padding.top,
      width: width - padding.left - padding.right,
      height: height - padding.top - padding.bottom,
    });
    world.setTargets(targets, isSameText, { direction, fontSize, spacing, ink });
  }
}

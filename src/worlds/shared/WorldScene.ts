import { FrameBudget } from '../../glow/FrameBudget.js';
import type { Area } from '../../glow/GlowField.js';
import type { Pointer } from '../../glow/ParticleField.js';
import type { TextTargets } from '../../glow/sampleTargets.js';
import type { Letters, Sampling, TextWorld, WorldStep } from '../TextWorld.js';

export interface WorldSize {
  width: number;
  height: number;
}

export interface WorldPainter {
  readonly isLost: boolean;
  resize(width: number, height: number, ratio: number): void;
  dispose(): void;
}

/** The size letters come out at on a laptop, where everything around them has its full size. */
export const FULL_FONT_SIZE = 330;
const MAX_FRAME_SECONDS = 0.05;

/** What every world does the same way. Each adds how it moves and what it draws. */
export abstract class WorldScene<Painter extends WorldPainter> implements TextWorld {
  readonly budget = new FrameBudget();
  abstract readonly field: TextWorld['field'];
  abstract readonly sampling: Sampling;
  protected area: Area;
  protected fontSize = FULL_FONT_SIZE;
  protected spacing = 1;
  protected time = 0;
  protected pointer: Pointer | null = null;

  protected constructor(
    size: WorldSize,
    protected readonly painter: Painter
  ) {
    this.area = { left: 0, top: 0, ...size };
  }

  abstract burst(x: number, y: number): void;
  /** Moves everything on. */
  protected abstract move(seconds: number, step: WorldStep): void;
  /** Draws this moment. The pointer is left out of saved pictures. */
  protected abstract paint(isPointerShown: boolean): HTMLCanvasElement;

  get isLost(): boolean {
    return this.painter.isLost;
  }

  /** 1 on a laptop, and less where the letters are smaller. */
  protected get unit(): number {
    return Math.min(1.2, 0.4 + (0.6 * this.fontSize) / FULL_FONT_SIZE);
  }

  resize(width: number, height: number, ratio: number): void {
    this.field.setBounds({ width, height });
    this.painter.resize(width, height, Math.min(ratio, this.budget.quality.pixelRatio));
  }

  setArea(area: Area): void {
    this.area = area;
  }

  setTargets(_targets: TextTargets, _isSameText: boolean, { fontSize, spacing }: Letters): void {
    this.fontSize = fontSize;
    this.spacing = spacing;
  }

  frame(step: WorldStep): HTMLCanvasElement {
    const seconds = Math.min(step.elapsedMs / 1000, MAX_FRAME_SECONDS);
    this.time += seconds;
    this.pointer = step.pointer;
    this.move(seconds, step);
    return this.paint(step.isPointerShown && step.pointer !== null);
  }

  drawPicture(scale: number, ratio: number): { canvas: HTMLCanvasElement; restore: () => void } {
    const { width, height } = this.field.size;
    const restore = (): void => this.resize(width, height, ratio);
    try {
      this.painter.resize(width, height, scale);
      return { canvas: this.paint(false), restore };
    } catch (error) {
      restore();
      throw error;
    }
  }

  dispose(): void {
    this.painter.dispose();
  }
}

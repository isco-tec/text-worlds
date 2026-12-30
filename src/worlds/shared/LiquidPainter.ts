import { BLUR_FRAGMENT } from '../../glow/glowShaders.js';
import { Gpu, type Dial, type Program, type Target } from '../Gpu.js';
import type { Rows } from './Rows.js';
import { BLOBS_FRAGMENT, BLOBS_VERTEX, SHAPE_FRAGMENT, SURFACE_FRAGMENT } from './liquidShaders.js';

/** How far each blur reaches, for each pixel of the letters' size, and its reach in texels. */
const BLURS = { fine: 0.011, round: 0.034, wide: 0.085 };
const BLUR_TEXELS = 2.2;
/** Reach of the blur shader at a step of 1, in texels. */
const STEP_REACH = 2;
/** The surface is smooth, so it needs no more than this many texels per screen pixel. */
const SURFACE_RATIO = 1;
type BlurName = keyof typeof BLURS;
interface Blur {
  to: Target;
  between: Target;
  step: number;
}

interface Targets {
  amount: Target;
  shape: Target;
  surface: Target;
  wall: Target;
  blurs: Record<BlurName, Blur>;
}

type Dials = Record<string, Dial>;

export interface LiquidLook {
  /** What is behind the letters. It is drawn once and kept. */
  wall: string;
  wallDials?: (width: number, height: number) => Dials;
  /** Lays the liquid over the wall. */
  finish: string;
}

/** Draws a thick liquid: spots that add up, rounded into one surface, and lit in front of a wall. */
export class LiquidPainter {
  private targets: Targets | null = null;
  private width = 1;
  private height = 1;
  private fontSize = 100;

  static create(look: LiquidLook): LiquidPainter | null {
    const gpu = Gpu.create();
    return gpu && new LiquidPainter(gpu, look);
  }

  private readonly programs: Record<
    'blobs' | 'shape' | 'blur' | 'surface' | 'wall' | 'finish',
    Program
  >;

  private constructor(
    private readonly gpu: Gpu,
    private readonly look: LiquidLook
  ) {
    this.programs = {
      blobs: gpu.program(BLOBS_VERTEX, BLOBS_FRAGMENT),
      shape: gpu.coverProgram(SHAPE_FRAGMENT),
      blur: gpu.coverProgram(BLUR_FRAGMENT),
      surface: gpu.coverProgram(SURFACE_FRAGMENT),
      wall: gpu.coverProgram(look.wall),
      finish: gpu.coverProgram(look.finish),
    };
  }

  get canvas(): HTMLCanvasElement {
    return this.gpu.canvas;
  }

  get isLost(): boolean {
    return this.gpu.isLost;
  }

  dispose(): void {
    this.gpu.dispose();
  }

  resize(width: number, height: number, ratio: number): void {
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.freeTargets();
  }

  /** Bigger letters are rounder and thicker. */
  setFontSize(fontSize: number): void {
    if (fontSize === this.fontSize) return;
    this.fontSize = fontSize;
    this.freeTargets();
  }

  /** Each blob is x, y, radius and weight. */
  draw(blobs: Rows<4>, dials: Dials): HTMLCanvasElement {
    const { gpu, programs, width, height, fontSize } = this;
    const targets = (this.targets ??= this.makeTargets());
    const { amount, shape, surface, wall, blurs } = targets;
    const uScreen = [width, height] as const;

    gpu.drawPoints({
      program: programs.blobs,
      to: amount,
      dials: { uScreen, uRatio: amount.width / width },
      data: blobs.data,
      count: blobs.count,
      width: blobs.width,
    });
    gpu.pass({ program: programs.shape, to: shape, from: { uAmount: amount } });
    this.blur(shape, blurs.fine);
    this.blur(blurs.fine.to, blurs.round);
    this.blur(blurs.round.to, blurs.wide);
    const reach = Math.max(1, fontSize * 0.008);
    gpu.pass({
      program: programs.surface,
      to: surface,
      from: { uAmount: amount, uFine: blurs.fine.to, uRound: blurs.round.to },
      dials: {
        uStep: [reach / width, reach / height],
        uSteep: (fontSize * 0.075) / reach,
      },
    });
    gpu.pass({
      program: programs.finish,
      from: { uSurface: surface, uWall: wall, uWide: blurs.wide.to },
      dials: { uScreen, uUnit: fontSize, ...dials },
    });
    return this.canvas;
  }

  private blur(from: Target, { to, between, step }: Blur): void {
    const { gpu, programs } = this;
    const pass = (source: Target, target: Target, uStep: readonly [number, number]): void =>
      gpu.pass({ program: programs.blur, to: target, from: { uSource: source }, dials: { uStep } });
    pass(from, between, [step / to.width, 0]);
    pass(between, to, [0, step / to.height]);
  }

  private makeTargets(): Targets {
    const { gpu, width, height } = this;
    const sized = (ratio: number): Target => gpu.target(width * ratio, height * ratio);
    const wall = sized(SURFACE_RATIO);
    gpu.pass({
      program: this.programs.wall,
      to: wall,
      dials: { uScreen: [width, height], ...this.look.wallDials?.(width, height) },
    });
    return {
      amount: sized(SURFACE_RATIO),
      shape: sized(SURFACE_RATIO),
      surface: sized(SURFACE_RATIO),
      wall,
      blurs: {
        fine: this.makeBlur(BLURS.fine),
        round: this.makeBlur(BLURS.round),
        wide: this.makeBlur(BLURS.wide),
      },
    };
  }

  /** Wide blurs are drawn small, which costs less and looks the same. */
  private makeBlur(share: number): Blur {
    const { gpu, width, height, fontSize } = this;
    const reach = fontSize * share;
    const ratio = Math.min(SURFACE_RATIO, BLUR_TEXELS / reach);
    const make = (): Target => gpu.target(width * ratio, height * ratio);
    return { to: make(), between: make(), step: (reach * ratio) / STEP_REACH };
  }

  private freeTargets(): void {
    if (!this.targets) return;
    const { amount, shape, surface, wall, blurs } = this.targets;
    const blurred = Object.values(blurs).flatMap(({ to, between }) => [to, between]);
    this.gpu.free([amount, shape, surface, wall, ...blurred]);
    this.targets = null;
  }
}

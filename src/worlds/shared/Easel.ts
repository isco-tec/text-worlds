import { BLUR_FRAGMENT } from '../../glow/glowShaders.js';
import type { InkMap } from '../../glow/inkMap.js';
import { Gpu, type Dial, type Mix, type Program, type Target } from '../Gpu.js';
import type { Rows } from './Rows.js';

export interface TargetPlan {
  /** Screen pixels for each of its own. A sharp one is as fine as the canvas. */
  scale: number | 'sharp';
  /** Two of them, so that one can be worked out from the other. */
  isPair?: boolean;
  /** Bytes instead of fine numbers. Enough for plain pictures. */
  isPlain?: boolean;
}

export interface EaselPlan {
  targets?: Record<string, TargetPlan>;
  /** Shaders that work out every pixel. */
  covers: Record<string, string>;
  /** Shaders for many small things. */
  crowds?: Record<string, { vertex: string; fragment: string }>;
  /** Soft copies of a bright picture, each wider than the one before, in parts of the letters' size. */
  glow?: readonly number[];
}

export type Dials = Record<string, Dial>;

interface Way {
  /** The canvas when left out. */
  to?: string;
  /** Pictures to read, by the name the shader gives them. */
  from?: Record<string, string>;
  dials?: Dials;
}

interface CrowdWay extends Way {
  mix?: Mix;
  isOnTop?: boolean;
  start?: number;
  count?: number;
  isSent?: boolean;
  sends?: number;
}

interface Blur {
  to: Target;
  between: Target;
  step: number;
}

const BLUR_TEXELS = 2.2;
const STEP_REACH = 2;
/** So that thin lines of light don't fall between the spots of a small picture. */
const SHRINK = 4;
const SHRINK_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
out vec4 colour;
uniform sampler2D uSource;
uniform vec2 uStep;
void main() {
  vec4 sum = 0.25 * (texture(uSource, vAt + uStep) + texture(uSource, vAt - uStep)
    + texture(uSource, vAt + vec2(uStep.x, -uStep.y)) + texture(uSource, vAt + vec2(-uStep.x, uStep.y)));
  // One bad spot would spread over a large square.
  bvec4 isBad = isnan(sum);
  colour = isBad.x || isBad.y || isBad.z || isBad.w ? vec4(0.0) : sum;
}`;
const BLANK = new Float32Array([-1000, 0, 0, 0]);

/**
 * Draws a world in as many passes as it needs. The world names its pictures and its shaders, and
 * says which goes into which.
 */
export class Easel {
  readonly gpu: Gpu;
  private width = 1;
  private height = 1;
  private fontSize = 100;
  private shared: Dials = {};
  private targets = new Map<string, Target[]>();
  private glows: Blur[] = [];
  private small: Target | null = null;
  private readonly programs = new Map<string, Program>();
  private inks: { now: Target; before: Target };

  static create(plan: EaselPlan): Easel | null {
    const gpu = Gpu.create();
    return gpu && new Easel(gpu, plan);
  }

  private constructor(
    gpu: Gpu,
    private readonly plan: EaselPlan
  ) {
    this.gpu = gpu;
    Object.entries(plan.covers).forEach(([name, fragment]) =>
      this.programs.set(name, gpu.coverProgram(fragment))
    );
    Object.entries(plan.crowds ?? {}).forEach(([name, { vertex, fragment }]) =>
      this.programs.set(name, gpu.program(vertex, fragment))
    );
    this.programs.set('blur', gpu.coverProgram(BLUR_FRAGMENT));
    this.programs.set('shrink', gpu.coverProgram(SHRINK_FRAGMENT));
    const blank = (): Target => gpu.picture(BLANK, 1, 1);
    this.inks = { now: blank(), before: blank() };
  }

  get isLost(): boolean {
    return this.gpu.isLost;
  }

  get canvas(): HTMLCanvasElement {
    return this.gpu.canvas;
  }

  /** Canvas pixels for each screen pixel. */
  get ratio(): number {
    return this.gpu.canvas.width / this.width;
  }

  dispose(): void {
    this.gpu.dispose();
  }

  resize(width: number, height: number, ratio: number): void {
    const { canvas } = this.gpu;
    const isMoved = width !== this.width || height !== this.height;
    this.width = width;
    this.height = height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    // The others go by screen pixels, and may hold something that has been growing for a while.
    Object.entries(this.plan.targets ?? {}).forEach(([name, { scale }]) => {
      if (isMoved || scale === 'sharp') this.drop(name);
    });
    if (isMoved) this.dropGlow();
  }

  setFontSize(fontSize: number): void {
    if (fontSize === this.fontSize) return;
    this.fontSize = fontSize;
    this.dropGlow();
  }

  /** `isNew` starts over: there are no words to change from. */
  setInk({ data, width, height }: InkMap, isNew: boolean): void {
    const { gpu, inks } = this;
    gpu.free([inks.before]);
    const now = gpu.picture(data, width, height);
    if (isNew) gpu.free([inks.now]);
    this.inks = { now, before: isNew ? gpu.picture(BLANK, 1, 1) : inks.now };
  }

  /** What every shader is told in this frame. */
  start(dials: Dials): void {
    this.shared = { uScreen: [this.width, this.height], uRatio: this.ratio, ...dials };
  }

  cover(name: string, { to, from = {}, dials = {} }: Way = {}): void {
    this.gpu.pass({
      program: this.program(name),
      to: to === undefined ? undefined : this.sheet(to, 'write'),
      from: this.read(from),
      dials: { ...this.shared, ...dials },
    });
    if (to !== undefined) this.flip(to);
  }

  /** Square points, one for each row. */
  points(name: string, rows: Rows<4> | Rows<8>, way: CrowdWay = {}): void {
    this.gpu.drawPoints(this.batch(name, rows, way));
  }

  /** Rectangles, one for each row. The shader puts corner `gl_VertexID`, 0 to 3, in its place. */
  quads(name: string, rows: Rows<4> | Rows<8>, way: CrowdWay = {}): void {
    this.gpu.drawQuads(this.batch(name, rows, way));
  }

  /** Makes the soft copies, which shaders read as `glow0`, `glow1` and so on. */
  spreadGlow(from: string): void {
    const { gpu } = this;
    const program = this.program('blur');
    if (this.glows.length === 0)
      this.glows = (this.plan.glow ?? []).map((share) => this.makeBlur(share));
    let source = this.shrink(this.sheet(from, 'read'));
    for (const { to, between, step } of this.glows) {
      gpu.pass({
        program,
        to: between,
        from: { uSource: source },
        dials: { uStep: [step / to.width, 0] },
      });
      gpu.pass({
        program,
        to,
        from: { uSource: between },
        dials: { uStep: [0, step / to.height] },
      });
      source = to;
    }
  }

  private shrink(from: Target): Target {
    const { gpu } = this;
    const wide = Math.round(from.width / SHRINK);
    const high = Math.round(from.height / SHRINK);
    if (this.small?.width !== wide || this.small.height !== high) {
      if (this.small) gpu.free([this.small]);
      this.small = gpu.target(wide, high);
    }
    gpu.pass({
      program: this.program('shrink'),
      to: this.small,
      from: { uSource: from },
      dials: { uStep: [1 / from.width, 1 / from.height] },
    });
    return this.small;
  }

  /** Numbers of the world's own, which shaders read like any other picture. */
  setPicture(name: string, data: Float32Array, width: number, height: number): void {
    this.drop(name);
    this.targets.set(name, [this.gpu.picture(data, width, height)]);
  }

  wipe(name: string): void {
    this.sheets(name).forEach((sheet) => this.gpu.wipe(sheet));
  }

  private batch(
    name: string,
    rows: Rows<4> | Rows<8>,
    way: CrowdWay
  ): Parameters<Gpu['drawPoints']>[0] {
    const { to, from = {}, dials = {}, count = rows.count, ...rest } = way;
    return {
      program: this.program(name),
      to: to === undefined ? undefined : this.sheet(to, 'read'),
      from: this.read(from),
      dials: { ...this.shared, ...dials },
      data: rows.data,
      width: rows.width,
      count,
      ...rest,
    };
  }

  private program(name: string): Program {
    const program = this.programs.get(name);
    if (!program) throw new Error(`There is no shader called ${name}`);
    return program;
  }

  private read(from: Record<string, string>): Record<string, Target> {
    const pictures = Object.entries(from).map(([as, name]) => [as, this.sheet(name, 'read')]);
    return {
      uInk: this.inks.now,
      uInkBefore: this.inks.before,
      ...(Object.fromEntries(pictures) as Record<string, Target>),
    };
  }

  private sheet(name: string, use: 'read' | 'write'): Target {
    const glow = /^glow(\d)$/.exec(name);
    if (glow) return this.glows[Number(glow[1])].to;
    const sheets = this.sheets(name);
    return use === 'read' ? sheets[0] : sheets[sheets.length - 1];
  }

  /** After a pair is written, the new one is the one to read. */
  private flip(name: string): void {
    const sheets = this.sheets(name);
    if (sheets.length === 2) this.targets.set(name, [sheets[1], sheets[0]]);
  }

  private sheets(name: string): Target[] {
    const known = this.targets.get(name);
    if (known) return known;
    const plan = this.plan.targets?.[name];
    if (!plan) throw new Error(`There is no picture called ${name}`);
    const { gpu, width, height } = this;
    const { scale, isPair, isPlain } = plan;
    const [wide, high] =
      scale === 'sharp' ? [gpu.canvas.width, gpu.canvas.height] : [width / scale, height / scale];
    const made = Array.from({ length: isPair ? 2 : 1 }, () => gpu.target(wide, high, !isPlain));
    made.forEach((sheet) => gpu.wipe(sheet));
    this.targets.set(name, made);
    return made;
  }

  private makeBlur(share: number): Blur {
    const { gpu, width, height } = this;
    const reach = Math.max(3, this.fontSize * share);
    const ratio = Math.min(1, BLUR_TEXELS / reach);
    const make = (): Target => gpu.target(width * ratio, height * ratio);
    return { to: make(), between: make(), step: (reach * ratio) / STEP_REACH };
  }

  private drop(name: string): void {
    this.gpu.free(this.targets.get(name) ?? []);
    this.targets.delete(name);
  }

  private dropGlow(): void {
    this.gpu.free(this.glows.flatMap(({ to, between }) => [to, between]));
    this.glows = [];
  }
}

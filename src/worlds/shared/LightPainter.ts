import { BLUR_FRAGMENT } from '../../glow/glowShaders.js';
import { Gpu, type Dial, type Mix, type Program, type Target } from '../Gpu.js';
import { COVER_IN } from './liquidShaders.js';
import type { Rows } from './Rows.js';

/** Each stroke is x, y, x, y, half its width, and red, green and blue. */
export type Strokes = Rows<8>;

const STROKE_VERTEX = `#version 300 es
precision highp float;
layout(location=0) in vec4 aEnds;
layout(location=1) in vec4 aLight; // half the width (below 0: it fades towards the first end), color
uniform vec2 uScreen;
out vec2 vAt;
flat out vec3 vShape; // length, half the width, whether it fades
flat out vec3 vColour;
void main() {
  vec2 way = aEnds.zw - aEnds.xy;
  float far = length(way);
  vec2 along = far > 0.001 ? way / far : vec2(1.0, 0.0);
  float wide = abs(aLight.x) * 1.7;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = vec2(mix(-wide, far + wide, corner.x), mix(-wide, wide, corner.y));
  vec2 at = aEnds.xy + along * vAt.x + vec2(-along.y, along.x) * vAt.y;
  at = at / uScreen * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
  vShape = vec3(far, abs(aLight.x), aLight.x < 0.0 ? 1.0 : 0.0);
  vColour = aLight.yzw;
}`;

const STROKE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
flat in vec3 vShape, vColour;
out vec4 colour;
void main() {
  float along = clamp(vAt.x, 0.0, vShape.x);
  vec2 off = vec2(vAt.x - along, vAt.y) / vShape.y;
  float light = exp(-dot(off, off) * 2.2);
  if (vShape.z > 0.5) light *= pow(max(1e-6, along / max(vShape.x, 0.001)), 1.6);
  colour = vec4(vColour * light, 0.0);
}`;

/** Light over the backdrop. It adds up like on film, so bright spots stay soft. */
const FINISH_FRAGMENT = `${COVER_IN}
uniform sampler2D uBackdrop, uLight, uNear, uFar;
uniform float uTime;
void main() {
  vec3 light = texture(uLight, vAt).rgb + texture(uNear, vAt).rgb * 0.7 + texture(uFar, vAt).rgb * 0.9;
  vec3 behind = texture(uBackdrop, vAt).rgb;
  vec3 picture = 1.0 - (1.0 - clamp(behind, 0.0, 1.0)) * exp(-light * 1.35);
  float grain = fract(sin(dot(vAt * 991.0 + fract(uTime), vec2(12.98, 78.23))) * 43758.5) - 0.5;
  colour = vec4(picture + grain * 0.014, 1.0);
}`;

export interface LightLook {
  backdrop: string;
  /** Screen pixels for each pixel of the backdrop, which costs less. A sharp one is as fine as the screen. */
  backdropScale: number | 'sharp';
  /** Where strokes cross. The brightest wins where they are joined end to end, so joints don't show. */
  mix?: Mix;
}

/** How far the light spreads, in screen pixels for each pixel of the letters' size. */
const SPREAD = { near: 0.02, far: 0.11 };
const BLUR_TEXELS = 2.2;
const STEP_REACH = 2;

type BlurName = keyof typeof SPREAD;
interface Targets {
  backdrop: Target;
  light: Target;
  blurs: Record<BlurName, Blur>;
}
interface Blur {
  to: Target;
  between: Target;
  step: number;
}

/** Draws strokes and dots of light that add up, and lays them over a world's backdrop. */
export class LightPainter {
  private targets: Targets | null = null;
  private width = 1;
  private height = 1;
  private fontSize = 100;
  private readonly programs: Record<'backdrop' | 'strokes' | 'blur' | 'finish', Program>;

  static create(look: LightLook): LightPainter | null {
    const gpu = Gpu.create();
    return gpu && new LightPainter(gpu, look);
  }

  private constructor(
    private readonly gpu: Gpu,
    private readonly look: LightLook
  ) {
    this.programs = {
      backdrop: gpu.coverProgram(look.backdrop),
      strokes: gpu.program(STROKE_VERTEX, STROKE_FRAGMENT),
      blur: gpu.coverProgram(BLUR_FRAGMENT),
      finish: gpu.coverProgram(FINISH_FRAGMENT),
    };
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
    this.gpu.canvas.width = Math.round(width * ratio);
    this.gpu.canvas.height = Math.round(height * ratio);
    this.freeTargets();
  }

  setFontSize(fontSize: number): void {
    if (fontSize === this.fontSize) return;
    this.fontSize = fontSize;
    this.freeTargets();
  }

  draw(strokes: Strokes, dials: Record<string, Dial>): HTMLCanvasElement {
    const { gpu, programs, width, height } = this;
    const { backdrop, light, blurs } = (this.targets ??= this.makeTargets());
    const shared = { uScreen: [width, height], ...dials } as const;
    gpu.pass({ program: programs.backdrop, to: backdrop, dials: shared });
    const { data, count, width: numbers } = strokes;
    gpu.drawQuads({
      program: programs.strokes,
      to: light,
      dials: { uScreen: shared.uScreen },
      data,
      count,
      width: numbers,
      mix: this.look.mix,
    });
    this.blur(light, blurs.near);
    this.blur(blurs.near.to, blurs.far);
    gpu.pass({
      program: programs.finish,
      from: { uBackdrop: backdrop, uLight: light, uNear: blurs.near.to, uFar: blurs.far.to },
      dials: { uTime: dials.uTime ?? 0 },
    });
    return gpu.canvas;
  }

  private blur(from: Target, { to, between, step }: Blur): void {
    const { gpu, programs } = this;
    const pass = (source: Target, target: Target, uStep: readonly [number, number]): void =>
      gpu.pass({ program: programs.blur, to: target, from: { uSource: source }, dials: { uStep } });
    pass(from, between, [step / to.width, 0]);
    pass(between, to, [0, step / to.height]);
  }

  private makeTargets(): Targets {
    const { gpu, look } = this;
    const { width, height } = gpu.canvas;
    const { backdropScale } = look;
    const [wide, high] =
      backdropScale === 'sharp'
        ? [width, height]
        : [this.width / backdropScale, this.height / backdropScale];
    return {
      backdrop: gpu.target(wide, high),
      light: gpu.target(width, height),
      blurs: { near: this.makeBlur(SPREAD.near), far: this.makeBlur(SPREAD.far) },
    };
  }

  private makeBlur(share: number): Blur {
    const { gpu, width, height } = this;
    const reach = Math.max(3, this.fontSize * share);
    const ratio = Math.min(1, BLUR_TEXELS / reach);
    const make = (): Target => gpu.target(width * ratio, height * ratio);
    return { to: make(), between: make(), step: (reach * ratio) / STEP_REACH };
  }

  private freeTargets(): void {
    if (!this.targets) return;
    const { backdrop, light, blurs } = this.targets;
    this.gpu.free([
      backdrop,
      light,
      ...Object.values(blurs).flatMap(({ to, between }) => [to, between]),
    ]);
    this.targets = null;
  }
}

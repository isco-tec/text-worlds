import { isDrawnInSoftware } from '../lib/webgl.js';
import {
  BLUR_FRAGMENT,
  COVER_VERTEX,
  FINISH_FRAGMENT,
  LIGHTS_VERTEX,
  POINT_FRAGMENT,
  TRAIL_FRAGMENT,
  WORDS_VERTEX,
} from './glowShaders.js';

interface Layer {
  texture: WebGLTexture;
  frame: WebGLFramebuffer;
  width: number;
  height: number;
}

interface Points {
  layout: WebGLVertexArrayObject;
  moving: WebGLBuffer;
}

export interface GlowFrame {
  /** Four numbers for each particle: x, y, heat and blend. */
  words: Float32Array;
  /** Six numbers for each light: x, y, size, red, green and blue. */
  lights: Float32Array;
  lightCount: number;
  /** Width of a particle, in screen pixels. */
  size: number;
  time: number;
  /** Where the shine is across the words, from 0 to 1. */
  shine: number;
  /** How much the particles differ in size and light, from 0 to 1. */
  variety?: number;
  /** Time since the last frame. */
  seconds: number;
  /** Draws more light first, with a page's own program. Light adds up, so order doesn't show. */
  under?: (gl: WebGL2RenderingContext, ratio: number) => void;
}

/** A number, a pair, or a list of fours. */
export type Uniform = number | readonly [number, number] | Float32Array;

const TRAIL_KEPT_PER_FRAME = 0.9;
const TRAIL_SHRINK = 2;
/** How much smaller each blurred copy is than the picture. Smaller spreads further. */
const BLUR_SHRINKS = [4, 8, 16];
const FLOAT_BYTES = 4;

/** Draws glowing points with the graphics chip, on a canvas of its own. */
export class GlowPainter {
  readonly canvas: HTMLCanvasElement;
  private readonly programs: Record<'words' | 'lights' | 'trail' | 'blur' | 'finish', WebGLProgram>;
  private readonly words: Points;
  private readonly wordsFixed: WebGLBuffer;
  private readonly lights: Points;
  private readonly cover: WebGLVertexArrayObject;
  private scene: Layer | null = null;
  private trails: [Layer, Layer] | null = null;
  private blurs: Array<[Layer, Layer]> = [];
  private screen: readonly [number, number] = [1, 1];
  private ratio = 1;
  /** Nothing to fade from yet, so the trail starts at full strength. */
  private isFresh = true;

  /**
   * Null where the browser or the graphics chip can't do it. `finish` is the shader that turns the
   * light into the final picture, for a page that wants more than a night sky behind it.
   */
  static create(finish = FINISH_FRAGMENT): GlowPainter | null {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
    });
    if (!gl) return null;
    // Browsers allow only a few of these at a time, so an unused one is given back.
    const giveUp = (): null => {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return null;
    };
    if (isDrawnInSoftware(gl)) return giveUp();
    const canAddLight =
      gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
    if (!canAddLight) return giveUp();
    try {
      return new GlowPainter(canvas, gl, finish);
    } catch (error) {
      console.error('The glowing text could not start, so the plain one is used:', error);
      return giveUp();
    }
  }

  private constructor(
    canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
    finish: string
  ) {
    this.canvas = canvas;
    this.programs = {
      words: this.link(WORDS_VERTEX, POINT_FRAGMENT),
      lights: this.link(LIGHTS_VERTEX, POINT_FRAGMENT),
      trail: this.link(COVER_VERTEX, TRAIL_FRAGMENT),
      blur: this.link(COVER_VERTEX, BLUR_FRAGMENT),
      finish: this.link(COVER_VERTEX, finish),
    };
    this.words = this.makePoints([4]);
    this.wordsFixed = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wordsFixed);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
    this.lights = this.makePoints([3, 3]);
    this.cover = gl.createVertexArray();
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 1);
  }

  get isLost(): boolean {
    return this.gl.isContextLost();
  }

  /** `ratio` is canvas pixels per screen pixel. */
  resize(width: number, height: number, ratio: number): void {
    const { gl, canvas } = this;
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    this.screen = [width, height];
    this.ratio = ratio;
    this.isFresh = true;

    this.allLayers().forEach(({ texture, frame }) => {
      gl.deleteTexture(texture);
      gl.deleteFramebuffer(frame);
    });
    const pair = (shrink: number): [Layer, Layer] => [
      this.makeLayer(shrink),
      this.makeLayer(shrink),
    ];
    this.scene = this.makeLayer(1);
    this.trails = pair(TRAIL_SHRINK);
    this.blurs = BLUR_SHRINKS.map(pair);
  }

  /** Four fixed numbers for each particle: place across the words, seed, is outline, firework. */
  setWords(fixed: Float32Array): void {
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wordsFixed);
    gl.bufferData(gl.ARRAY_BUFFER, fixed, gl.STATIC_DRAW);
  }

  /** `finishing` goes to the finish shader, besides the time. */
  draw(frame: GlowFrame, finishing: Record<string, Uniform> = {}): void {
    const { gl, scene, trails, programs } = this;
    if (!scene || !trails) return;

    this.drawPoints(scene, frame);

    const [before, after] = trails;
    const keep = this.isFresh ? 0 : TRAIL_KEPT_PER_FRAME ** (frame.seconds * 60);
    this.isFresh = false;
    this.pass(programs.trail, after, { uBefore: before, uScene: scene }, { uKeep: keep });
    this.trails = [after, before];

    let source = scene;
    for (const [result, helper] of this.blurs) {
      const across = [1 / result.width, 0] as const;
      const down = [0, 1 / result.height] as const;
      this.pass(programs.blur, result, { uSource: source }, { uStep: across });
      this.pass(programs.blur, helper, { uSource: result }, { uStep: down });
      this.pass(programs.blur, result, { uSource: helper }, { uStep: across });
      this.pass(programs.blur, helper, { uSource: result }, { uStep: down });
      this.pass(programs.blur, result, { uSource: helper }, { uStep: across });
      source = result;
    }
    const [near, middle, far] = this.blurs.map(([result]) => result);
    this.pass(
      programs.finish,
      null,
      { uScene: scene, uTrail: after, uNear: near, uMiddle: middle, uFar: far },
      { uTime: frame.time, ...finishing }
    );
    gl.bindVertexArray(null);
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private drawPoints(scene: Layer, frame: GlowFrame): void {
    const { gl, programs, screen, ratio } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.frame);
    gl.viewport(0, 0, scene.width, scene.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    frame.under?.(gl, ratio);

    const { words, lights, lightCount, size, time, shine, variety = 0 } = frame;
    this.use(programs.words, {
      uScreen: screen,
      uRatio: ratio,
      uSize: size,
      uTime: time,
      uShine: shine,
      uVariety: variety,
    });
    this.drawBatch(this.words, words, words.length / 4);
    this.use(programs.lights, { uScreen: screen, uRatio: ratio });
    this.drawBatch(this.lights, lights.subarray(0, lightCount * 6), lightCount);
    gl.disable(gl.BLEND);
  }

  private drawBatch(points: Points, data: Float32Array, count: number): void {
    const { gl } = this;
    if (count === 0) return;
    gl.bindVertexArray(points.layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, points.moving);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.drawArrays(gl.POINTS, 0, count);
  }

  private pass(
    program: WebGLProgram,
    target: Layer | null,
    sources: Record<string, Layer>,
    uniforms: Record<string, Uniform>
  ): void {
    const { gl, canvas } = this;
    this.use(program, uniforms);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.frame ?? null);
    gl.viewport(0, 0, target?.width ?? canvas.width, target?.height ?? canvas.height);
    Object.entries(sources).forEach(([name, { texture }], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(this.locate(program, name), unit);
    });
    gl.bindVertexArray(this.cover);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private use(program: WebGLProgram, uniforms: Record<string, Uniform>): void {
    const { gl } = this;
    gl.useProgram(program);
    for (const [name, value] of Object.entries(uniforms)) {
      if (typeof value === 'number') gl.uniform1f(this.locate(program, name), value);
      else if (value instanceof Float32Array) gl.uniform4fv(this.locate(program, name), value);
      else gl.uniform2f(this.locate(program, name), value[0], value[1]);
    }
  }

  private readonly locations = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();

  /** Asking the browser every frame is slow, so each answer is kept. */
  private locate(program: WebGLProgram, name: string): WebGLUniformLocation | null {
    const known = this.locations.get(program) ?? new Map<string, WebGLUniformLocation | null>();
    this.locations.set(program, known);
    if (!known.has(name)) known.set(name, this.gl.getUniformLocation(program, name));
    return known.get(name) ?? null;
  }

  private allLayers(): Layer[] {
    return [...(this.scene ? [this.scene] : []), ...(this.trails ?? []), ...this.blurs.flat()];
  }

  private makeLayer(shrink: number): Layer {
    const { gl, canvas } = this;
    const width = Math.max(1, Math.floor(canvas.width / shrink));
    const height = Math.max(1, Math.floor(canvas.height / shrink));
    const texture = gl.createTexture();
    const frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { texture, frame, width, height };
  }

  /** `sizes` are how many numbers each input takes, side by side in one buffer. */
  private makePoints(sizes: number[]): Points {
    const { gl } = this;
    const layout = gl.createVertexArray();
    const moving = gl.createBuffer();
    const stride = sizes.reduce((sum, size) => sum + size, 0) * FLOAT_BYTES;
    gl.bindVertexArray(layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, moving);
    sizes.forEach((size, i) => {
      const offset = sizes.slice(0, i).reduce((sum, before) => sum + before, 0) * FLOAT_BYTES;
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, stride, offset);
    });
    return { layout, moving };
  }

  private link(vertex: string, fragment: string): WebGLProgram {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new Error('The graphics chip is not available');
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? 'A drawing program did not start');
    return program;
  }
}

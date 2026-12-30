import { createProgram, createTarget, type Program, type Target } from '../lib/glTools.js';
import { COVER_VERTEX } from '../glow/glowShaders.js';
import { isDrawnInSoftware } from '../lib/webgl.js';

export type { Program, Target };

/** A number, a pair, three (such as a color), or a list of fours. */
export type Dial =
  number | readonly [number, number] | readonly [number, number, number] | Float32Array;

interface Pass {
  program: Program;
  /** The canvas itself when left out. */
  to?: Target;
  from?: Record<string, Target>;
  dials?: Record<string, Dial>;
}

/** How new light or paint meets what is already there. */
export type Mix = 'add' | 'over' | 'brightest' | 'instead';

interface Batch extends Pass {
  data: Float32Array;
  count: number;
  /** Numbers for each one. The shader reads them as one or more groups of up to four. */
  width: 4 | 8;
  mix?: Mix;
  /** Keeps what is already in the picture. */
  isOnTop?: boolean;
  /** The first row to draw. Only for points. */
  start?: number;
  /** Rows to send, when later calls draw more of them. */
  sends?: number;
  /** The same data as the last time, so it needn't be sent again. */
  isSent?: boolean;
}

interface Layout {
  layout: WebGLVertexArrayObject;
  data: WebGLBuffer;
}

const FLOAT_BYTES = 4;
const CORNERS_PER_QUAD = 4;

/** The graphics chip, as the worlds use it: many small things at once, and passes over the whole picture. */
export class Gpu {
  private readonly cover: WebGLVertexArrayObject;
  private readonly layouts = new Map<string, Layout>();

  /** Null where the browser or the graphics chip can't do it. */
  static create(): Gpu | null {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
    if (!gl) return null;
    const canAddLight =
      gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
    if (canAddLight && !isDrawnInSoftware(gl)) return new Gpu(canvas, gl);
    // Browsers allow only a few of these at a time, so an unused one is given back.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return null;
  }

  private constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext
  ) {
    this.cover = gl.createVertexArray();
    gl.disable(gl.DEPTH_TEST);
  }

  get isLost(): boolean {
    return this.gl.isContextLost();
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  /** A program that works out every pixel of a picture. */
  coverProgram(fragment: string): Program {
    return createProgram(this.gl, COVER_VERTEX, fragment);
  }

  /** A program for points or rectangles. */
  program(vertex: string, fragment: string): Program {
    return createProgram(this.gl, vertex, fragment);
  }

  /** `isDeep` keeps numbers above 1. */
  target(width: number, height: number, isDeep = true): Target {
    const whole = (size: number): number => Math.max(1, Math.round(size));
    return createTarget(this.gl, whole(width), whole(height), isDeep);
  }

  /** A picture of numbers, four for each spot, from the top left. */
  picture(data: Float32Array, width: number, height: number): Target {
    const { gl } = this;
    const made = this.target(width, height);
    gl.bindTexture(gl.TEXTURE_2D, made.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.FLOAT, data);
    return made;
  }

  /** Makes it empty. */
  wipe({ frame, width, height }: Target): void {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  free(targets: readonly Target[]): void {
    targets.forEach(({ texture, frame }) => {
      this.gl.deleteTexture(texture);
      this.gl.deleteFramebuffer(frame);
    });
  }

  pass({ program, to, from = {}, dials = {} }: Pass): void {
    const { gl } = this;
    this.aim(program, to, dials);
    this.read(program, from);
    gl.bindVertexArray(this.cover);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Draws one square point for each row of `data`. */
  drawPoints(batch: Batch): void {
    this.drawBatch(batch, false);
  }

  /** Draws a rectangle for each row. The shader puts corner `gl_VertexID`, 0 to 3, in its place. */
  drawQuads(batch: Batch): void {
    this.drawBatch(batch, true);
  }

  private drawBatch(batch: Batch, isQuads: boolean): void {
    const {
      program,
      to,
      from = {},
      dials = {},
      data,
      count,
      width,
      mix = 'add',
      start = 0,
    } = batch;
    const { gl } = this;
    this.aim(program, to, dials);
    this.read(program, from);
    if (!batch.isOnTop) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    if (count === 0) return;
    const { layout, data: buffer } = this.layoutOf(width, isQuads);
    gl.bindVertexArray(layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (!batch.isSent)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        data.subarray(0, (batch.sends ?? start + count) * width),
        gl.STREAM_DRAW
      );
    if (mix !== 'instead') gl.enable(gl.BLEND);
    gl.blendEquation(mix === 'brightest' ? gl.MAX : gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, mix === 'over' ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
    if (isQuads) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, CORNERS_PER_QUAD, count);
    else gl.drawArrays(gl.POINTS, start, count);
    gl.disable(gl.BLEND);
  }

  private read(program: Program, from: Record<string, Target>): void {
    const { gl } = this;
    Object.entries(from).forEach(([name, { texture }], unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(program.at(name), unit);
    });
  }

  private aim(program: Program, to: Target | undefined, dials: Record<string, Dial>): void {
    const { gl, canvas } = this;
    program.use();
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null);
    gl.viewport(0, 0, to?.width ?? canvas.width, to?.height ?? canvas.height);
    Object.entries(dials).forEach(([name, value]) => {
      const place = program.at(name);
      if (typeof value === 'number') gl.uniform1f(place, value);
      else if (value instanceof Float32Array) gl.uniform4fv(place, value);
      else if (value.length === 3) gl.uniform3f(place, value[0], value[1], value[2]);
      else gl.uniform2f(place, value[0], value[1]);
    });
  }

  private layoutOf(width: number, isQuads: boolean): Layout {
    const key = `${width}${isQuads}`;
    const known = this.layouts.get(key);
    if (known) return known;
    const { gl } = this;
    const made = { layout: gl.createVertexArray(), data: gl.createBuffer() };
    gl.bindVertexArray(made.layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, made.data);
    for (let group = 0; group * 4 < width; group++) {
      const size = Math.min(4, width - group * 4);
      gl.enableVertexAttribArray(group);
      gl.vertexAttribPointer(
        group,
        size,
        gl.FLOAT,
        false,
        width * FLOAT_BYTES,
        group * 4 * FLOAT_BYTES
      );
      if (isQuads) gl.vertexAttribDivisor(group, 1);
    }
    this.layouts.set(key, made);
    return made;
  }
}

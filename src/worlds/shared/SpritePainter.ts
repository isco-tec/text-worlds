import { Gpu, type Dial, type Program, type Target } from '../Gpu.js';
import type { Rows } from './Rows.js';
import { COVER_IN } from './liquidShaders.js';

type Dials = Record<string, Dial>;

export interface SpriteLook {
  /** What is behind everything. It moves, but it is soft, so it is drawn small. */
  backdrop: string;
  /** Screen pixels in the backdrop for each of its own. */
  backdropScale: number;
  /** One sprite, from eight numbers. `uShadow` is 1 while its shadow is drawn. */
  vertex: string;
  fragment: string;
}

/** Which sprites to draw together, in the order they are drawn. */
export interface Layer {
  start: number;
  count: number;
  hasShadow?: boolean;
}

const COPY_FRAGMENT = `${COVER_IN}
uniform sampler2D uPicture;
void main() { colour = vec4(texture(uPicture, vAt).rgb, 1.0); }`;

/** Draws a crowd of small solid things, one over the other, in front of a soft backdrop. */
export class SpritePainter {
  private backdrop: Target | null = null;
  private width = 1;
  private height = 1;
  private readonly programs: Record<'backdrop' | 'copy' | 'sprites', Program>;

  static create(look: SpriteLook): SpritePainter | null {
    const gpu = Gpu.create();
    return gpu && new SpritePainter(gpu, look);
  }

  private constructor(
    private readonly gpu: Gpu,
    private readonly look: SpriteLook
  ) {
    this.programs = {
      backdrop: gpu.coverProgram(look.backdrop),
      copy: gpu.coverProgram(COPY_FRAGMENT),
      sprites: gpu.program(look.vertex, look.fragment),
    };
  }

  get isLost(): boolean {
    return this.gpu.isLost;
  }

  dispose(): void {
    this.gpu.dispose();
  }

  resize(width: number, height: number, ratio: number): void {
    const { gpu, look } = this;
    this.width = width;
    this.height = height;
    gpu.canvas.width = Math.round(width * ratio);
    gpu.canvas.height = Math.round(height * ratio);
    if (this.backdrop) gpu.free([this.backdrop]);
    this.backdrop = gpu.target(width / look.backdropScale, height / look.backdropScale);
  }

  draw(sprites: Rows<8>, layers: readonly Layer[], dials: Dials): HTMLCanvasElement {
    const { gpu, programs, width, height, backdrop } = this;
    if (!backdrop) return gpu.canvas;
    const shared: Dials = { uScreen: [width, height], ...dials };
    gpu.pass({ program: programs.backdrop, to: backdrop, dials: shared });
    gpu.pass({ program: programs.copy, from: { uPicture: backdrop } });

    const all = { data: sprites.data, width: sprites.width, mix: 'over', isOnTop: true } as const;
    const uRatio = gpu.canvas.width / width;
    // The first call sends every sprite, so the later ones needn't.
    let isSent = false;
    for (const { start, count, hasShadow } of layers)
      for (const uShadow of hasShadow ? [1, 0] : [0]) {
        if (count === 0) continue;
        gpu.drawPoints({
          ...all,
          program: programs.sprites,
          dials: { ...shared, uRatio, uShadow },
          start,
          count,
          isSent,
          sends: sprites.count,
        });
        isSent = true;
      }
    return gpu.canvas;
  }
}

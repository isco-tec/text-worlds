import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { TRAIN_FRAGMENT } from './graffitiShaders.js';

const SPRAY = { first: 0.35, lasts: 3.1 };
const DRIVE_SECONDS = 2.7;
/** A car is this much longer than the screen. */
const CAR = 1.22;
/** The part of the spraying that each of its three rounds starts at: see `piece` in the shader. */
const ROUNDS = 1.75;

/** A train car that gets sprayed. A tap sends it off, and a clean one comes. */
export class GraffitiScene extends InkScene {
  protected readonly introSeconds = SPRAY.first + SPRAY.lasts;
  private sprayed = 0;
  /** From 0 to 1 while the train drives, and below 0 when it stands. */
  private drive = -1;
  private look = 0;
  private wait = SPRAY.first;

  static create(size: WorldSize): GraffitiScene | null {
    const painter = Easel.create({ covers: { train: TRAIN_FRAGMENT } });
    return painter && new GraffitiScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    if (this.drive >= 0) return;
    this.drive = 0;
  }

  protected advance(seconds: number): void {
    if (this.drive >= 0) {
      this.drive += seconds / DRIVE_SECONDS;
      if (this.drive < 1) return;
      Object.assign(this, { drive: -1, sprayed: 0, look: this.look + 1, wait: SPRAY.first });
    }
    this.wait -= seconds;
    if (this.wait < 0) this.sprayed = Math.min(1, this.sprayed + seconds / SPRAY.lasts);
  }

  /** The place that is being sprayed now. */
  private get can(): { x: number; y: number } | null {
    const { sprayed, field, wait, time } = this;
    if (wait > 0 || sprayed >= 0.97 || this.drive >= 0) return null;
    const front = (sprayed * ROUNDS) % 0.72;
    let best: { x: number; y: number } | null = null;
    let least = 0.03;
    const wave = 0.5 + 0.5 * Math.sin(time * 9);
    for (let i = 0; i < field.count; i++) {
      const [x, y] = [field.targetX[i], field.targetY[i]];
      const away =
        Math.abs(this.readAt(x, y) - Math.min(1, front * 1.35)) +
        Math.abs(y / field.size.height - 0.36 - 0.28 * wave) * 0.05;
      if (away < least) [best, least] = [{ x, y }, away];
    }
    return best;
  }

  protected override dials(): Dials {
    const { width, height } = this.field.size;
    const { drive, sprayed, look, can, letters, fontSize } = this;
    const isDriving = drive >= 0;
    const long = width * CAR;
    // It starts slowly, and stops slowly.
    const share = isDriving ? drive * drive * drive * (drive * (drive * 6 - 15) + 10) : 0;
    const speed = isDriving ? Math.sin(Math.min(1, drive) * Math.PI) : 0;
    const top = Math.min(...letters.map((letter) => letter.top), height * 0.4);
    const foot = Math.max(...letters.map((letter) => letter.bottom), height * 0.6);
    return {
      ...super.dials(),
      uTrain: new Float32Array([share * long, long, sprayed, look]),
      uNext: new Float32Array([look + 1, speed, 0, 0]),
      uCan: new Float32Array([can?.x ?? 0, can?.y ?? 0, can ? 1 : 0, 0]),
      uCarTop: Math.max(0.05, Math.min(0.16, (top - fontSize * 0.2) / height)),
      uCarFoot: Math.min(0.88, Math.max(0.81, (foot + fontSize * 0.16) / height)),
    };
  }

  protected paint(): HTMLCanvasElement {
    this.painter.cover('train');
    return this.painter.canvas;
  }
}

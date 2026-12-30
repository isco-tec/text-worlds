import { ParticleField } from '../../glow/ParticleField.js';

/** Fine dust that fills the letters, behind what a world draws on top of it. */
export class DustField extends ParticleField {
  /** Set by the world, once its own drawing is done. */
  isFormed = false;

  override isStill(): boolean {
    return false;
  }

  protected override placeAround(i: number): void {
    this.x[i] = this.targetX[i];
    this.y[i] = this.targetY[i];
  }
}

/** When each bit of dust shows: just after the nearest of the places that bring it. */
export function findDustTimes(
  { xs, ys }: { xs: Float32Array; ys: Float32Array },
  places: ReadonlyArray<{ x: number; y: number; bornAt: number }>
): Float32Array {
  return Float32Array.from(xs, (x, i) => {
    let nearest = Infinity;
    let bornAt = 0;
    for (const place of places) {
      const far = (place.x - x) ** 2 + (place.y - ys[i]) ** 2;
      if (far >= nearest) continue;
      nearest = far;
      bornAt = place.bornAt;
    }
    return bornAt;
  });
}

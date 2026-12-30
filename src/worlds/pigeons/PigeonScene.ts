import { makeRandom } from '../shared/branches.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { PIGEON_FRAGMENT, PIGEON_VERTEX, ROOF_FRAGMENT } from './roofShaders.js';

interface Pigeon {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  seed: number;
  facing: number;
  /** When it comes to sit. Before that it circles. */
  landsAt: number;
  isSitting: boolean;
  flaps: number;
}

const MOST_PIGEONS = 1500;
const WIRE_GAP = 0.06;
const LAND = { first: 0.3, lasts: 2.6 };
const CIRCLE_SECONDS = 2.4;
const FASTEST = 2.7;

/** Pigeons that sit on wires above the roofs. A tap sends all of them into the air. */
export class PigeonScene extends InkScene {
  protected readonly introSeconds = 4.6;
  private pigeons: Pigeon[] = [];
  private wires = { first: 0, gap: 1, many: 0 };
  private swing = 0;
  private readonly rows = new Rows<8>(8, MOST_PIGEONS);

  static create(size: WorldSize): PigeonScene | null {
    const painter = Easel.create({
      covers: { roofs: ROOF_FRAGMENT },
      crowds: { pigeons: { vertex: PIGEON_VERTEX, fragment: PIGEON_FRAGMENT } },
    });
    return painter && new PigeonScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink || this.letters.length === 0) return;
    const { fontSize, letters, age } = this;
    const { width, height } = this.field.size;
    const gap = Math.max(9, fontSize * WIRE_GAP);
    const top = Math.min(...letters.map((letter) => letter.top));
    const bottom = Math.max(...letters.map((letter) => letter.bottom));
    this.wires = {
      first: top + gap * 0.92,
      gap,
      many: Math.max(1, Math.round((bottom - top) / gap)),
    };
    const places = this.findPlaces(gap);
    const before = this.pigeons;
    const random = makeRandom(0.23);
    this.pigeons = places.map(({ x, y }, i): Pigeon => {
      const seed = random();
      const known = before[Math.floor((i / places.length) * before.length)];
      const start = known ?? {
        x: seed < 0.5 ? -60 : width + 60,
        y: height * (0.1 + 0.5 * random()),
        vx: 0,
        vy: 0,
      };
      const landsAt = isNew
        ? LAND.first + this.readAt(x, y - gap * 0.4) * LAND.lasts + seed * 0.7
        : age + seed * 0.5;
      const facing = random() < 0.5 ? -1 : 1;
      const { x: startX, y: startY, vx, vy } = start;
      return {
        homeX: x,
        homeY: y,
        x: startX,
        y: startY,
        vx,
        vy,
        seed,
        facing,
        landsAt,
        isSitting: false,
        flaps: seed,
      };
    });
  }

  /** Along every wire, the stretches that are inside of a letter. */
  private findPlaces(gap: number): Array<{ x: number; y: number }> {
    const { wires } = this;
    const { width } = this.field.size;
    const apart = gap * 0.8;
    const places: Array<{ x: number; y: number }> = [];
    for (let row = 0; row < wires.many; row++) {
      const y = wires.first + row * gap;
      let from = -1;
      for (let x = 0; x <= width; x += 2) {
        const isInside = this.depthAt(x, y - gap * 0.45) > -gap * 0.04;
        if (isInside && from < 0) from = x;
        if (isInside || from < 0) continue;
        const long = x - from;
        const many = Math.max(long > gap * 0.35 ? 1 : 0, Math.round(long / apart));
        for (let i = 0; i < many; i++) places.push({ x: from + (long * (i + 0.5)) / many, y });
        from = -1;
      }
    }
    return places.slice(0, MOST_PIGEONS);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { fontSize, age } = this;
    this.swing = 1;
    this.pigeons.forEach((pigeon) => {
      const far = Math.hypot(pigeon.x - x, pigeon.y - y) / fontSize;
      const way = Math.atan2(pigeon.y - y, pigeon.x - x) + (Math.random() - 0.5);
      const fast = fontSize * (1 + Math.random()) * Math.max(0.5, 1.5 - far * 0.3);
      pigeon.isSitting = false;
      pigeon.vx += Math.cos(way) * fast;
      pigeon.vy += Math.sin(way) * fast * 0.5 - fontSize * (1 + 0.6 * Math.random());
      pigeon.landsAt = age + CIRCLE_SECONDS + pigeon.seed * 1.7 + far * 0.15;
    });
  }

  protected advance(seconds: number): void {
    const { rows, hand, fontSize, age } = this;
    this.swing *= Math.exp(-0.9 * seconds);
    rows.clear();
    const shy = fontSize * 0.12;
    for (const pigeon of this.pigeons) {
      const isNear =
        hand.presence > 0.5 &&
        Math.hypot(pigeon.x - hand.x, pigeon.y - this.wires.gap * 0.4 - hand.y) < shy;
      if (pigeon.isSitting && isNear) {
        Object.assign(pigeon, {
          isSitting: false,
          landsAt: age + 0.8 + pigeon.seed,
          vy: -fontSize * 1.2,
          vx: Math.sign(pigeon.x - hand.x) * fontSize,
        });
      }
      if (pigeon.isSitting) this.sit(pigeon);
      else this.fly(pigeon, seconds);
    }
  }

  private sit(pigeon: Pigeon): void {
    const { rows, time, wires } = this;
    const { x, y, seed } = pigeon;
    // Now and then one nods, pecks, or turns around.
    const turnAt = Math.floor(time * 0.16 + seed * 9);
    const facing = Math.sin(turnAt * 12.9 + seed * 78) > 0 ? pigeon.facing : -pigeon.facing;
    const mood = (time * 0.37 + seed * 23) % 1;
    const peck = mood < 0.16 ? Math.sin((mood / 0.16) * Math.PI * 3) ** 2 * 0.85 : 0;
    const nod = peck + 0.12 * Math.sin(time * 2.4 + seed * 50) ** 8;
    const swing =
      this.swing *
      wires.gap *
      0.1 *
      Math.sin((x / this.field.size.width) * Math.PI) *
      Math.sin(time * 9 + ((y - wires.first) / wires.gap) * 1.3);
    rows.add(x, y + swing, wires.gap * (0.72 + 0.06 * seed), facing, -1, nod, seed, 0);
  }

  private fly(pigeon: Pigeon, seconds: number): void {
    const { rows, age, time, fontSize, wires } = this;
    const { width, height } = this.field.size;
    const { homeX, homeY, seed } = pigeon;
    const isLanding = age > pigeon.landsAt;
    // The flock goes around in a wide, flat ring.
    const way = time * 1.35 + seed * 1.5;
    const goalX = isLanding ? homeX : width * (0.5 + (0.3 + 0.13 * seed) * Math.cos(way));
    const goalY = isLanding
      ? homeY - 2
      : height * (0.36 + (0.2 + 0.1 * seed) * Math.sin(way * 1.02 + 0.5));
    const [dx, dy] = [goalX - pigeon.x, goalY - pigeon.y];
    const far = Math.hypot(dx, dy) + 0.01;
    if (isLanding && far < wires.gap * 0.22) {
      Object.assign(pigeon, { isSitting: true, x: homeX, y: homeY, vx: 0, vy: 0 });
      return this.sit(pigeon);
    }
    const pace = Math.min(
      FASTEST * fontSize,
      far * (isLanding ? 3.6 : 2.2) + fontSize * (isLanding ? 0.22 : 0)
    );
    const steer = Math.min(1, seconds * (isLanding ? 5.5 : 2.6));
    pigeon.vx += ((dx / far) * pace - pigeon.vx) * steer;
    pigeon.vy += ((dy / far) * pace - pigeon.vy) * steer;
    pigeon.x += pigeon.vx * seconds;
    pigeon.y += pigeon.vy * seconds;
    const effort = pigeon.vy < 0 || far < fontSize * 0.4 ? 8.5 : 5;
    pigeon.flaps += effort * (0.85 + 0.3 * seed) * seconds;
    const facing = pigeon.vx >= 0 ? 1 : -1;
    const lean =
      Math.max(
        -0.6,
        Math.min(0.6, Math.atan2(pigeon.vy, Math.abs(pigeon.vx) + fontSize * 0.3) * 0.6)
      ) * facing;
    rows.add(
      pigeon.x,
      pigeon.y,
      wires.gap * (0.76 + 0.06 * seed),
      facing,
      pigeon.flaps % 1,
      0,
      seed,
      lean
    );
  }

  protected override dials(): Dials {
    const { first, gap, many } = this.wires;
    return {
      ...super.dials(),
      uWires: new Float32Array([first, gap, many, this.swing * gap * 0.1]),
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows } = this;
    painter.cover('roofs');
    painter.quads('pigeons', rows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

import { makeRandom } from '../shared/branches.js';
import { Easel, type Dials } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { Meal } from './Meal.js';
import {
  CRUMB_FRAGMENT,
  CRUMB_VERTEX,
  LEDGE,
  PIGEON_FRAGMENT,
  PIGEON_VERTEX,
  ROOF_FRAGMENT,
} from './roofShaders.js';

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
  /** Seconds it still wants to spend on the roof with the bread. */
  hunger: number;
  /** Whether it stands on the roof. */
  isDown: boolean;
}

const MOST_PIGEONS = 3200;
/** Between two wires, in screen pixels, on the smallest screens. */
const LEAST_GAP = 4.2;
/** Where the roofs of the city begin, in parts of the screen. They make room for words that go lower. */
const SKYLINE = 0.765;
const LOWEST_SKYLINE = 0.87;
/** How far inside of a letter a pigeon sits, in gaps, so that its tail stays inside too. */
const INSIDE = 0.26;
const WIRE_GAP = 0.06;
const LAND = { first: 0.3, lasts: 2.6 };
const CIRCLE_SECONDS = 2.4;
const FASTEST = 2.7;
/** On the near roof they are never smaller than this, in screen pixels. */
const LEAST_GUEST = 17;
/** How many come down for bread, how long they stay, and how much larger they are on the near roof. */
const HUNGRY = { most: 30, least: 2.6, more: 3.4, scale: 1.75 };
/** How far from its crumb a pigeon may stand, in its own sizes. */
const SHARES = 5;

/** A second number for each pigeon, that has nothing to do with the first. */
const another = (seed: number): number => (seed * 97.31) % 1;

/**
 * Pigeons that sit on wires above the roofs. Someone throws bread: all of them fly up, and the
 * hungry ones come down to eat before they go back to their places.
 */
export class PigeonScene extends InkScene {
  protected readonly introSeconds = 4.6;
  private pigeons: Pigeon[] = [];
  private wires = { first: 0, gap: 1, many: 0 };
  private skyline = SKYLINE;
  private swing = 0;
  private readonly rows = new Rows<8>(8, MOST_PIGEONS);
  private readonly guests = new Rows<8>(8, HUNGRY.most * 3);
  private readonly meal = new Meal();

  static create(size: WorldSize): PigeonScene | null {
    const painter = Easel.create({
      covers: { roofs: ROOF_FRAGMENT },
      crowds: {
        pigeons: { vertex: PIGEON_VERTEX, fragment: PIGEON_FRAGMENT },
        crumbs: { vertex: CRUMB_VERTEX, fragment: CRUMB_FRAGMENT },
      },
    });
    return painter && new PigeonScene(size, painter);
  }

  protected override lettersChanged(isNew: boolean): void {
    if (!this.ink || this.letters.length === 0) return;
    const { fontSize, letters, age } = this;
    const { width, height } = this.field.size;
    const gap = Math.max(LEAST_GAP, fontSize * WIRE_GAP);
    const top = Math.min(...letters.map((letter) => letter.top));
    const bottom = Math.max(...letters.map((letter) => letter.bottom));
    this.wires = {
      first: top + gap * 0.92,
      gap,
      many: Math.max(1, Math.round((bottom - top) / gap)),
    };
    this.skyline = Math.min(LOWEST_SKYLINE, Math.max(SKYLINE, bottom / height + 0.015));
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
        hunger: 0,
        isDown: false,
      };
    });
  }

  /** Half the width of a line of the letters. */
  private halfStroke(step: number): number {
    const { left, right, top, bottom } = this.span;
    const depths: number[] = [];
    for (let y = top; y < bottom; y += step)
      for (let x = left; x < right; x += step) depths.push(this.depthAt(x, y));
    const deep = depths.filter((depth) => depth > 0).sort((a, b) => a - b);
    return deep[Math.floor(deep.length * 0.75)] ?? 0;
  }

  /** Along every wire, the stretches that are inside of a letter. */
  private findPlaces(gap: number): Array<{ x: number; y: number }> {
    const { wires } = this;
    const { width } = this.field.size;
    const apart = gap * 0.78;
    // In thick letters they sit nearer to the middle, or the holes would close.
    const inside = Math.min(gap * 0.7, Math.max(gap * INSIDE, this.halfStroke(gap) - gap * 0.95));
    const places: Array<{ x: number; y: number }> = [];
    for (let row = 0; row < wires.many; row++) {
      const y = wires.first + row * gap;
      let from = -1;
      for (let x = 0; x <= width; x += 2) {
        const isInside = this.depthAt(x, y - gap * 0.45) > inside;
        if (isInside && from < 0) from = x;
        if (isInside || from < 0) continue;
        const long = x - from;
        const many = Math.max(long > gap * 0.35 ? 1 : 0, Math.round(long / apart));
        for (let i = 0; i < many; i++) places.push({ x: from + (long * (i + 0.5)) / many, y });
        from = -1;
      }
    }
    // Too many places: some stay free, but as many in the last line as in the first.
    const part = Math.min(1, MOST_PIGEONS / places.length);
    return places.filter((_, i) => Math.floor((i + 1) * part) > Math.floor(i * part));
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    const { fontSize, age, pigeons } = this;
    this.swing = 1;
    this.meal.serve(x, y, this.guestSize, this.roof);
    const eating = pigeons.filter(({ isDown }) => isDown).length;
    const chance = Math.max(0, HUNGRY.most - eating) / Math.max(1, pigeons.length);
    pigeons.forEach((pigeon) => {
      if (pigeon.isDown) return;
      const isHungry = Math.random() < chance;
      pigeon.hunger = isHungry ? HUNGRY.least + Math.random() * HUNGRY.more : 0;
      const far = Math.hypot(pigeon.x - x, pigeon.y - y) / fontSize;
      const way = Math.atan2(pigeon.y - y, pigeon.x - x) + (Math.random() - 0.5);
      const fast = fontSize * (1 + Math.random()) * Math.max(0.5, 1.5 - far * 0.3);
      pigeon.isSitting = false;
      pigeon.vx += Math.cos(way) * fast;
      pigeon.vy += Math.sin(way) * fast * 0.5 - fontSize * (1 + 0.6 * Math.random());
      pigeon.landsAt = age + CIRCLE_SECONDS + pigeon.seed * 1.7 + far * 0.15;
    });
  }

  private get guestSize(): number {
    return Math.max(LEAST_GUEST, this.wires.gap * HUNGRY.scale);
  }

  /** The near roof, where the bread falls. */
  private get roof(): { top: number; bottom: number } {
    const { height } = this.field.size;
    return { top: height * (LEDGE + 0.012), bottom: height * (LEDGE + 0.05) };
  }

  protected advance(seconds: number): void {
    const { rows, guests, meal, hand, fontSize, age } = this;
    meal.step(seconds, this.guestSize, this.field.size.width);
    guests.clear();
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
      else if (pigeon.isDown) this.eat(pigeon, seconds);
      else if (pigeon.hunger > 0 && meal.isServed) this.dive(pigeon, seconds);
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
    rows.add(x, y + swing, wires.gap * (0.86 + 0.06 * seed), facing, -1, nod, seed, 0);
  }

  /** Down to a crumb of its own. */
  private dive(pigeon: Pigeon, seconds: number): void {
    const { meal, fontSize } = this;
    const unit = this.guestSize;
    const crumb = meal.find((pigeon.seed * 7.31) % 1);
    if (!crumb) return;
    const goalX = crumb.x + (another(pigeon.seed) - 0.5) * unit * SHARES;
    const [dx, dy] = [goalX - pigeon.x, crumb.floor - pigeon.y];
    const far = Math.hypot(dx, dy) + 0.01;
    if (far < unit * 0.3) {
      const { top, bottom } = this.roof;
      // Each has a row of its own, so they don't stand inside each other.
      const row = top + (bottom - top) * another(pigeon.seed * 3);
      Object.assign(pigeon, { isDown: true, y: row, vx: 0, vy: 0 });
      return this.eat(pigeon, seconds);
    }
    this.steer(pigeon, seconds, {
      way: [dx / far, dy / far],
      pace: Math.min(FASTEST * fontSize, far * 3.4 + fontSize * 0.25),
      turn: 3.4,
    });
    this.addFlying(pigeon);
  }

  /** It walks to a crumb, pecks, and has had enough after a while. */
  private eat(pigeon: Pigeon, seconds: number): void {
    const { meal, guests, time, age, fontSize } = this;
    const { seed } = pigeon;
    const unit = this.guestSize;
    const crumb = meal.find((seed * 7.31) % 1);
    pigeon.hunger -= seconds;
    if (!crumb || pigeon.hunger <= 0) {
      Object.assign(pigeon, { isDown: false, hunger: 0, landsAt: age, vy: -fontSize * 1.3 });
      pigeon.vx = (seed - 0.5) * fontSize;
      return this.fly(pigeon, seconds);
    }
    const away = crumb.x + (another(seed) - 0.5) * unit * SHARES - pigeon.x;
    const isWalking = Math.abs(away) > unit * 0.3;
    if (isWalking) pigeon.x += Math.sign(away) * unit * 2.4 * seconds;
    else meal.peck(pigeon.x, unit, seconds);
    const beat = time * (isWalking ? 5 : 3.2) + seed * 9;
    const nod = isWalking ? 0.22 * Math.abs(Math.sin(beat)) : Math.sin(beat) ** 4;
    const facing = isWalking ? Math.sign(away) : seed < 0.5 ? 1 : -1;
    guests.add(pigeon.x, pigeon.y, unit, facing, -1, nod, seed, isWalking ? 0 : nod * 0.55);
  }

  private steer(
    pigeon: Pigeon,
    seconds: number,
    { way, pace, turn }: { way: readonly [number, number]; pace: number; turn: number }
  ): void {
    const part = Math.min(1, seconds * turn);
    pigeon.vx += (way[0] * pace - pigeon.vx) * part;
    pigeon.vy += (way[1] * pace - pigeon.vy) * part;
    pigeon.x += pigeon.vx * seconds;
    pigeon.y += pigeon.vy * seconds;
    pigeon.flaps += (pigeon.vy < 0 ? 8.5 : 6) * (0.85 + 0.3 * pigeon.seed) * seconds;
  }

  private addFlying(pigeon: Pigeon): void {
    const { fontSize, wires, rows } = this;
    const { x, y, vx, vy, seed, flaps, hunger } = pigeon;
    const facing = vx >= 0 ? 1 : -1;
    const steep = Math.atan2(vy, Math.abs(vx) + fontSize * 0.3) * 0.6;
    const lean = Math.max(-0.6, Math.min(0.6, steep)) * facing;
    // They come nearer on their way down to the roof.
    const near = hunger > 0 ? Math.min(1, Math.max(0, y / this.roof.top)) ** 3 : 0;
    const small = wires.gap * (0.86 + 0.06 * seed);
    const size = small + (this.guestSize - small) * near;
    rows.add(x, y, size, facing, flaps % 1, 0, seed, lean);
  }

  private fly(pigeon: Pigeon, seconds: number): void {
    const { age, time, fontSize, wires, hand } = this;
    const { width, height } = this.field.size;
    const { homeX, homeY, seed } = pigeon;
    const isLanding = age > pigeon.landsAt;
    // Whoever flies here has eaten, or came too late.
    pigeon.hunger = 0;
    // The flock goes around in a wide, flat ring, and follows a hand that has bread.
    const pull = 0.6 * hand.presence;
    const middleX = width * 0.5 * (1 - pull) + hand.x * pull;
    const middleY = height * 0.36 * (1 - pull) + hand.y * pull;
    const own = another(seed);
    const way = time * 1.35 + seed * 1.9;
    const goalX = isLanding
      ? homeX
      : middleX + width * (0.2 + 0.24 * own) * (1 - 0.4 * pull) * Math.cos(way);
    const goalY = isLanding
      ? homeY - 2
      : middleY + height * (0.1 + 0.2 * own) * Math.sin(way * 1.02 + 0.5 + own * 1.4);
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
    this.steer(pigeon, seconds, {
      way: [dx / far, dy / far],
      pace,
      turn: isLanding ? 5.5 : 2.6,
    });
    this.addFlying(pigeon);
  }

  protected override dials(): Dials {
    const { first, gap, many } = this.wires;
    return {
      ...super.dials(),
      uSkyline: this.skyline,
      uWires: new Float32Array([first, gap, many, this.swing * gap * 0.1]),
    };
  }

  protected paint(): HTMLCanvasElement {
    const { painter, rows, guests, meal } = this;
    painter.cover('roofs');
    painter.quads('pigeons', rows, { mix: 'over', isOnTop: true });
    painter.quads('crumbs', meal.rows, { mix: 'over', isOnTop: true });
    painter.quads('pigeons', guests, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

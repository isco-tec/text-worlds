import type { TextTargets } from '../../glow/sampleTargets.js';
import type { WorldStep } from '../TextWorld.js';
import { makeRandom } from '../shared/branches.js';
import { Easel } from '../shared/Easel.js';
import { InkScene } from '../shared/InkScene.js';
import { Rows } from '../shared/Rows.js';
import type { WorldSize } from '../shared/WorldScene.js';
import { findPlaces, type Place } from './slothPlaces.js';
import {
  SHEET_FRAGMENT,
  SHEET_VERTEX,
  SLOTH_FRAGMENT,
  SLOTH_VERTEX,
  SNORE_FRAGMENT,
  SNORE_VERTEX,
} from './slothBody.js';
import { headRows, POSE_MIDDLE, POSE_REACH, POSES, type PoseName } from './slothPoses.js';
import { JUNGLE_FRAGMENT, LEAF_FRAGMENT, LEAF_VERTEX, WOOD_FRAGMENT } from './slothShaders.js';

interface Sloth {
  x: number;
  y: number;
  pose: PoseName;
  seed: number;
  bornAt: number;
  wave: number;
  swing: number;
  push: number;
  lookX: number;
  lookY: number;
}

interface Leaf {
  x: number;
  y: number;
  size: number;
  way: number;
  seed: number;
  bornAt: number;
}

/** Sizes to try, and how many sloths are company enough. */
const SIZES = [1, 0.85, 0.72, 0.6];
const ENOUGH = 4;
const MOST_SLOTHS = 6;
const MOST_LEAVES = 260;
/** Squares on the sheet where the sloths are painted, side by side and one under the other. */
const SHEET = { columns: 3, rows: 2, largest: 340 };
const SNORES = 3;
const SNORE_SECONDS = 3.6;
/** How slow the whole world gets after a tap, and for how many seconds. */
const NAP = { pace: 0.12, lasts: 3.4 };

/** Sloths that hang from mossy letters, in no hurry at all. */
export class SlothScene extends InkScene {
  protected readonly introSeconds = 3.4;
  private sloths: Sloth[] = [];
  private leaves: readonly Leaf[] = [];
  private nap = 1000;
  private friend = -1;
  private turnOf = 0;
  private readonly slothRows = new Rows<8>(8, MOST_SLOTHS);
  private readonly sheetRow = new Rows<4>(4, 1);
  private readonly snoreRows = new Rows<4>(4, MOST_SLOTHS * SNORES);
  private readonly leafRows = new Rows<8>(8, MOST_LEAVES);

  /** Screen pixels for one unit of a sloth. It is about two units tall. */
  private slothUnit = 1;

  static create(size: WorldSize): SlothScene | null {
    const painter = Easel.create({
      targets: { jungle: { scale: 1.5, isPlain: true }, sheet: { scale: 1, isPlain: true } },
      covers: { jungle: JUNGLE_FRAGMENT, wood: WOOD_FRAGMENT },
      crowds: {
        leaves: { vertex: LEAF_VERTEX, fragment: LEAF_FRAGMENT },
        paint: { vertex: SHEET_VERTEX, fragment: SHEET_FRAGMENT },
        sloths: { vertex: SLOTH_VERTEX, fragment: SLOTH_FRAGMENT },
        snores: { vertex: SNORE_VERTEX, fragment: SNORE_FRAGMENT },
      },
    });
    return painter && new SlothScene(size, painter);
  }

  override burst(x: number, y: number): void {
    super.burst(x, y);
    this.nap = 0;
    const far = (sloth: Sloth): number => {
      const middle = sloth.y - POSE_MIDDLE[sloth.pose][1] * this.slothUnit;
      return Math.hypot(sloth.x - x, middle - y);
    };
    this.friend = this.sloths.reduce(
      (best, sloth, i) => (best < 0 || far(sloth) < far(this.sloths[best]) ? i : best),
      -1
    );
  }

  /** After a tap, everybody takes it slow. */
  protected override move(seconds: number, step: WorldStep): void {
    this.nap += seconds;
    const into = Math.min(1, this.nap / 0.5);
    const out = Math.min(1, Math.max(0, (this.nap - NAP.lasts) / 1.2));
    const pace = 1 - (1 - NAP.pace) * into * (1 - out);
    this.time -= seconds * (1 - pace);
    super.move(seconds * pace, step);
    this.greet(seconds);
  }

  protected override lettersChanged(isNew: boolean, targets: TextTargets): void {
    const late = isNew ? 1 : 0.15;
    this.sloths = this.settle().map(({ x, y, pose }, i) => ({
      x,
      y,
      pose,
      seed: (i * 0.618 + 0.21) % 1,
      bornAt: this.age + late * (1.3 + 2 * this.readAt(x, y)),
      wave: 0,
      swing: 0,
      push: 0,
      lookX: 0,
      lookY: 0,
    }));
    this.leaves = this.growLeaves(targets, late);
    this.friend = -1;
  }

  /** Finds places for them. Where the words leave little room, smaller sloths come, but more of them. */
  private settle(): Place[] {
    const { field, letters, area } = this;
    const { width, height } = field.size;
    const largest = Math.max(this.fontSize * 0.27, Math.min(width, height) * 0.055);
    const most = Math.min(MOST_SLOTHS, Math.max(2, Math.ceil(letters.length * 0.7)));
    let best: Place[] = [];
    for (const size of SIZES) {
      const unit = largest * size;
      const places = findPlaces({
        letters,
        unit,
        top: Math.min(area.top, height * 0.08),
        bottom: height - 6,
        most,
        depthAt: (x, y) => this.depthAt(x, y),
      });
      if (best.length > 0 && places.length <= best.length) continue;
      best = places;
      this.slothUnit = unit;
      if (best.length >= Math.min(ENOUGH, most)) break;
    }
    return best;
  }

  private growLeaves({ xs, ys }: TextTargets, late: number): Leaf[] {
    const random = makeRandom(0.61);
    const { fontSize } = this;
    const leaves: Leaf[] = [];
    for (let i = 0; i < xs.length && leaves.length < MOST_LEAVES; i++) {
      const [x, y] = [xs[i], ys[i]];
      const depth = this.depthAt(x, y);
      if (depth > fontSize * 0.022 || random() > 0.42) continue;
      const e = fontSize * 0.02;
      const dx = this.depthAt(x + e, y) - this.depthAt(x - e, y);
      const dy = this.depthAt(x, y + e) - this.depthAt(x, y - e);
      leaves.push({
        x,
        y,
        size: fontSize * (0.022 + 0.03 * random()),
        way: Math.atan2(-dy, -dx) + (random() - 0.5) * 1.3,
        seed: random(),
        bornAt: this.age + late * (0.9 + 2.1 * this.readAt(x, y) + random() * 0.5),
      });
    }
    return leaves;
  }

  protected advance(): void {
    const { age, leafRows, leaves } = this;
    leafRows.clear();
    leaves.forEach(({ x, y, size, way, seed, bornAt }) => {
      const open = Math.min(1, Math.max(0, (age - bornAt) / 0.7));
      if (open > 0) leafRows.add(x, y, size, way, seed, open * (2 - open));
    });
  }

  /** They swing, look at the pointer in no hurry, and the nearest one waves after a tap. */
  private greet(seconds: number): void {
    const { slothRows, snoreRows, age, slothUnit } = this;
    slothRows.clear();
    snoreRows.clear();
    this.sloths.forEach((sloth, i) => {
      this.feel(sloth, i === this.friend, seconds);
      const come = Math.min(1, Math.max(0, (age - sloth.bornAt) / 1.3));
      if (come <= 0) return;
      const grown = 1 - (1 - come) ** 3;
      const half = slothUnit * POSE_REACH * (0.3 + 0.7 * grown);
      const [middleX, middleY] = POSE_MIDDLE[sloth.pose];
      const sheet = this.sheetSpot(i);
      const sway = sloth.pose === 'nap' || sloth.pose === 'sit' ? 0.2 : 1;
      const swing = (0.05 * Math.sin(this.time * 0.7 + sloth.seed * 12) + sloth.swing) * sway;
      const [x, y] = [sloth.x, sloth.y - (1 - grown) * slothUnit * 0.4];
      slothRows.add(
        x,
        y,
        half,
        swing,
        sheet.x,
        sheet.y,
        middleX / POSE_REACH,
        -middleY / POSE_REACH
      );
      if (sloth.pose === 'nap' && sloth.wave < 0.3 && come >= 1) this.snore(sloth);
    });
  }

  private feel(sloth: Sloth, isFriend: boolean, seconds: number): void {
    const { hand, nap, slothUnit } = this;
    const { x, y, pose } = sloth;
    const isWaving = isFriend && nap > 0.25 && nap < NAP.lasts;
    sloth.wave += ((isWaving ? 1 : 0) - sloth.wave) * Math.min(1, seconds * 3.2);
    const headY = y - POSE_MIDDLE[pose][1] * slothUnit;
    const [dx, dy] = [(hand.x - x) / (slothUnit * 4), (hand.y - headY) / (slothUnit * 4)];
    const limit = (value: number): number => Math.max(-1, Math.min(1, value)) * hand.presence;
    const turn = Math.min(1, seconds * 1.7);
    sloth.lookX += (limit(dx) - sloth.lookX) * turn;
    sloth.lookY += (limit(-dy) - sloth.lookY) * turn;
    const isNear = Math.hypot(hand.x - x, hand.y - headY) < slothUnit * 1.2 ? hand.presence : 0;
    sloth.push += (-sloth.swing * 9 - sloth.push * 1.3 - isNear * hand.vx * 0.012) * seconds;
    sloth.swing = Math.max(-0.7, Math.min(0.7, sloth.swing + sloth.push * seconds));
  }

  private snore({ x, y, seed }: Sloth): void {
    const { slothUnit, time } = this;
    for (let k = 0; k < SNORES; k++) {
      const part = (time / SNORE_SECONDS + seed + k / SNORES) % 1;
      const drift = Math.sin(part * 5 + seed * 9) * 0.12;
      this.snoreRows.add(
        x + (-0.55 - part * 0.35 + drift) * slothUnit,
        y - (0.7 + part * 1.1) * slothUnit,
        slothUnit * (0.05 + 0.1 * part),
        Math.min(1, part * 6) * Math.min(1, (1 - part) * 3)
      );
    }
  }

  /** The middle of a sloth's square on the sheet, and half the size of a square. */
  private sheetSpot(i: number): { x: number; y: number; half: number } {
    const { width, height } = this.field.size;
    const size = Math.min(width / SHEET.columns, height / SHEET.rows, SHEET.largest);
    const [column, row] = [i % SHEET.columns, Math.floor(i / SHEET.columns)];
    return { x: (column + 0.5) * size, y: (row + 0.5) * size, half: size / 2 };
  }

  /** Paints one of them again in each frame. They move so slowly that nobody can tell. */
  private paintNext(): void {
    const { sloths, painter, sheetRow, time } = this;
    if (sloths.length === 0) return;
    this.turnOf = (this.turnOf + 1) % sloths.length;
    const { pose: name, seed, wave, lookX, lookY } = sloths[this.turnOf];
    const pose = POSES[name]({ time, seed, wave, lookX, lookY });
    const beat = (time * 0.23 + seed * 7) % 1;
    const blink = wave > 0.4 ? 0 : Math.max(0, 1 - Math.abs(beat - 0.93) / 0.045);
    const spot = this.sheetSpot(this.turnOf);
    sheetRow.clear();
    sheetRow.add(spot.x, spot.y, spot.half, POSE_REACH);
    painter.quads('paint', sheetRow, {
      to: 'sheet',
      mix: 'instead',
      isOnTop: true,
      dials: {
        uMiddle: new Float32Array([...POSE_MIDDLE[name], seed, pose.isAsleep ? 1 : blink]),
        uBody: new Float32Array([...pose.body, 0]),
        uBodySize: new Float32Array([...pose.bodySize, 0]),
        uHead: new Float32Array([...pose.head, 0]),
        uFace: headRows(pose.turn),
        uLimbs: new Float32Array(pose.limbs.flat().flatMap((joint) => [...joint, 0])),
        uClaws: new Float32Array(pose.claws.flatMap((way) => [...way, 0])),
        uSmile: wave,
      },
    });
  }

  protected paint(): HTMLCanvasElement {
    const { painter, slothRows, leafRows, snoreRows } = this;
    this.paintNext();
    painter.cover('jungle', { to: 'jungle' });
    painter.cover('wood', { from: { uJungle: 'jungle' } });
    painter.quads('leaves', leafRows, { mix: 'over', isOnTop: true });
    const from = { uSheet: 'sheet' };
    const uHalf = this.sheetSpot(0).half;
    const shared = { mix: 'over', isOnTop: true, from } as const;
    painter.quads('sloths', slothRows, { ...shared, dials: { uHalf, uShadow: 1 } });
    painter.quads('sloths', slothRows, { ...shared, isSent: true, dials: { uHalf, uShadow: 0 } });
    painter.quads('snores', snoreRows, { mix: 'over', isOnTop: true });
    return painter.canvas;
  }
}

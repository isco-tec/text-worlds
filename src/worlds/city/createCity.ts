import type { WorldMaker } from '../createWorld.js';
import { coverWorld, paintWithGlow } from '../shared/CoverScene.js';
import { finishShader } from '../shared/finish.js';
import { CITY_FRAGMENT } from './cityShaders.js';

const GLOW = [0.018, 0.075, 0.28];

/** A city at night whose lights write the words. A tap takes the power away for a while. */
export const createCity: WorldMaker = coverWorld({
  introSeconds: 3.4,
  targets: { scene: { scale: 'sharp' } },
  covers: {
    scene: CITY_FRAGMENT,
    finish: finishShader({ glow: [0.5, 0.3, 0.16], exposure: 1.5, corners: 0.5 }),
  },
  glow: GLOW,
  paint: paintWithGlow(GLOW.length),
});

import type { Look } from '../../looks.js';
import type { CursorArt } from './pen.js';
import { THINGS } from './things.js';
import { TOOLS } from './tools.js';

/** The cursor of a world, or nothing where the world draws its own. */
export const findArt = (look: Look): CursorArt | undefined => TOOLS[look] ?? THINGS[look];

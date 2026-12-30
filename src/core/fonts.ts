import { HEBREW_FONT } from '../glow/hebrew.js';

/** The font that the worlds were made with. It comes with the package. */
export const DEFAULT_FONT = 'Lacquer';

const HEBREW = /\p{Script=Hebrew}/u;
const HEBREW_RANGE = 'U+0590-05FF, U+20AA, U+FB1D-FB4F';

interface OwnFont {
  load: () => Promise<{ default: Uint8Array }>;
  settings: FontFaceDescriptors;
}

/** Loaded only when a page uses them and doesn't bring its own. */
const OWN_FONTS: Readonly<Record<string, OwnFont>> = {
  [DEFAULT_FONT]: {
    load: () => import('../../fonts/Lacquer.woff2'),
    settings: { weight: '400' },
  },
  [HEBREW_FONT]: {
    load: () => import('../../fonts/PlaypenSansHebrew.woff2'),
    settings: { weight: '100 900', unicodeRange: HEBREW_RANGE },
  },
};

const underway = new Map<string, Promise<void>>();

const bare = (family: string): string => family.trim().replace(/^["']|["']$/g, '');

const isOnPage = (family: string): boolean =>
  Array.from(document.fonts).some((face) => bare(face.family) === family);

async function addOwn(family: string): Promise<void> {
  const own = OWN_FONTS[family];
  if (!own || isOnPage(family)) return;
  const data = (await own.load()).default;
  const face = new FontFace(family, data as Uint8Array<ArrayBuffer>, own.settings);
  document.fonts.add(await face.load());
}

function addOnce(family: string): Promise<void> {
  const known = underway.get(family);
  if (known) return known;
  const adding = addOwn(family);
  underway.set(family, adding);
  // A failed download may work the next time.
  adding.catch(() => underway.delete(family));
  return adding;
}

/**
 * Waits for the fonts a text needs, because letters drawn before that keep their old shape. A font
 * that fails to load leaves the browser's own letters.
 */
export async function loadFonts(fontFamily: string, text: string): Promise<void> {
  const families = fontFamily.split(',').map(bare);
  const own = [families[0], ...(HEBREW.test(text) ? [HEBREW_FONT] : [])];
  try {
    await Promise.all(own.map(addOnce));
    await document.fonts.load(`16px ${fontFamily}, "${HEBREW_FONT}"`, text || 'a');
  } catch (error) {
    console.warn('text-worlds: a font did not load, so another one is used.', error);
  }
}

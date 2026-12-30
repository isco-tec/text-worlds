export type TextDirection = 'ltr' | 'rtl';

/** Stands in for the letters Lacquer doesn't have. See `core/fonts.ts`. */
export const HEBREW_FONT = 'Playpen Sans Hebrew';

const FIRST_LETTER = /\p{L}/u;
const RIGHT_TO_LEFT = /[\p{Script=Hebrew}\p{Script=Arabic}]/u;

/** The way a text runs, decided by its first letter, as `dir="auto"` does. */
export function getTextDirection(text: string): TextDirection {
  const [first = ''] = FIRST_LETTER.exec(text) ?? [];
  return RIGHT_TO_LEFT.test(first) ? 'rtl' : 'ltr';
}

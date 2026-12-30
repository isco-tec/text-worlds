/** Below this size a long word is split over lines, because whole it would be hard to read. */
export const MIN_WHOLE_WORD_SIZE = 28;
const MIN_FONT_SIZE = 8;

export interface TextLayoutOptions {
  /** A line break in it starts a new line. */
  text: string;
  maxWidth: number;
  maxHeight: number;
  /** The largest size to use. */
  fontSize: number;
  lineHeightRatio: number;
  measure: (text: string, fontSize: number) => number;
}

export interface TextLayout {
  lines: string[];
  fontSize: number;
  lineHeight: number;
}

type Fits = (text: string) => boolean;

/** Whole characters as people see them, so an emoji is never cut in half. */
const splitCharacters = (text: string): string[] =>
  typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment)
    : Array.from(text);

const splitWord = (word: string, fits: Fits): string[] =>
  splitCharacters(word).reduce<string[]>((parts, character) => {
    const last = parts.at(-1);
    return last !== undefined && fits(last + character)
      ? [...parts.slice(0, -1), last + character]
      : [...parts, character];
  }, []);

function wrapParagraph(words: string[], fits: Fits, canSplit: boolean): string[] {
  const pieces = canSplit
    ? words.flatMap((word) => (fits(word) ? [word] : splitWord(word, fits)))
    : words;
  return pieces.reduce<string[]>((lines, piece) => {
    const last = lines.at(-1);
    return last !== undefined && fits(`${last} ${piece}`)
      ? [...lines.slice(0, -1), `${last} ${piece}`]
      : [...lines, piece];
  }, []);
}

/** The words of each line that was broken on purpose. */
function splitParagraphs(text: string): string[][] {
  if (text.trim() === '') return [];
  return text
    .trim()
    .split('\n')
    .map((line) => line.split(/\s+/).filter(Boolean));
}

/** Finds the largest size, up to the wanted one, at which all of the text is on screen. */
export function layoutText(options: TextLayoutOptions): TextLayout {
  const { text, maxWidth, maxHeight, fontSize, lineHeightRatio, measure } = options;
  const paragraphs = splitParagraphs(text);

  const layoutAt = (size: number, canSplit: boolean): TextLayout & { isFitting: boolean } => {
    const fits: Fits = (line) => measure(line, size) <= maxWidth;
    const lines = paragraphs.flatMap((words) =>
      words.length === 0 ? [''] : wrapParagraph(words, fits, canSplit)
    );
    const lineHeight = size * lineHeightRatio;
    // A tight line height lets lines overlap, but the letters themselves are still this tall.
    const height = Math.max(0, lines.length - 1) * lineHeight + Math.max(size, lineHeight);
    return {
      lines,
      fontSize: size,
      lineHeight,
      isFitting: height <= maxHeight && lines.every(fits),
    };
  };

  const largestFitting = (smallest: number, canSplit: boolean): TextLayout | null => {
    for (let size = fontSize; size >= smallest; size = Math.floor(size * 0.96)) {
      const { isFitting, ...layout } = layoutAt(size, canSplit);
      if (isFitting) return layout;
    }
    return null;
  };

  const { isFitting: _, ...smallest } = layoutAt(MIN_FONT_SIZE, true);
  return (
    largestFitting(Math.min(MIN_WHOLE_WORD_SIZE, fontSize), false) ??
    largestFitting(MIN_FONT_SIZE, true) ??
    smallest
  );
}

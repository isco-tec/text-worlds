import {
  createElement,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { CANVAS_STYLE, WORDS_STYLE } from './core/dress.js';
import { DEFAULT_FONT } from './core/fonts.js';
import { readWords } from './core/readWords.js';
import { WorldStage } from './core/WorldStage.js';
import { DEFAULT_LOOK } from './looks.js';
import type { TextWorldHandle, TextWorldOptions } from './types.js';

export type { Look } from './looks.js';
export type { TextWorldHandle, TextWorldStatus } from './types.js';

export interface TextWorldProps
  extends
    Omit<TextWorldOptions, 'text'>,
    Omit<HTMLAttributes<HTMLElement>, keyof TextWorldOptions | 'children'> {
  /** The words. `<br />` starts a new line. */
  children?: ReactNode;
  /** The element around them, such as `h1`. A `div` when left out. */
  as?: 'div' | 'section' | 'header' | 'p' | 'span' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
}

/** What you can do with it from code, through its `ref`. */
export type TextWorldRef = Omit<TextWorldHandle, 'update' | 'destroy'>;

/**
 *     <TextWorld as="h1" look="sea">Hello</TextWorld>
 *
 * A server sends the plain words. The world starts in the browser.
 */
export const TextWorld = forwardRef<TextWorldRef, TextWorldProps>(function TextWorld(
  {
    as = 'div',
    children,
    look = DEFAULT_LOOK,
    fontFamily = DEFAULT_FONT,
    fontSize,
    lineHeight = 1,
    padding = 0,
    cursor = true,
    motion = 'auto',
    onStatus,
    ...rest
  },
  ref
) {
  const host = useRef<HTMLElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<WorldStage | null>(null);
  const tell = useRef(onStatus);

  const options = { look, fontFamily, fontSize, lineHeight, padding, cursor, motion };
  const latest = useRef(options);

  useEffect(() => {
    tell.current = onStatus;
    latest.current = options;
  });

  useEffect(() => {
    const said = words.current;
    if (!host.current || !said || !canvas.current) return;
    const made = new WorldStage(
      { host: host.current, words: said, canvas: canvas.current },
      {
        ...latest.current,
        text: readWords(said),
        onStatus: (status) => tell.current?.(status),
      }
    );
    stage.current = made;
    // A component inside can change its words without a render out here.
    const rewritten = new MutationObserver(() => made.update({ text: readWords(said) }));
    rewritten.observe(said, { childList: true, characterData: true, subtree: true });
    return () => {
      rewritten.disconnect();
      made.destroy();
      stage.current = null;
    };
    // Another tag is another element, which needs a world of its own.
  }, [as]);

  // After every render, because only the page knows what words the children came out as.
  useEffect(() => {
    if (words.current) stage.current?.update({ ...options, text: readWords(words.current) });
  });

  useImperativeHandle(
    ref,
    (): TextWorldRef => ({
      get status() {
        return stage.current?.status ?? 'waiting';
      },
      tap: (x, y) => stage.current?.tap(x, y),
      replay: () => stage.current?.replay(),
      pause: () => stage.current?.pause(),
      play: () => stage.current?.play(),
      snapshot: () => {
        if (!stage.current) throw new Error('text-worlds: the component is not on the page');
        return stage.current.snapshot();
      },
    }),
    []
  );

  return createElement(
    as,
    { ...rest, ref: host },
    <span ref={words} style={WORDS_STYLE}>
      {children}
    </span>,
    <canvas ref={canvas} style={CANVAS_STYLE} aria-hidden="true" />
  );
});

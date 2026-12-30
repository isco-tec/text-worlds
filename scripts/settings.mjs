import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');

/** One build for all entries, so that they share the worlds, the sound and the count of them. */
export const settings = {
  absWorkingDir: root,
  entryPoints: ['src/index.ts', 'src/element.ts', 'src/react.tsx'],
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  target: ['es2022', 'chrome111', 'safari16.4', 'firefox113'],
  minify: true,
  chunkNames: 'worlds/[name]-[hash]',
  loader: { '.woff2': 'binary' },
  external: ['react', 'react/jsx-runtime'],
  jsx: 'automatic',
  legalComments: 'none',
  banner: {
    js: '/*! Text Worlds © 2026 Ori Iscovici. MIT license, notices in THIRD_PARTY_NOTICES.md. https://pixels.iscovici.com */',
  },
};

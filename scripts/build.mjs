import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { settings } from './settings.mjs';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');

rmSync(dist, { recursive: true, force: true });
await build(settings);

// React Server Components have to know that this file belongs in the browser.
const react = path.join(dist, 'react.js');
writeFileSync(react, `'use client';\n${readFileSync(react, 'utf8')}`);

execFileSync('npx', ['tsc', '-p', 'tsconfig.types.json'], { cwd: root, stdio: 'inherit' });
keepReachableTypes(['index.d.ts', 'element.d.ts', 'react.d.ts']);
await import('./write-llms.mjs');

/** The compiler describes every file. Only the ones that the public files lead to are needed. */
function keepReachableTypes(entries) {
  const reached = new Set();
  const visit = (file) => {
    if (reached.has(file)) return;
    reached.add(file);
    const source = readFileSync(path.join(dist, file), 'utf8');
    for (const [, spec] of source.matchAll(/from ['"](\.[^'"]+)\.js['"]/g))
      visit(path.join(path.dirname(file), `${spec}.d.ts`));
  };
  entries.forEach(visit);
  readdirSync(dist, { recursive: true })
    .filter((file) => file.endsWith('.d.ts') && !reached.has(file))
    .forEach((file) => rmSync(path.join(dist, file)));
  readdirSync(dist, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort((a, b) => b.length - a.length)
    .filter((folder) => readdirSync(folder).length === 0)
    .forEach((folder) => rmSync(folder, { recursive: true }));
}

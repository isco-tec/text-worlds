/** Writes `llms.txt`, and the list of looks in the README, from the looks themselves. */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { looks } from '../dist/index.js';

const root = path.resolve(import.meta.dirname, '..');
const MARK = { start: '<!-- looks:start -->', end: '<!-- looks:end -->' };

const list = looks.map(({ id, name, hint }) => `- \`${id}\`: ${name}. ${hint}`).join('\n');

const head = readFileSync(path.join(root, 'docs/llms-head.md'), 'utf8').trim();
writeFileSync(path.join(root, 'llms.txt'), `${head}\n\n## All ${looks.length} looks\n\n${list}\n`);

const readme = path.join(root, 'README.md');
const source = readFileSync(readme, 'utf8');
const [before, rest] = source.split(MARK.start);
const after = rest.split(MARK.end)[1];
const ids = looks.map(({ id }) => `\`${id}\``).join(', ');
writeFileSync(readme, `${before}${MARK.start}\n\n${ids}\n\n${MARK.end}${after}`);

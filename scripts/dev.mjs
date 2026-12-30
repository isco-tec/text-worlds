import path from 'node:path';
import { context } from 'esbuild';
import { settings } from './settings.mjs';

const root = path.resolve(import.meta.dirname, '..');
const port = Number(process.env.PORT ?? 4390);

/** Builds again after each change, and shows the examples. */
const builder = await context(settings);
await builder.watch();
const { port: used } = await builder.serve({ servedir: root, port, host: '127.0.0.1' });
console.log(`Open http://127.0.0.1:${used}/examples/`);

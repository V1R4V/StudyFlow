// Copies the self-hosted fonts the composition uses out of node_modules (@fontsource, OFL).
import { mkdirSync, copyFileSync } from 'node:fs';
const to = new URL('../comp/fonts/', import.meta.url); mkdirSync(to, { recursive: true });
const nm = new URL('../node_modules/@fontsource/', import.meta.url);
const files = [...[400, 500, 600, 700, 800].map(w => `inter/files/inter-latin-${w}-normal.woff2`),
  'instrument-serif/files/instrument-serif-latin-400-normal.woff2', 'instrument-serif/files/instrument-serif-latin-400-italic.woff2',
  ...[500, 600, 700, 800].map(w => `plus-jakarta-sans/files/plus-jakarta-sans-latin-${w}-normal.woff2`)];
for (const f of files) copyFileSync(new URL(f, nm), new URL(f.split('/').pop(), to));
console.log('fonts copied:', files.length);

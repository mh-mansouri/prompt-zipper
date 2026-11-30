/**
 * Builds the extension into dist/. Usage: node scripts/build.mjs [--watch]
 *
 * Two builds: the popup and background worker are modules, but Chrome runs page scripts as classic
 * scripts, so content.js must be one file without imports.
 */
import { readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { build } from 'vite';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const watch = process.argv.includes('--watch') ? {} : null;
/** content.js loads on every page of a chat site. The tokenizer alone would be 1 MB. */
const MAX_CONTENT_BYTES = 60_000;

rmSync(dist, { recursive: true, force: true });
await build({ configFile: join(root, 'vite.config.ts'), build: { watch } });
await build({
  configFile: false,
  root,
  publicDir: false,
  build: {
    outDir: dist,
    emptyOutDir: false,
    watch,
    lib: {
      entry: join(root, 'src/extension/content/index.ts'),
      formats: ['iife'],
      name: 'PromptZipper',
      fileName: () => 'content.js',
    },
  },
});

if (!watch) {
  const content = readFileSync(join(dist, 'content.js'), 'utf8');
  if (content.length > MAX_CONTENT_BYTES) {
    throw new Error(`content.js is ${content.length} bytes; the limit is ${MAX_CONTENT_BYTES}`);
  }
  if (/^\s*(?:import|export)\b/m.test(content)) throw new Error('content.js must not use modules');
}

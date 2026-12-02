import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Used by scripts/build.mjs, which builds the Chrome extension into dist/. Load dist/ with "Load unpacked" in chrome://extensions.
export default defineConfig({
  root: resolve(import.meta.dirname, 'src/extension'),
  publicDir: resolve(import.meta.dirname, 'src/extension/public'),
  base: './',
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: false, // scripts/build.mjs empties it.
    // The bundled tokenizer vocabulary is ~1 MB. It loads from disk, not the network.
    chunkSizeWarningLimit: 1500,
    // Chrome supports module preloading itself, so the polyfill (which uses fetch) isn't needed.
    modulePreload: { polyfill: false },
    rolldownOptions: {
      input: {
        popup: resolve(import.meta.dirname, 'src/extension/popup/index.html'),
        options: resolve(import.meta.dirname, 'src/extension/options/index.html'),
        background: resolve(import.meta.dirname, 'src/extension/background/index.ts'),
      },
      output: {
        // The manifest needs a fixed name for the background worker.
        entryFileNames: (chunk) =>
          chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
});

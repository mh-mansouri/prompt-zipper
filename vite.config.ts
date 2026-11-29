import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Builds the Chrome extension into dist/. Load dist/ with "Load unpacked" in chrome://extensions.
export default defineConfig({
  root: resolve(import.meta.dirname, 'src/extension'),
  publicDir: resolve(import.meta.dirname, 'src/extension/public'),
  base: './',
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    // The bundled tokenizer vocabulary is ~1 MB. It loads from disk, not the network.
    chunkSizeWarningLimit: 1500,
    rolldownOptions: {
      input: {
        popup: resolve(import.meta.dirname, 'src/extension/popup/index.html'),
      },
    },
  },
});

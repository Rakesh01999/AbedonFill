import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

/**
 * Content-script bundle (separate from the CRXJS app build).
 * CRXJS only emits manifest-referenced entries, so the content script —
 * injected at runtime by the service worker via
 * chrome.scripting.executeScript({ files: ['assets/content.js'] }) —
 * is built here as a single classic IIFE file.
 * This keeps the primary project's least-privilege posture
 * (host_permissions: [] + activeTab) instead of declarative
 * content_scripts on all URLs.
 */
export default defineConfig({
  plugins: [tsconfigPaths()],
  build: {
    outDir: 'dist/assets',
    emptyOutDir: false,
    sourcemap: false,
    rollupOptions: {
      input: {
        content: 'src/content/content-script.ts',
      },
      output: {
        entryFileNames: 'content.js',
        format: 'iife',
        name: 'AbedonFillContent',
      },
    },
  },
});

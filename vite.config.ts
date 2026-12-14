import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import manifest from './manifest.json';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  plugins: [crx({ manifest }), tsconfigPaths()],

  build: {
    emptyOutDir: true,
    outDir: 'dist',
  },

  rollupOptions: {
    input: {
      popup: 'src/popup/main.tsx',
      options: 'src/options/main.tsx',
    },
  },

  css: {
    preprocessorOptions: {
      scss: {
        additionalData: '@import "./src/index.css";',
      },
    },
  },
});

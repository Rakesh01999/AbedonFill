import { defineConfig } from 'vite';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  test: {
    environment: 'happy-dom',
    setupFiles: './vitest.setup.ts',
    exclude: ['**/tests/e2e/**', '**/companion/**'],
  },
  plugins: [tsconfigPaths()],
});
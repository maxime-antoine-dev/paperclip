import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Core is read from its sources, as Vite does.
  resolve: { conditions: ['source'] },
  test: { name: 'web', include: ['test/**/*.test.ts'] },
});

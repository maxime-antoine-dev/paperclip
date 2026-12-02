import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: ['core/vitest.config.ts', 'api/vitest.config.mts', 'web/vitest.config.ts'],
  },
});

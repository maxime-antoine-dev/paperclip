import { defineConfig } from 'vitest/config';

// Tests run in Node from the repository root (vite.config.ts is for the web app in src/web).
export default defineConfig({
  root: '.',
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});

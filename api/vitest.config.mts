import path from 'node:path';
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// SWC, not esbuild: Nest needs the decorator metadata that esbuild does not emit.
export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  resolve: {
    alias: [{ find: /^@paperclip\/core\/(.+)$/, replacement: `${path.resolve(import.meta.dirname, '../core/src')}/$1.ts` }],
  },
  test: {
    name: 'api',
    include: ['test/**/*.test.ts', 'src/**/*.spec.ts'],
    // Each suite boots its own app on its own database file.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});

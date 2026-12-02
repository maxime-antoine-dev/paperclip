import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: [{ find: /^@paperclip\/core\/(.+)$/, replacement: `${fileURLToPath(new URL('./core/src', import.meta.url))}/$1.ts` }],
  },
  test: {
    include: ['core/test/**/*.test.ts', 'tests/**/*.test.ts'],
  },
});

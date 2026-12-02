import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      'core/vitest.config.ts',
      'api/vitest.config.mts',
      // The old Hono server, until step 4 of lot 10 removes it.
      {
        resolve: {
          alias: [{ find: /^@paperclip\/core\/(.+)$/, replacement: `${fileURLToPath(new URL('./core/src', import.meta.url))}/$1.ts` }],
        },
        test: { name: 'legacy', include: ['tests/**/*.test.ts'] },
      },
    ],
  },
});

// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'eslint.config.mjs', 'vitest.config.mts'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' }],
      // The bus returns what the handler returns; the controller's return type says what that is.
      '@typescript-eslint/no-unsafe-return': 'off',
    },
  },
  {
    // CQRS boundary (CLAUDE.md): a controller never calls a service; it dispatches a command
    // or a query. A transport collaborator is not a domain service and may be listed below,
    // with its reason. src/common/controllers-dispatch.guardrail.spec.ts fails on an inline disable.
    files: ['src/**/*.controller.ts'],
    ignores: [
      // An SSE route needs the live events emitter; a bus round trip per event would be ceremony.
      'src/board/live-events.controller.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/*.service', '**/*.service.js'],
              message:
                'Controllers dispatch through CommandBus/QueryBus, not services. If this is a transport collaborator (an SSE emitter), add it to the ignores list in eslint.config.mjs with a reason.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.spec.ts', 'test/**'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
);

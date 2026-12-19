import { defineConfig } from 'eslint/config';
import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier/flat';

export default defineConfig([
  {
    ignores: [
      'node_modules/**',
      'playwright-report/**',
      'test-results/**',
      '.scratch/**',
    ],
  },
  {
    files: ['**/*.{js,mjs,ts}'],
    ...js.configs.recommended,
  },
  {
    files: ['tileworks/**/*.js'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ['e2e/**/*.ts'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: [
      '**/*.test.mjs',
      'tileworks/scripts/**',
      'scripts/**/*.mjs',
      'e2e/**/*.ts',
      'playwright.config.ts',
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
]);

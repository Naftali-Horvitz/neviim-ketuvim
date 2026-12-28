import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['**/dist', '**/coverage']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2023 },
  },
  // Frontend: browser + React rules.
  {
    files: ['apps/frontend/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
    rules: {
      // An effect written as an expression returns its value as the cleanup. scrollTo returns a
      // promise in newer browsers, and React then crashes on every navigation.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.name=/^use(Layout|Insertion)?Effect$/] > ArrowFunctionExpression[body.type!="BlockStatement"]',
          message: 'Write the effect with braces: its value would become the cleanup.',
        },
      ],
    },
  },
  // Backend, shared package, configs and scripts: Node.
  {
    files: ['apps/backend/**/*.ts', 'packages/**/*.ts', '**/*.config.ts', 'scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  // The frontend must never talk to the database or bundle server code.
  {
    files: ['apps/frontend/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['@supabase/*', 'pg', '@electric-sql/*'], message: 'Use the backend API.' },
            { group: ['**/backend/**'], message: 'Do not import backend code into the frontend.' },
          ],
        },
      ],
    },
  },
  {
    // supabase-js is allowed ONLY here, and only for sign-in (design: docs/auth.md).
    files: ['apps/frontend/src/lib/auth/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['pg', '@electric-sql/*'], message: 'Use the backend API.' },
            { group: ['**/backend/**'], message: 'Do not import backend code into the frontend.' },
          ],
        },
      ],
    },
  },
  prettier,
]);

// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // `supabase/` holds Deno edge functions, which are deployed separately and not part of the app bundle.
    ignores: ['dist/*', 'supabase/**'],
  },
  {
    // Type-aware rules that catch the async mistakes TypeScript alone lets through.
    files: ['src/**/*.{ts,tsx}'],
    // node:test's describe/it return promises that the runner collects itself.
    ignores: ['src/**/*.test.ts'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: __dirname },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],
    },
  },
]);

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
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      // Native modules a build may not include are loaded lazily with `optionalModule(() => require('...'))`
      // (src/lib/optionalModule.ts), so those packages may be required. Bundled assets (the extension list
      // below is Expo's own) may be required too. Any other require() is an error.
      '@typescript-eslint/no-require-imports': [
        'error',
        {
          allow: [
            '^expo-',
            '^react-native',
            '^@react-native',
            '^@shopify/',
            '\\.(aac|aiff|avif|bmp|caf|db|gif|heic|html|jpeg|jpg|json|m4a|m4v|mov|mp3|mp4|mpeg|mpg|otf|pdf|png|psd|svg|ttf|txt|wav|webm|webp|xml|yaml|yml|zip)$',
          ],
        },
      ],
      // One import style: `./x` beside the file, `../x` inside the same feature folder, `@/x` for everything else.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['../../**'],
              message: 'Import across folders with the "@/" alias, for example "@/lib/dates", not "../../lib/dates".',
            },
          ],
        },
      ],
      // Debug traces stay out of the app. A handled failure uses console.warn; a failure the user cannot see uses console.error.
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    // A file past this length is doing more than one job: split it by responsibility.
    // `productCatalogSearch.ts` is one file on purpose: the Deno edge functions import it by path and it imports nothing.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/**/*.test.ts', 'src/services/productCatalogSearch.ts'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
    },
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

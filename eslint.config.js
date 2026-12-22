import js from '@eslint/js'
import functional from 'eslint-plugin-functional'
import reactHooks from 'eslint-plugin-react-hooks'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

const LAYERS = ['domain', 'application', 'adapters', 'server', 'routes', 'features']

/** Forbids files in `layer` from importing the other layers, except those listed. */
const mayImportOnly = (layer, allowed, extraPatterns = []) => {
  const forbidden = LAYERS.filter((name) => name !== layer && !allowed.includes(name)).join('|')
  return {
    files: [`src/${layer}/**/*.{ts,tsx}`],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `^(#/|(\\.\\./)+)(${forbidden})(/|$)`,
              message: `${layer} may import only: ${[layer, ...allowed].join(', ')}.`,
            },
            ...extraPatterns,
          ],
        },
      ],
    },
  }
}

export default defineConfig(
  globalIgnores(['dist', 'storybook-static', 'test-results', 'playwright-report', '.output', '.tanstack', 'src/routeTree.gen.ts', '.claude']),
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    plugins: { functional },
    rules: {
      'functional/no-classes': 'error',
      'functional/no-this-expressions': 'error',
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['src/**/*.tsx', 'src/features/**/*.ts'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['src/domain/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'functional/immutable-data': 'error',
      'functional/no-let': 'error',
      'functional/no-throw-statements': 'error',
    },
  },
  mayImportOnly('domain', [], [
    { regex: '^[^.#]', message: 'domain is plain TypeScript and imports no packages.' },
  ]),
  mayImportOnly('application', ['domain']),
  mayImportOnly('adapters', ['application', 'domain']),
  mayImportOnly('routes', ['features', 'server', 'domain']),
  mayImportOnly('features', ['server', 'application', 'domain']),
)

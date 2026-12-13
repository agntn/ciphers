import { fileURLToPath } from 'node:url'
import oxlint from '@agntn/ox/oxlint'
import oxfmt from '@agntn/ox/oxfmt'
import { defineConfig } from 'vite-plus'

/** Root tsconfig for oxc: docs/tsconfig.json needs `nuxt prepare` first. Vite's type omits it. */
const oxc: object = { tsconfig: fileURLToPath(new URL('tsconfig.json', import.meta.url)) }

export default defineConfig({
  oxc,
  lint: {
    ...oxlint,
    ignorePatterns: ['dist', 'coverage', 'docs'],
  },
  fmt: {
    ...oxfmt,
    ignorePatterns: ['dist', 'coverage', 'docs'],
    semi: false,
    singleQuote: true,
  },
})

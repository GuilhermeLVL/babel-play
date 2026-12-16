/**
 * Config SÓ dos PoCs da F2 (auditoria red team). Fica FORA de `tests/`, então o `npm test` (include
 * `tests/**`) não coleta nada daqui. Rodar da raiz do repositório:
 *
 *   npx vitest run -c security/evidence/F2/vitest.config.ts            # todos
 *   npx vitest run -c security/evidence/F2/vitest.config.ts SEC-F2-1   # um
 *
 * Usa o mesmo setup isolado da suíte (PGlite em memória, `.env` ignorado).
 */
import path from 'node:path'

import { defineConfig } from 'vitest/config'

const raiz = path.resolve(__dirname, '../../..')

export default defineConfig({
  root: raiz,
  test: {
    include: ['security/evidence/F2/**/*.poc.ts'],
    environment: 'node',
    testTimeout: 300_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    setupFiles: ['tests/setup-db-isolada.ts', 'tests/setup-fetch-publico.ts'],
  },
  resolve: {
    alias: {
      '@core': path.resolve(raiz, 'src/core'),
      '@gateway': path.resolve(raiz, 'src/gateway'),
    },
  },
})

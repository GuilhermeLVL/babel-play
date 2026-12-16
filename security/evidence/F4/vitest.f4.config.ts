/**
 * Config PRÓPRIA dos PoCs da F4 (rate limit e abuso). Fora do `include` do `vitest.config.ts` da raiz
 * (`tests/**`), então o `npm test` não os coleta. Rodar um PoC:
 *
 *   npx vitest run --config security/evidence/F4/vitest.f4.config.ts security/evidence/F4/SEC-F4-1
 *
 * Tudo é local: o app em processo (`criarApp()` pelo harness de caracterização), PGlite em memória,
 * tokens ES256 assinados no próprio teste, IA e Asaas falsos. Nada sai da máquina.
 */
import path from 'node:path'

import { defineConfig } from 'vitest/config'

const raiz = path.resolve(__dirname, '../../..')

export default defineConfig({
  root: raiz,
  test: {
    include: ['security/evidence/F4/**/*.poc.ts'],
    testTimeout: 180_000,
    hookTimeout: 60_000,
    environment: 'node',
    fileParallelism: false,
    setupFiles: [path.join(raiz, 'tests/setup-db-isolada.ts'), path.join(raiz, 'tests/setup-fetch-publico.ts')],
  },
  resolve: {
    alias: {
      '@core': path.join(raiz, 'src/core'),
      '@gateway': path.join(raiz, 'src/gateway'),
    },
  },
})

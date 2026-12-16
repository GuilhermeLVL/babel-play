/**
 * Config das provas de conceito da F3 (IA). Fora do `npm test` de propósito: o `include` da raiz é `tests/**`, e as PoCs
 * moram em `security/evidence/F3/**` com o sufixo `.poc.ts`. Mesmos setups da suíte (banco isolado, `.env` ignorado).
 *
 *   npx vitest run --config security/evidence/F3/vitest.config.ts            # todas
 *   npx vitest run --config security/evidence/F3/vitest.config.ts SEC-F3-1   # uma
 *
 * Nenhuma rede: todo provedor é `fetch` falso (`vi.stubGlobal`). As chaves de API são strings falsas.
 */
import path from 'node:path'

import { defineConfig } from 'vitest/config'

const raiz = path.resolve(__dirname, '../../..')

export default defineConfig({
  root: raiz,
  test: {
    include: ['security/evidence/F3/**/*.poc.ts'],
    environment: 'node',
    testTimeout: 60_000,
    hookTimeout: 60_000,
    setupFiles: ['tests/setup-db-isolada.ts', 'tests/setup-fetch-publico.ts'],
    fileParallelism: false,
  },
  resolve: {
    alias: {
      '@core': path.resolve(raiz, 'src/core'),
      '@gateway': path.resolve(raiz, 'src/gateway'),
    },
  },
})

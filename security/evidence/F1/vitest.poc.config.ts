// Config isolado dos PoCs da FASE F1. HERDA o vitest.config.ts do projeto (aliases @core/@gateway,
// setup do banco isolado) e só troca o que `include` coleta: nada daqui entra no `npm test`, que
// só varre os arquivos de teste sob tests/. Rode um PoC com:
//
//   npx vitest run --config security/evidence/F1/vitest.poc.config.ts security/evidence/F1/SEC-F1-1/farm.poc.ts
//
// Concorrência real (Postgres em Docker), quando o PoC pede:
//   BANCO_DE_TESTE=postgres TESTE_POSTGRES_URL=postgres://f1:f1@localhost:55433/f1 npx vitest run --config ...
import { mergeConfig } from 'vitest/config'

import base from '../../../vitest.config'

export default mergeConfig(base, {
  test: {
    include: ['security/evidence/F1/**/*.poc.ts'],
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
    maxWorkers: 1,
  },
})

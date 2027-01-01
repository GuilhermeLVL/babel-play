#!/usr/bin/env node
/**
 * TODA ROTA DO SERVIDOR TEM UM TESTE DE CARACTERIZAÇÃO — ou um motivo escrito para não ter.
 *
 * Lê as rotas registradas (`router.<verbo>('/caminho')` em `server/routes/*.ts` e
 * `server/audio/loopback.ts`, com o prefixo que `server.ts` monta) e as chamadas feitas pelos
 * testes em `tests/caracterizacao/*.test.ts`. Uma rota sem chamada e sem entrada em
 * `SEM_CARACTERIZACAO` faz o script sair com 1 — é o gate da rede de segurança (Fase 1).
 *
 *   node scripts/testes/rotas-sem-caracterizacao.mjs          # lista e falha se sobrar rota
 *   node scripts/testes/rotas-sem-caracterizacao.mjs --tabela # tabela completa rota x teste
 *
 * A comparação é por PADRÃO: `:id` casa com qualquer segmento, e a query string é ignorada.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** Rotas deliberadamente fora: cada uma com o motivo. Uma entrada aqui é decisão, não pendência. */
const SEM_CARACTERIZACAO = {
  'GET *':
    'o 404 JSON de rota inexistente (fallback de `server/http/app.ts`); coberto por `tests/caracterizacao/api-404-e-versao.test.ts`, que chama um caminho qualquer — o script não casa `*` com caminho de teste',
  'GET /metrics':
    'coberta por `tests/integration/metricas-prometheus.test.ts` (11 casos sobre o `criarApp()` real: formato de exposicao, ordem de montagem, cardinalidade da label de rota) e `metricas-token.test.ts`. Nao aparece aqui como "com teste" por limite deste script: ele so reconhece chamada de teste que comece por `/api/`, e a rota de operacao mora na RAIZ por convencao do Prometheus',
  'POST /api/import/web':
    'busca de página externa (SSRF); coberto por `tests/integration/audit-s13-image-url.test.ts` e `server/import/web.ts` tem teste próprio de redirecionamento',
  'GET /api/audio/loopback/stream':
    'dispositivo da máquina (WASAPI); só existe no self-host e o 403 do modo público está em auth-e-conta',
  'POST /api/billing/comprar':
    'Asaas em sandbox é dependência do dono; `tests/integration/billing-webhook.test.ts` cobre o webhook e a idempotência',
  'GET /api/admin/ia':
    'leitura do orçamento de IA do mês; o estado que ela devolve (`estadoDoOrcamento`) está coberto em `tests/integration/orcamento-de-ia.test.ts`, e o `requireRole` é o mesmo das outras rotas admin de leitura',
  'GET /api/billing/creditos': 'idem',
  'POST /api/billing/gastar': 'idem',
  'POST /api/billing/creditar-passe': 'idem',
  'POST /api/billing/assinar': 'idem',
  'GET /api/billing/status': 'idem',
  'POST /api/billing/cancelar': 'idem',
  'POST /api/billing/teste':
    'o teste de 3 dias (C6) é coberto pelo app inteiro, com JWT de verdade, em `tests/integration/teste-premium.test.ts` (um toque, vence, apagar e recriar, menor, responsável, sem e-mail, venda pausada)',
  'POST /api/billing/trocar':
    'a troca de plano (planos v3, etapa 8) é coberta com o Asaas simulado em `tests/integration/billing-trocar-plano.test.ts` (subir, rebaixar, o webhook do valor novo e do antigo, recusas, Asaas fora do ar, repetição, chargeback)',
  'POST /api/billing/trocar/cancelar': 'idem',
  'POST /api/anuncios/premiado/iniciar':
    'a recompensa do anúncio premiado é coberta pelo app inteiro, com JWT de verdade, em `tests/integration/anuncios-premiado.test.ts` (idempotência e corrida, prazo de 10 min, tetos por pessoa e global no dia UTC, perfil protegido, flag desligada, exibição de outra conta, nuvem em `/api/me/uso`)',
  'POST /api/anuncios/premiado/concluir': 'idem',
  'GET /api/vocab/resumo':
    'as contagens da tela Cartões são cobertas em `tests/integration/vocab-resumo.test.ts` (26 casos: totais por estado, por idioma, sessão e baralho, previsão, retenção, calendário, virada do dia, ETag e 304, outra conta)',
  'POST /api/billing/webhook/asaas': 'idem (é o próprio webhook)',
  'POST /api/billing/saque/asaas':
    'a validação de saque do Asaas é coberta pelo app inteiro em `tests/integration/saque-do-asaas.test.ts` (segredo, limitador, cada recusa, repetição e corrida)',
  'POST /api/ai/diario':
    'o diário (IA só para adulto declarado) é coberto em `tests/integration/diario.test.ts`, que chama o `diarioProxy` direto: flag desligada, menor e Grátis (403), filtro de dado pessoal e de sinal de risco (422), estorno da cota e provedor sem retenção zero',
  'GET /api/ops/saude':
    'o vigia da saúde do negócio (token próprio, antes do login); coberto por `tests/integration/saude-do-negocio.test.ts` (501 sem segredo, 401 com o errado, 200 com as checagens e o limite de cada job)',
  'GET /api/images/search':
    'proxy do Openverse; `tests/integration/audit-s13-image-url.test.ts` e `images` com cache em memória — Fase 5 troca o cache e escreve o teste HTTP',
  'POST /api/erros-do-cliente':
    'coberto por `tests/integration/erros-do-cliente.test.ts` (quota em memória por processo, item da Fase 5)',
  'GET /api/admin/users/:id':
    'RBAC coberto por `rbac-admin-endpoints.test.ts`; o 403 de usuário comum está em auth-e-conta',
  'PATCH /api/admin/users/:id': 'idem',
  'PATCH /api/admin/users/:id/plan': 'idem',
  'POST /api/admin/armazenamento/reconciliar': 'idem',
  'GET /api/admin/erros': 'idem',
  'GET /api/admin/resumo': 'idem',
  'GET /api/admin/billing/pendentes': 'idem',
  'POST /api/admin/billing/reprocessar/:id': 'idem',
  'GET /api/sessions/:id/capa':
    'capa embutida (data: URI); coberto por `f11-03-capa-mime.test.ts` e `capa-teto.test.ts`',
  'POST /api/sessions/:id/audio':
    'upload binário de áudio (120 MB); coberto por `delete-sessao-audio.test.ts` e `cota-armazenamento.test.ts`',
  'POST /api/sessions/utterances/relabel': 'reetiquetagem em lote; coberto por `tests/integration/sessions-*`',
}

const PREFIXOS = {
  /*
   * `server/http/app.ts` ENTROU NA LISTA na Fase 5, e o motivo e um furo medido.
   *
   * A lista so conhecia `server/routes/*.ts` e `server/audio/loopback.ts`. Rota registrada DIRETO
   * no app — `app.get('/api/health', ...)`, e agora `/api/ready` e `/metrics` — era invisivel ao
   * portao: ele contava 85 rotas e passava, com tres delas fora do censo. `/api/health` so nao
   * sumia porque estava empurrada a mao no fim de `rotasDoServidor()`, o que e a mesma coisa que
   * nao ter portao para ela. O prefixo e vazio porque em `app.ts` o caminho ja e absoluto.
   */
  'server/http/app.ts': '',
  'server/routes/ai.ts': '/api/ai',
  'server/routes/sessions.ts': '/api/sessions',
  'server/routes/import.ts': '/api/import',
  'server/routes/vocab.ts': '/api/vocab',
  'server/routes/anki.ts': '/api/anki',
  'server/routes/metrics.ts': '/api/metrics',
  'server/routes/exercises.ts': '/api/exercises',
  'server/routes/settings.ts': '/api/settings',
  'server/routes/images.ts': '/api/images',
  'server/routes/me.ts': '/api/me',
  'server/routes/admin.ts': '/api/admin',
  'server/routes/erros.ts': '/api/erros-do-cliente',
  'server/routes/rank.ts': '/api/rank',
  'server/routes/health.ts': '/api/health',
  'server/routes/ops.ts': '/api/ops',
  'server/audio/loopback.ts': '/api/audio',
  /* O tutor (antes `server/routes/gemini.ts`) nunca esteve nesta lista — era invisivel ao portao.
     Entrou na Fase 2 do lancamento, quando virou `tutor.ts`. */
  'server/routes/tutor.ts': '/api/tutor',
  /* A recompensa do anúncio premiado (spec `anuncios-no-gratis`). */
  'server/routes/anuncios.ts': '/api/anuncios',
  /* As anotações do leitor (L2 de Livros & Leitura). */
  'server/routes/leitura.ts': '/api/leitura',
  /* A validação de saque do Asaas (o estorno autorizado pelo Frasy). */
  'server/routes/saqueDoAsaas.ts': '/api/billing/saque/asaas',
}

function rotasDoServidor() {
  const rotas = []
  for (const [arquivo, prefixo] of Object.entries(PREFIXOS)) {
    const fonte = readFileSync(arquivo, 'utf8')
    for (const m of fonte.matchAll(/\b\w+\.(get|post|patch|put|delete)\(\s*['"]([^'"]+)['"]/g)) {
      const caminho = (prefixo + (m[2] === '/' ? '' : m[2])).replace(/\/+$/, '') || prefixo
      rotas.push({ metodo: m[1].toUpperCase(), caminho, arquivo })
    }
  }
  // billing tem dois routers no mesmo arquivo: o de usuário e o webhook (POST '/')
  const billing = readFileSync('server/routes/billing.ts', 'utf8')
  for (const m of billing.matchAll(/\b(\w+)\.(get|post|patch|put|delete)\(\s*['"]([^'"]+)['"]/g)) {
    const webhook = m[1] === 'asaasWebhookRouter' || (m[3] === '/' && m[2] === 'post')
    const prefixo = webhook ? '/api/billing/webhook/asaas' : '/api/billing'
    const caminho = (prefixo + (m[3] === '/' ? '' : m[3])).replace(/\/+$/, '')
    rotas.push({ metodo: m[2].toUpperCase(), caminho, arquivo: 'server/routes/billing.ts' })
  }
  rotas.push({ metodo: 'GET', caminho: '/api/health', arquivo: 'server.ts' })
  const vistos = new Set()
  return rotas.filter((r) => {
    const k = `${r.metodo} ${r.caminho}`
    if (vistos.has(k)) return false
    vistos.add(k)
    return true
  })
}

/** Chamadas nos testes: `s.get('/api/x')`, `s.post(`/api/x/${id}`)`, `chamar('DELETE', '/api/x')`. */
function chamadasDosTestes() {
  const dir = 'tests/caracterizacao'
  const chamadas = []
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.test.ts'))) {
    const fonte = readFileSync(join(dir, f), 'utf8')
    for (const m of fonte.matchAll(/\.(get|post|put|patch|del)\(\s*[`'"](\/api\/[^`'"?]*)/g)) {
      chamadas.push({ metodo: m[1] === 'del' ? 'DELETE' : m[1].toUpperCase(), caminho: m[2], teste: f })
    }
    for (const m of fonte.matchAll(/chamar\(\s*['"](GET|POST|PUT|PATCH|DELETE)['"]\s*,\s*[`'"](\/api\/[^`'"?]*)/g)) {
      chamadas.push({ metodo: m[1], caminho: m[2], teste: f })
    }
  }
  return chamadas
}

function casa(padrao, chamada) {
  const a = padrao.split('/').filter(Boolean)
  const b = chamada.split('/').filter(Boolean)
  if (a.length !== b.length) return false
  return a.every((seg, i) => seg.startsWith(':') || seg === b[i] || /^\$\{/.test(b[i]))
}

const rotas = rotasDoServidor()
const chamadas = chamadasDosTestes()
const tabela = rotas.map((r) => {
  const testes = [
    ...new Set(chamadas.filter((c) => c.metodo === r.metodo && casa(r.caminho, c.caminho)).map((c) => c.teste)),
  ]
  const chave = `${r.metodo} ${r.caminho}`
  return { ...r, chave, testes, motivo: SEM_CARACTERIZACAO[chave] }
})

if (process.argv.includes('--tabela')) {
  console.log('| rota | testes de caracterização | motivo para não ter |\n|---|---|---|')
  for (const l of tabela) console.log(`| ${l.chave} | ${l.testes.join(', ') || '—'} | ${l.motivo ?? ''} |`)
}
const sobrando = tabela.filter((l) => l.testes.length === 0 && !l.motivo)
const justificadasComTeste = tabela.filter((l) => l.testes.length > 0 && l.motivo)
console.log(
  `\nrotas: ${rotas.length} · com teste: ${tabela.filter((l) => l.testes.length).length} · justificadas: ${tabela.filter((l) => !l.testes.length && l.motivo).length} · sobrando: ${sobrando.length}`,
)
for (const l of sobrando) console.log(`  SEM TESTE  ${l.chave}  (${l.arquivo})`)
for (const l of justificadasComTeste)
  console.log(`  aviso: ${l.chave} tem teste E justificativa — remova a justificativa`)
process.exit(sobrando.length ? 1 : 0)

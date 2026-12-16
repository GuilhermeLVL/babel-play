/**
 * Rate-limit POR TENANT e COMPARTILHADO entre réplicas (auditoria P1-2 e P1-3).
 *
 * O default do `express-rate-limit` tem dois problemas para um SaaS multi-tenant:
 *
 *  P1-2 — `keyGenerator` por IP. Atrás de proxy reverso todo tráfego chega com o mesmo IP,
 *         então os tenants dividem um contador só: medido, um usuário que dispara 70 chamadas
 *         faz OUTRO, que não consumiu nada, receber 429. É DoS cross-tenant trivial.
 *
 *  P1-3 — `MemoryStore` vive no heap do processo. Medido: a réplica 1 limitava e a MESMA
 *         sonda do MESMO usuário passava na réplica 2 — teto efetivo = 60/min × nº de réplicas.
 *
 * A contagem vai para `usage_counters` (metric='ratelimit'), reaproveitando o
 * `unique(user_id, metric, window)` que já existe — sem tabela nem migração nova. A `window`
 * é o balde de tempo; `incrementAndGet` conta e lê numa instrução só.
 */
import type { Request } from 'express'
import { ipKeyGenerator } from 'express-rate-limit'

import { usageCountersRepo } from '../db/repositories/usageCounters'
import { asUserId } from './authContext'
import { emSegundoPlano } from './runtime'

/**
 * UMA METRICA POR LIMITADOR, e nao uma so para todos (auditoria de 2026-09-07, achado A27).
 *
 * Os dois limitadores do `server.ts` criavam stores com a MESMA metrica, a mesma chave e a mesma
 * janela: o contador era um so. Na pratica o teto de escrita (120/min) e o de rotas caras (60/min)
 * se canibalizavam — 60 salvamentos de transcricao esgotavam a cota de IA da pessoa, e o limite
 * anunciado no cabecalho `RateLimit-*` nao correspondia a nenhum dos dois.
 *
 * Metricas distintas separam os baldes. `METRIC_RATELIMIT` continua exportada como o PREFIXO, para
 * a poda e os testes falarem da familia inteira.
 */
export const METRIC_RATELIMIT = 'ratelimit'
export const METRIC_RATELIMIT_CARO = 'ratelimit:caro'
export const METRIC_RATELIMIT_ESCRITA = 'ratelimit:escrita'
/* O balde das falhas de autenticacao. Separado dos outros pelo mesmo motivo do A27: um balde
   compartilhado faria o teto de uma coisa consumir o teto de outra, e aqui a chave nem e a mesma
   (o IP, porque numa falha de auth nao existe usuario resolvido). */
export const METRIC_RATELIMIT_AUTH = 'ratelimit:auth'
/**
 * O balde do relatório de erro do navegador (`server/routes/erros.ts`), separado pelo mesmo A27.
 *
 * Ele era um `Map` no heap do processo — o padrão que o P1-3 acima já tinha corrigido nos outros
 * limitadores e que sobreviveu aqui. Com N processos, o teto de 10 por minuto valia 10 × N: em
 * `CLUSTER_WORKERS=3`, um cliente em laço de erro entrega 30 relatórios por minuto ao diário, que
 * é exatamente a avalanche que o teto existe para conter.
 */
export const METRIC_RATELIMIT_ERROS = 'ratelimit:erros'
/**
 * O balde da telemetria anônima de captura (`POST /api/metricas/captura`). Próprio pelo mesmo A27:
 * um cliente mandando lotes em laço não pode gastar a cota de escrita (nem a de erro) de ninguém.
 */
export const METRIC_RATELIMIT_TELEMETRIA = 'ratelimit:telemetria'
/**
 * O balde da leitura pública de flags (`GET /api/flags`, Fase 6b). Próprio pelo mesmo A27, e por IP
 * porque a rota fica antes do auth: o cliente lê ao abrir, ao focar a aba e a cada poucos minutos.
 */
export const METRIC_RATELIMIT_FLAGS = 'ratelimit:flags'
/**
 * O balde do contador anônimo de falhas do visitante (`POST /api/erros-do-cliente/falha`). Próprio pelo A27, e
 * por uma chave DERIVADA do IP (HMAC com o `SECRET_KEY`, `server/routes/erros.ts`): o IP nunca vai ao banco.
 */
export const METRIC_RATELIMIT_FALHAS = 'ratelimit:falhas'
/**
 * O balde do LOTE da importação do Anki (`POST /api/anki/imports/:id/notas`, Fase 3 da migração).
 * Próprio pelo mesmo A27: os lotes ficam fora do `writeLimiter` (100 lotes de um import cortariam a
 * escrita da pessoa), mas não ficam sem teto.
 */
export const METRIC_RATELIMIT_LOTE_ANKI = 'ratelimit:lote-anki'
/**
 * O balde do REMAPEAR do Anki (`POST /api/anki/decks/:id/remapear`): cada chamada relê e reescreve o baralho inteiro
 * (até 50.000 notas), então o teto é bem menor que o da escrita comum. Próprio pelo mesmo A27.
 */
export const METRIC_RATELIMIT_REMAPEAR_ANKI = 'ratelimit:remapear-anki'
/* Auditoria de segurança 2026-09-26 (`server/lib/limitesDeLeitura.ts`): a exportação da conta lê
   as 17 tabelas do titular em memória, e a busca de imagens faz uma chamada de SAÍDA por pedido.
   Baldes próprios, no banco, pelo mesmo motivo do A27. */
export const METRIC_RATELIMIT_EXPORTAR = 'ratelimit:exportar'
export const METRIC_RATELIMIT_IMAGENS = 'ratelimit:imagens'
/** O balde do feedback de IA (`POST /api/ai/feedback`, Fase B da IA paga): próprio pelo mesmo A27. */
export const METRIC_RATELIMIT_FEEDBACK = 'ratelimit:feedback'
/**
 * O balde do ASSISTENTE AO VIVO (`POST /api/ai/assistente/*`): próprio pelo mesmo A27 — as glosas automáticas
 * acompanham a legenda, e dividir o balde caro com a tradução de cada fala cortaria a legenda.
 */
export const METRIC_RATELIMIT_ASSISTENTE = 'ratelimit:assistente'

/**
 * A chave do balde: o TENANT, não o IP. Cai no IP só onde não há usuário resolvido
 * (rota fora do authMiddleware) — `ipKeyGenerator` normaliza IPv6 por prefixo /64.
 */
export function chaveDoRequest(req: Request): string {
  const userId = (req as Request & { userId?: string }).userId
  if (userId) return `u:${userId}`
  return `ip:${ipKeyGenerator(req.ip ?? '')}`
}

interface StoreOptions {
  windowMs: number
}

/**
 * Store do express-rate-limit sobre o banco. `localKeys: false` avisa a lib que o contador
 * NÃO é local ao processo — é o que desliga o aviso de dupla contagem e documenta a intenção.
 */
export function createDbRateLimitStore(metric: string = METRIC_RATELIMIT) {
  let windowMs = 60_000
  let podarEm = 0

  /** Id do balde de tempo. Prefixo `rl:` para não colidir com as janelas 'YYYY-MM' da quota. */
  const balde = (t = Date.now()) => `rl:${Math.floor(t / windowMs)}`

  /** Poda baldes vencidos de vez em quando — sem isto a tabela cresceria sem teto. */
  async function podarSePreciso(): Promise<void> {
    const agora = Date.now()
    if (agora < podarEm) return
    podarEm = agora + 5 * windowMs
    // Mantém o balde atual e o anterior; apaga o resto.
    try {
      await usageCountersRepo.prune(metric, balde(agora - windowMs))
    } catch {
      /* poda é best-effort */
    }
  }

  return {
    localKeys: false,
    /* Prefixo por balde: o `singleCount` da lib compara `prefix + chave` entre os limitadores da mesma requisição, e dois
       baldes DISTINTOS com a mesma chave (o writeLimiter e o do remapear do Anki) não são dupla contagem. */
    prefix: `${metric}:`,

    init(opts: StoreOptions) {
      if (opts?.windowMs) windowMs = opts.windowMs
    },

    async increment(key: string) {
      const w = balde()
      const totalHits = await usageCountersRepo.incrementAndGet(asUserId(key), metric, w)
      /* No Worker a poda solta morreria com o fim da requisição: `emSegundoPlano` a entrega ao `waitUntil`. */
      emSegundoPlano(podarSePreciso())
      // Fim do balde atual = início do próximo.
      const resetTime = new Date((Math.floor(Date.now() / windowMs) + 1) * windowMs)
      return { totalHits, resetTime }
    },

    async decrement(key: string) {
      // Só faz sentido dentro do balde corrente; `refund` já tem piso em zero.
      await usageCountersRepo.refund(asUserId(key), metric, balde())
    },

    async resetKey(key: string) {
      await usageCountersRepo.reset(asUserId(key), metric, balde())
    },
  }
}

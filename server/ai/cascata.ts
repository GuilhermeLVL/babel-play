/**
 * PERCORRER A CASCATA DE NUVEM — primário, depois reserva — com o disjuntor na frente de cada perna.
 *
 * O laço morava inteiro dentro do `mtProxy.ts`. Quando o tutor trocou o Gemini pela mesma cascata
 * Groq → OpenRouter (Fase 2 do lançamento), copiar o laço seria repetir o defeito que o
 * `llmClient.ts` já documenta: uma correção num lugar e o defeito continuando no outro. O que
 * difere entre os dois chamadores — o prefixo do evento de log e a rota — entra por parâmetro.
 */
import { contarAdmissaoRecusada, contarTokensDeEntrada, observarChamadaDeProvedor } from '../http/metricas'
import { avisarCreditoEsgotado } from '../lib/creditoDeIa'
import { log } from '../lib/logger'
import { custoDeLlm } from '../lib/orcamentoDeIa'
import {
  admitirNoBalde,
  ocuparVaga,
  type PlanoDeAdmissao,
  type Recusa,
  recusaEmCacheDeTodas,
  registrarLimiteNaAdmissao,
  type TicketDeBalde,
} from './admissao'
import { clienteDesistiu } from './cancelamento'
import { chaveDoProvedor, disjuntorPermite, registrarFalha, registrarSucesso } from './disjuntor'
import {
  chamarChat,
  chamarChatEmFluxo,
  parametrosDoProvedor,
  type PedidoDeChat,
  type RespostaDoFluxo,
} from './llmClient'
import { ehModeloDeRaciocinio } from './parametrosDoProvedor'
import type { Provedor } from './provedores'
import { nomeDoProvedor, type RastroDeIa, registrarLimiteDoProvedor, statusDaTentativa } from './telemetriaDeIa'

/**
 * O esforço de raciocínio que `parametrosDoProvedor` pediu — metadado da geração, nunca decisão. `none` = o
 * raciocínio foi DESLIGADO no pedido (`reasoning: { enabled: false }`, o DeepSeek da explicação).
 */
function esforcoPedido(base: string, model: string): string | undefined {
  const p = parametrosDoProvedor(base, model) as {
    reasoning_effort?: string
    reasoning?: { effort?: string; enabled?: boolean }
  }
  if (p.reasoning?.enabled === false) return 'none'
  return p.reasoning_effort ?? p.reasoning?.effort
}

interface EntregaDaCascata {
  texto: string
  tokensEntrada: number
  tokensSaida: number
  rotulo: string
  model: string
  /** O fornecedor que DE FATO respondeu — com o primário em 429, é o da reserva (B2). */
  fornecedor: string
  /**
   * O custo desta entrega, calculado UMA vez sobre a perna que respondeu (preço de
   * `fornecedor:modelo`, tokens do cache pelo preço de cache). É o MESMO número da métrica e do
   * Langfuse; o chamador o soma ao orçamento em vez de recalcular com o modelo planejado.
   */
  custoUsd: number
}

interface ResultadoDaCascata {
  entregue: EntregaDaCascata | null
  /** Causa da última perna que falhou — vai para o LOG, nunca para o cliente. */
  ultimaFalha: string
  /**
   * TODAS as pernas chamadas responderam 429 (Fase 4): é limite de taxa, não defeito. Leva a espera
   * que a admissão fixou (a menor entre as pernas), para o chamador responder 429 `nuvem_ocupada`
   * com `Retry-After` em vez de 502. Ausente quando alguma perna falhou por outro motivo.
   */
  limitadoPeloProvedor?: { retryAfterS: number }
  /** Quem pediu desistiu no meio (`cancelamento.ts`): a cascata parou, e não há a quem responder. */
  cancelado?: boolean
  /**
   * EM FLUXO: a perna falhou (ou quem pediu desistiu) DEPOIS do compromisso — o primeiro byte já tinha saído. A
   * cascata parou ali (não há reserva depois do primeiro byte), e o que a perna já gerou foi cobrado: os tokens
   * (do provedor, ou estimados pelo texto quando o fluxo caiu antes do uso) e o custo, para o chamador acertar a cota.
   */
  parcial?: { tokensEntrada: number; tokensSaida: number; custoUsd: number; rotulo: string; model: string }
  /**
   * EM FLUXO, quem pediu desistiu ANTES do primeiro byte: a pessoa não paga, mas o provedor cobrou o que leu e escreveu.
   * A estimativa (US$) vai só ao orçamento global (`registrarGastoDeIa`), para o portão ver o gasto real.
   */
  gastoDescartadoUsd?: number
}

/**
 * A ADMISSÃO DE UMA CHAMADA DE LLM (ADR 0007): a vaga em voo do usuário e o pedido no balde da
 * PRIMEIRA perna da cascata que tem saldo para o plano dele. Perna sem saldo é pulada como perna em
 * disjuntor — a reserva, quando existe, atende. As pernas seguintes são admitidas no balde delas na
 * hora de serem chamadas (`percorrerCascata`).
 */
export interface AdmissaoDaCascata {
  plano: PlanoDeAdmissao
  tokens: number
  /** Índice da perna admitida já na entrada. */
  indice: number
  ticket: TicketDeBalde
  liberar: () => Promise<void>
  /** A cascata chegou a rodar? Se não, o pedido volta ao balde em `encerrarAdmissao`. */
  usada: boolean
}

/**
 * O BALDE DE UMA PERNA (B4): o fornecedor e o modelo, e os limites que o registro declarou para ela
 * — da conta no provedor (`limitesDaConta`: um balde só para os modelos dele) ou do modelo. Sem
 * limites declarados (o legado), as `IA_ADMISSAO_*` de sempre.
 */
export function alvoDaPerna(prov: Provedor): {
  provedor: string
  modelo: string
  limites?: Provedor['limites']
  compartilhado?: boolean
} {
  return {
    provedor: nomeDoProvedor(prov.base),
    modelo: prov.model,
    ...(prov.limites ? { limites: prov.limites, compartilhado: prov.limitesDaConta === true } : {}),
  }
}

export async function admitirCascata(
  provedores: Provedor[],
  p: { userId: string; plano: PlanoDeAdmissao; tokens: number },
): Promise<{ ok: true; admissao: AdmissaoDaCascata } | { ok: false; recusa: Recusa }> {
  /* A rajada contra baldes já recusados nesta instância não vai ao banco — nem para a vaga em voo. */
  const doCache = recusaEmCacheDeTodas('llm', provedores.map(alvoDaPerna), p.plano)
  if (doCache) {
    contarAdmissaoRecusada(doCache.motivo, p.plano)
    return { ok: false, recusa: doCache }
  }
  const liberar = await ocuparVaga(p.userId, 'llm')
  if (!liberar) {
    contarAdmissaoRecusada('em_voo', p.plano)
    return { ok: false, recusa: { motivo: 'em_voo', retryAfterS: 1 } }
  }
  let recusa: Recusa | null = null
  for (let i = 0; i < provedores.length; i++) {
    const prov = provedores[i]
    const r = await admitirNoBalde({
      tipo: 'llm',
      ...alvoDaPerna(prov),
      plano: p.plano,
      tokens: p.tokens,
      silenciosa: true,
    }).catch(async (erro: unknown) => {
      await liberar()
      throw erro
    })
    if (r.ok === true) {
      return {
        ok: true,
        admissao: { plano: p.plano, tokens: p.tokens, indice: i, ticket: r.ticket, liberar, usada: false },
      }
    }
    // A espera que vale é a MENOR: a primeira perna que voltar atende.
    if (!recusa || r.recusa.retryAfterS < recusa.retryAfterS) recusa = r.recusa
  }
  await liberar()
  const final = recusa ?? { motivo: 'minuto' as const, retryAfterS: 1 }
  contarAdmissaoRecusada(final.motivo, p.plano)
  return { ok: false, recusa: final }
}

/**
 * Fecha a admissão: solta a vaga e, se a cascata nem rodou, devolve o pedido ao balde. Idempotente.
 * A vaga sai mesmo que a devolução falhe (chame num `finally`).
 */
export async function encerrarAdmissao(a: AdmissaoDaCascata | null | undefined): Promise<void> {
  if (!a) return
  const devolver = !a.usada
  a.usada = true
  try {
    if (devolver) await a.ticket.devolver()
  } finally {
    await a.liberar()
  }
}

/**
 * O `max_tokens` DE UMA PERNA: o do pedido, e — com a saída econômica da política de custo (B4) — 75%
 * dele, SÓ se o modelo não raciocina. Num gpt-oss o pensamento sai do mesmo teto, e cortá-lo
 * devolveria a resposta vazia (`chamarChat`); o corte vale para o modelo que só escreve a resposta.
 */
function maxTokensDaPerna(
  maxTokens: number | undefined,
  modelo: string,
  fator: number | undefined,
): number | undefined {
  if (maxTokens === undefined || fator === undefined || !(fator > 0 && fator < 1)) return maxTokens
  if (ehModeloDeRaciocinio(modelo)) return maxTokens
  return Math.max(1, Math.floor(maxTokens * fator))
}

export async function percorrerCascata(
  provedores: Provedor[],
  pedido: Omit<PedidoDeChat, 'base' | 'apiKey' | 'model'>,
  /** `funcao` rotula a métrica do provedor (`traducao`, `tutor`, `corretor`) — valor fixo do código. */
  contexto: {
    evento: string
    route: string
    requestId?: string
    funcao?: string
    rastro?: RastroDeIa
    /** A admissão aberta por `admitirCascata`. Ausente = sem admissão (chamador que não gasta a conta do app). */
    admissao?: AdmissaoDaCascata
    /**
     * A saída econômica da política de custo (B4, `politicaDeCusto.ts`): multiplica o `max_tokens`
     * das pernas SEM raciocínio. Ausente ou 1 = o teto inteiro.
     */
    fatorDeSaida?: number
    /**
     * O relógio PRÓPRIO da primeira perna da lista (a explicação: 8 s no DeepSeek, p95 medido de 3 s). As outras
     * seguem com o `timeoutMs` do pedido. Ausente = todas com o `timeoutMs`.
     */
    timeoutDaPrimeiraPernaMs?: number
    /**
     * O PRAZO DA CASCATA INTEIRA, em ms desde a entrada: cada perna recebe o menor entre o relógio dela e o que
     * sobra, e esgotado o prazo nenhuma perna a mais é chamada. Sem ele, o pior caso é a soma dos relógios.
     */
    prazoTotalMs?: number
    /**
     * EM FLUXO (o "Como respondo?"): cada perna é chamada com `stream: true` (`chamarChatEmFluxo`), e esta fábrica dá,
     * para a perna (pelo modelo dela), quem lê o texto acumulado e diz quando a resposta foi COMPROMETIDA. Antes do
     * compromisso, a cascata é a de sempre; depois, a falha da perna encerra a cascata (`parcial`). O relógio depois
     * do compromisso é o `prazoTotalMs`.
     */
    emFluxo?: (modelo: string) => (acumulado: string, restanteMs: number) => boolean
  },
): Promise<ResultadoDaCascata> {
  const rastro = contexto.rastro
  const adm = contexto.admissao
  if (adm) adm.usada = true
  let ultimaFalha = 'sem provedor'
  /* Pernas CHAMADAS e quantas delas foram 429; `esperaDoLimite` é a menor espera fixada. */
  let chamadas = 0
  let limitadas = 0
  let esperaDoLimite = Infinity
  const prazoFinal = contexto.prazoTotalMs !== undefined ? Date.now() + contexto.prazoTotalMs : Infinity
  for (let i = 0; i < provedores.length; i++) {
    const prov = provedores[i]
    /* QUEM PEDIU DESISTIU: nenhuma perna a mais é chamada. Se nenhuma foi, o pedido volta ao balde. */
    if (clienteDesistiu(pedido.sinal)) {
      if (adm && chamadas === 0) await adm.ticket.devolver()
      return { entregue: null, ultimaFalha: 'cancelado por quem pediu', cancelado: true }
    }
    /* O PRAZO TOTAL ESGOTADO: ninguém mais é chamado — a pessoa já esperou o que a função promete. Se nenhuma
       perna foi chamada, o pedido volta ao balde, como no cancelamento. */
    const restante = prazoFinal - Date.now()
    if (restante <= 0) {
      if (adm && chamadas === 0) await adm.ticket.devolver()
      ultimaFalha = `prazo total de ${contexto.prazoTotalMs} ms esgotado (${ultimaFalha})`
      break
    }
    const relogioDaPerna =
      i === 0 && contexto.timeoutDaPrimeiraPernaMs !== undefined ? contexto.timeoutDaPrimeiraPernaMs : pedido.timeoutMs
    const timeoutMs = Number.isFinite(restante) ? Math.min(relogioDaPerna ?? restante, restante) : relogioDaPerna
    /* A ADMISSÃO DA PERNA (ADR 0007). Antes da perna admitida na entrada: estava sem saldo, pula.
       A admitida: já tem o pedido. Depois dela (a reserva, quando o primário falhou): pede ao
       balde DELA agora — sem saldo, pula sem abrir socket. */
    let ticket: TicketDeBalde | null = null
    if (adm) {
      if (i < adm.indice) {
        ultimaFalha = `sem saldo na admissão para ${prov.rotulo} (${prov.model})`
        continue
      }
      if (i === adm.indice) ticket = adm.ticket
      else {
        const r = await admitirNoBalde({ tipo: 'llm', ...alvoDaPerna(prov), plano: adm.plano, tokens: adm.tokens })
        if (r.ok === false) {
          ultimaFalha = `sem saldo na admissão para ${prov.rotulo} (${prov.model})`
          continue
        }
        ticket = r.ticket
      }
    }
    /* O DISJUNTOR ANTES DA CHAMADA (Fase 5): com o primário fora do ar, cada pedido pagava o
       timeout dele antes de chegar à reserva. Aberto, a perna é pulada sem abrir socket. */
    const chave = chaveDoProvedor(prov)
    if (!disjuntorPermite(chave)) {
      await ticket?.devolver() // o provedor não foi chamado: o pedido volta ao balde
      ultimaFalha = `disjuntor aberto para ${prov.rotulo} (${prov.model})`
      log('warn', {
        event: `${contexto.evento}_provedor_em_disjuntor`,
        route: contexto.route,
        provider: prov.rotulo,
        error: ultimaFalha,
        requestId: contexto.requestId,
      })
      /* A perna PULADA também é geração (latência zero, status `disjuntor`): sem ela o painel
         mostraria a reserva servindo sem dizer por quê. */
      const agora = Date.now()
      rastro?.tentativa({
        inicio: agora,
        fim: agora,
        provedor: nomeDoProvedor(prov.base),
        modelo: prov.model,
        status: 'disjuntor',
        metadados: { rotulo: prov.rotulo },
      })
      continue
    }
    const inicio = Date.now()
    const pedidoDaPerna = {
      ...pedido,
      ...(timeoutMs !== undefined ? { timeoutMs } : {}),
      maxTokens: maxTokensDaPerna(pedido.maxTokens, prov.model, contexto.fatorDeSaida),
      base: prov.base,
      apiKey: prov.apiKey,
      model: prov.model,
      roteamento: prov.roteamento,
    }
    const r: RespostaDoFluxo = contexto.emFluxo
      ? await chamarChatEmFluxo(pedidoDaPerna, {
          aoTexto: contexto.emFluxo(prov.model),
          /* Sem prazo total, o da perna (`chamarChatEmFluxo`) — nunca "agora". */
          ...(Number.isFinite(prazoFinal) ? { prazoFinal } : {}),
        })
      : await chamarChat(pedidoDaPerna)
    const fim = Date.now()
    const provedor = nomeDoProvedor(prov.base)
    const fornecedor = prov.fornecedor ?? provedor
    /* O CUSTO DA PERNA (B2 da Fase B): preço de `fornecedor:modelo` — o declarado no registro, se
       houver —, com os tokens do cache de prompt pelo preço de cache. Calculado aqui, uma vez, e usado
       no rastro, na métrica e no orçamento: os três nunca discordam. Perna que falhou não custa — salvo a do fluxo
       que falhou DEPOIS do primeiro byte: o que ela já gerou foi cobrado. */
    const gerou = r.ok || r.comprometido === true
    const custoUsd = gerou
      ? custoDeLlm(prov.model, r.tokensEntrada ?? 0, r.tokensSaida ?? 0, {
          fornecedor,
          preco: prov.preco,
          emCache: r.tokensEmCache ?? 0,
        })
      : undefined
    chamadas += 1
    if (r.status === 429) {
      registrarLimiteDoProvedor(provedor, prov.model)
      /* O 429 do provedor fecha o balde até o `Retry-After` dele: a próxima fala nem tenta. */
      const espera = await registrarLimiteNaAdmissao(
        'llm',
        provedor,
        prov.model,
        r.retryAfterS,
        Date.now(),
        alvoDaPerna(prov),
      )
      limitadas += 1
      esperaDoLimite = Math.min(esperaDoLimite, espera)
    }
    /* Os tokens do dia saem da estimativa para o REAL; perna que falhou não gerou tokens. */
    await ticket?.acertarTokens(gerou ? (r.tokensEntrada ?? 0) + (r.tokensSaida ?? 0) : 0)
    /* UMA GERAÇÃO POR PERNA, inclusive a que falhou — é assim que o fallback aparece no painel. O
       custo é o `custoUsd` acima, o mesmo do orçamento e da métrica. O texto só entra quando o
       rastro permite (dev, `LANGFUSE_CONTEUDO=1`); em produção nem é montado. */
    rastro?.tentativa({
      inicio,
      fim,
      provedor,
      modelo: prov.model,
      status: r.ok ? 'ok' : r.cancelado ? 'cancelado' : statusDaTentativa(r.status, r.causa),
      uso: gerou
        ? { input: r.tokensEntrada ?? 0, output: r.tokensSaida ?? 0, cached_input: r.tokensEmCache ?? 0 }
        : undefined,
      custoUsd,
      metadados: {
        rotulo: prov.rotulo,
        esforco: esforcoPedido(prov.base, prov.model),
        statusHttp: r.status,
        /* A perna pediu saída estruturada e nenhum endpoint a aceitou: a resposta veio sem o esquema. */
        semEsquema: r.semEsquema,
      },
      ...(rastro?.conteudoPermitido
        ? { entrada: JSON.stringify(pedido.messages), saida: r.texto ?? r.causa ?? '' }
        : {}),
    })
    /* A latência de CADA perna, inclusive a que falhou: um primário que demora 12 s para cair é
       exatamente o que a p95 da tradução precisa mostrar. Custo só de quem entregou. Fornecedor e
       modelo como rótulos desde o B2 — lista fechada, vinda do registro (`server/http/metricas.ts`). */
    observarChamadaDeProvedor({
      provedor: prov.rotulo,
      funcao: contexto.funcao ?? contexto.evento,
      ms: fim - inicio,
      custoUsd,
      fornecedor,
      modelo: prov.model,
    })
    if (r.ok) {
      registrarSucesso(chave)
      contarTokensDeEntrada(contexto.funcao ?? contexto.evento, prov.model, r.tokensEntrada ?? 0, r.tokensEmCache ?? 0)
      return {
        entregue: {
          texto: r.texto ?? '',
          tokensEntrada: r.tokensEntrada ?? 0,
          tokensSaida: r.tokensSaida ?? 0,
          rotulo: prov.rotulo,
          model: prov.model,
          fornecedor,
          custoUsd: custoUsd ?? 0,
        },
        ultimaFalha: '',
      }
    }
    /* O que a perna do fluxo já gerou antes de cair (ou de quem pediu desistir): cobrado, e sem reserva depois. */
    const parcial = r.comprometido
      ? {
          tokensEntrada: r.tokensEntrada ?? 0,
          tokensSaida: r.tokensSaida ?? 0,
          custoUsd: custoUsd ?? 0,
          rotulo: prov.rotulo,
          model: prov.model,
        }
      : undefined
    /* Abortada porque quem pediu desistiu: não é falha do provedor (o disjuntor não conta) e a
       reserva não é tentada. */
    if (r.cancelado) {
      const gastoDescartadoUsd =
        !parcial && r.descartado
          ? custoDeLlm(prov.model, r.descartado.tokensEntrada, r.descartado.tokensSaida, {
              fornecedor,
              preco: prov.preco,
            })
          : undefined
      return {
        entregue: null,
        ultimaFalha: r.causa ?? 'cancelado por quem pediu',
        cancelado: true,
        ...(parcial ? { parcial } : {}),
        ...(gastoDescartadoUsd ? { gastoDescartadoUsd } : {}),
      }
    }
    registrarFalha(chave, r.status)
    ultimaFalha = r.causa ?? 'falha sem causa declarada'
    if (parcial) {
      log('warn', {
        event: `${contexto.evento}_fluxo_interrompido`,
        route: contexto.route,
        provider: prov.rotulo,
        status: r.status,
        error: ultimaFalha.slice(0, 120),
        requestId: contexto.requestId,
      })
      return { entregue: null, ultimaFalha, parcial }
    }
    /* Todo tipo de falha do primário tenta a reserva — inclusive 4xx: chave revogada ou modelo
       aposentado são exatamente os casos em que a reserva salva o assinante. */
    avisarCreditoEsgotado(prov.rotulo, r.status)
    log('warn', {
      event: `${contexto.evento}_provedor_falhou`,
      route: contexto.route,
      provider: prov.rotulo,
      status: r.status,
      error: ultimaFalha.slice(0, 120),
      requestId: contexto.requestId,
    })
  }
  return {
    entregue: null,
    ultimaFalha,
    ...(chamadas > 0 && limitadas === chamadas ? { limitadoPeloProvedor: { retryAfterS: esperaDoLimite } } : {}),
  }
}

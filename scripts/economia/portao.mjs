#!/usr/bin/env node
/**
 * O PORTÃO DA FASE 0 DA ECONOMIA DE USO (openspec `economia-de-uso`, tarefas 1.3 e 1.5). Lê o agregado da medição (o JSON de
 * `GET /api/admin/medicao-de-uso`, já com os grupos de menos de 5 suprimidos), troca as premissas PESSIMISTAS do simulador pelo
 * que foi medido e roda o mesmo simulador do julgamento (`simular.mjs` com `candidatas/H.json`). Passa só se TUDO passa:
 *
 *   amostra       janela de pelo menos 28 dias, ou pelo menos 200 usuários ativos (`--mau`)
 *   aparelho      aparelho sem IA local que esgotou a franquia ≤ 10% (das pessoas-dia adultas com Ao vivo)
 *   nuance        custo medido por minuto ≤ R$ 0,0076          polimento  ≤ R$ 0,0129
 *   voz           custo medido por hora ≤ US$ 0,22
 *   lucro         lucro pessimista com 10 mil usuários ativos ≥ 0, com os números medidos
 *
 * Reprovado, o relatório lista as alavancas da D12 do `design.md`, na ordem. Nunca cortar a cota de quem já assina.
 *
 *   node scripts/economia/portao.mjs --agregado medicao.json [--mau 250] [--premissas extra.json] [--json]
 *   FRASY_ADMIN_TOKEN=… node scripts/economia/portao.mjs --de-api https://staging.exemplo [--bloco N]
 *
 * `--de-api` lê `GET <base>/api/admin/medicao-de-uso[?bloco=N]` (um bloco fixo de 28 dias já fechado; sem `--bloco`, o
 * último fechado) com o token de admin/support em `FRASY_ADMIN_TOKEN` (o token não é
 * impresso). `--premissas` aceita `{ "dau", "menores", "conv" }` medidos em outro lugar (os agregados que já existem); o que não
 * vier fica na premissa pessimista. Sai com 0 (passa), 1 (reprova) ou 2 (uso errado ou agregado ilegível).
 *
 * COMO O MEDIDO VIRA PREMISSA. O custo por minuto de um nível é o STT por minuto mais a tradução por minuto, com os
 * `TOKENS_POR_MINUTO` do simulador (150 mil por hora; o polimento usa 2,5×, a premissa conservadora dele). A voz por hora usa
 * `CARACTERES_POR_HORA` (~15 por segundo). Categoria sem nenhuma chamada medida fica na premissa pessimista e o relatório diz.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { carregar, premissasPadrao, simularCandidata, USD } from './simular.mjs'

const AQUI = path.dirname(fileURLToPath(import.meta.url))
export const CANDIDATA_PADRAO = path.join(AQUI, 'candidatas', 'H.json')

/** Os limites do portão (tarefa 1.5 do `tasks.md`). */
export const LIMITES = {
  diasMinimos: 28,
  mauMinimo: 200,
  fracaoFracoEsgotadoMax: 0.1,
  nuancePorMinutoMaxRs: 0.0076,
  polimentoPorMinutoMaxRs: 0.0129,
  vozPorHoraMaxUsd: 0.22,
  lucroPessimista10kMin: 0,
}

/** 150 mil tokens por hora de fala (a premissa do simulador). */
export const TOKENS_POR_MINUTO = 2_500
/** O polimento manda o bloco inteiro e o contexto: 2,5× os tokens (a premissa conservadora do simulador). */
export const FATOR_DO_POLIMENTO = 2.5
/** ~15 caracteres por segundo de fala lida. */
export const CARACTERES_POR_HORA = 54_000

export const ALAVANCAS_D12 = [
  'pool diário do alívio menor (FRACAO_DO_ALIVIO_NO_ORCAMENTO)',
  'franquia do aparelho fraco de 1 h para 45 min (FRANQUIA_DE_ALIVIO)',
  'preço do Família',
]

const DIA_MS = 86_400_000

function ehAgregado(a) {
  return (
    a &&
    typeof a === 'object' &&
    typeof a.de === 'string' &&
    typeof a.ate === 'string' &&
    a.resumo &&
    typeof a.resumo === 'object' &&
    a.gastoPorCategoria &&
    typeof a.gastoPorCategoria === 'object'
  )
}

const custoUsd = (g) => (g?.microUsd ?? 0) / 1_000_000

/**
 * O que foi medido, em R$ (ou US$, a voz). `null` = sem medida (a categoria não teve chamada). Custo por minuto do STT a partir
 * dos segundos faturados; tradução por token a partir dos tokens.
 */
export function medidasDoAgregado(agregado) {
  const g = agregado.gastoPorCategoria
  const sttMinUsd = g.stt?.unidades > 0 ? custoUsd(g.stt) / (g.stt.unidades / 60) : null
  const porToken = (cat) => (g[cat]?.unidades > 0 ? custoUsd(g[cat]) / g[cat].unidades : null)
  const porMinuto = (cat, fator = 1) => {
    const t = porToken(cat)
    if (t === null || sttMinUsd === null) return null
    return (sttMinUsd + t * TOKENS_POR_MINUTO * fator) * USD
  }
  const vozHUsd = g.voz?.unidades > 0 ? (custoUsd(g.voz) / g.voz.unidades) * CARACTERES_POR_HORA : null
  return {
    rapidaPorMinutoRs: porMinuto('rapida'),
    nuancePorMinutoRs: porMinuto('nuance'),
    polimentoPorMinutoRs: porMinuto('polimento', FATOR_DO_POLIMENTO),
    vozPorHoraUsd: vozHUsd,
    fracaoFracoEsgotado: agregado.resumo.fracaoSemIaLocalComFranquiaEsgotada ?? null,
  }
}

/** As premissas do simulador com o PESSIMISTA trocado pelo medido (e pelos `extras` que vierem). */
export function premissasMedidas(medidas, extras = {}) {
  const prem = premissasPadrao()
  const pess = prem.CUSTO_MIN.pessimista
  const usadas = {}
  for (const [nivel, chave] of [
    ['rapida', 'rapidaPorMinutoRs'],
    ['nuance', 'nuancePorMinutoRs'],
    ['polimento', 'polimentoPorMinutoRs'],
  ]) {
    if (medidas[chave] !== null) pess[nivel] = medidas[chave]
    usadas[`custo_${nivel}`] = medidas[chave] !== null ? 'medido' : 'premissa'
  }
  if (medidas.vozPorHoraUsd !== null) prem.VOZ_H.pessimista = medidas.vozPorHoraUsd * USD
  usadas.voz = medidas.vozPorHoraUsd !== null ? 'medido' : 'premissa'
  if (medidas.fracaoFracoEsgotado !== null) prem.CEN.pessimista.fraco_quem = medidas.fracaoFracoEsgotado
  usadas.aparelho_fraco = medidas.fracaoFracoEsgotado !== null ? 'medido' : 'premissa'
  for (const k of ['dau', 'menores', 'conv']) {
    if (typeof extras[k] === 'number' && Number.isFinite(extras[k])) {
      prem.CEN.pessimista[k] = extras[k]
      usadas[k] = 'medido'
    } else usadas[k] = 'premissa'
  }
  return { prem, usadas }
}

const diasDaJanela = (a) =>
  Math.round((Date.parse(`${a.ate}T00:00:00Z`) - Date.parse(`${a.de}T00:00:00Z`)) / DIA_MS) + 1

/**
 * O portão: `{ passa, checagens, medidas, premissas, simulacao, alavancas }`. Uma checagem sem medida (`valor: null`) REPROVA:
 * o portão não abre a fase seguinte no escuro.
 *
 * @param {any} agregado
 * @param {{ mau?: number | null, extras?: Record<string, number>, candidata?: string }} [opcoes]
 */
export function avaliarPortao(agregado, { mau = null, extras = {}, candidata = CANDIDATA_PADRAO } = {}) {
  if (!ehAgregado(agregado))
    throw new Error('agregado fora do contrato (esperado o JSON de GET /api/admin/medicao-de-uso)')
  const medidas = medidasDoAgregado(agregado)
  const { prem, usadas } = premissasMedidas(medidas, extras)
  const sim = simularCandidata(carregar(candidata), prem)
  const dias = diasDaJanela(agregado)
  const lucro = sim.cenarios.pessimista[1].lucro
  const checa = (nome, valor, limite, ok) => ({ nome, valor, limite, passa: valor !== null && ok })
  const checagens = [
    {
      nome: 'amostra',
      valor: { dias, mau },
      limite: { dias: LIMITES.diasMinimos, mau: LIMITES.mauMinimo },
      passa: dias >= LIMITES.diasMinimos || (mau ?? 0) >= LIMITES.mauMinimo,
    },
    checa(
      'aparelho_fraco_esgota_franquia',
      medidas.fracaoFracoEsgotado,
      LIMITES.fracaoFracoEsgotadoMax,
      medidas.fracaoFracoEsgotado <= LIMITES.fracaoFracoEsgotadoMax,
    ),
    checa(
      'nuance_rs_por_minuto',
      medidas.nuancePorMinutoRs,
      LIMITES.nuancePorMinutoMaxRs,
      medidas.nuancePorMinutoRs <= LIMITES.nuancePorMinutoMaxRs,
    ),
    checa(
      'polimento_rs_por_minuto',
      medidas.polimentoPorMinutoRs,
      LIMITES.polimentoPorMinutoMaxRs,
      medidas.polimentoPorMinutoRs <= LIMITES.polimentoPorMinutoMaxRs,
    ),
    checa(
      'voz_usd_por_hora',
      medidas.vozPorHoraUsd,
      LIMITES.vozPorHoraMaxUsd,
      medidas.vozPorHoraUsd <= LIMITES.vozPorHoraMaxUsd,
    ),
    checa('lucro_pessimista_10k', lucro, LIMITES.lucroPessimista10kMin, lucro >= LIMITES.lucroPessimista10kMin),
  ]
  const passa = checagens.every((c) => c.passa)
  return {
    passa,
    janela: { de: agregado.de, ate: agregado.ate, dias },
    checagens,
    medidas,
    premissas: usadas,
    simulacao: {
      pessimista_10k: sim.cenarios.pessimista[1],
      robustez: sim.robustez,
      g3: { passa: sim.g3.passa, itens_abaixo_do_custo: sim.g3.itens_abaixo_do_custo },
    },
    alavancas: passa ? [] : ALAVANCAS_D12,
  }
}

function argumento(args, nome) {
  const i = args.indexOf(nome)
  return i >= 0 ? args[i + 1] : undefined
}

async function lerDaApi(base, bloco) {
  const token = process.env.FRASY_ADMIN_TOKEN
  if (!token) throw new Error('defina FRASY_ADMIN_TOKEN (token de admin ou support) para usar --de-api')
  const sufixo = bloco === undefined ? '' : `?bloco=${encodeURIComponent(bloco)}`
  const url = `${base.replace(/\/+$/, '')}/api/admin/medicao-de-uso${sufixo}`
  const r = await fetch(url, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' } })
  if (!r.ok) throw new Error(`GET ${url} respondeu ${r.status}`)
  return r.json()
}

async function principal(args) {
  const arquivo = argumento(args, '--agregado')
  const base = argumento(args, '--de-api')
  if (!arquivo && !base) {
    console.error(
      'uso: portao.mjs --agregado <arquivo.json> | --de-api <url-base> [--bloco N] [--mau N] [--premissas x.json] [--json]',
    )
    return 2
  }
  let agregado
  try {
    agregado = arquivo ? JSON.parse(readFileSync(arquivo, 'utf8')) : await lerDaApi(base, argumento(args, '--bloco'))
  } catch (err) {
    console.error(`agregado ilegível: ${err.message}`)
    return 2
  }
  const mauBruto = argumento(args, '--mau')
  const extrasArq = argumento(args, '--premissas')
  let r
  try {
    r = avaliarPortao(agregado, {
      mau: mauBruto === undefined ? null : Number(mauBruto),
      extras: extrasArq ? JSON.parse(readFileSync(extrasArq, 'utf8')) : {},
    })
  } catch (err) {
    console.error(err.message)
    return 2
  }
  if (args.includes('--json')) console.log(JSON.stringify(r, null, 2))
  else {
    console.log(
      `Portão da Fase 0 (${r.janela.de} a ${r.janela.ate}, ${r.janela.dias} dias): ${r.passa ? 'PASSA' : 'REPROVA'}`,
    )
    for (const c of r.checagens)
      console.log(
        `  ${c.passa ? 'ok ' : 'NÃO'} ${c.nome}: ${JSON.stringify(c.valor)} (limite ${JSON.stringify(c.limite)})`,
      )
    console.log(`  premissas: ${JSON.stringify(r.premissas)}`)
    if (!r.passa) console.log(`  alavancas (D12, nesta ordem): ${r.alavancas.join('; ')}`)
  }
  return r.passa ? 0 : 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  principal(process.argv.slice(2)).then((codigo) => process.exit(codigo))
}

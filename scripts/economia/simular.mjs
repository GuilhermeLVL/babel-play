#!/usr/bin/env node
/**
 * O SIMULADOR DA ECONOMIA DO FRASY (openspec `economia-de-uso`; decisão em `docs/auditoria/2026-11-28-economia-de-uso/`).
 *
 * Porte para Node do `simular.py` do julgamento de 28/11/2026, SEM MUDAR NENHUM NÚMERO: as premissas de mercado, as fórmulas e o
 * arredondamento (o `round` do Python arredonda o meio para o par, e é ele que vale aqui) são os mesmos. `tests/economia-portao.test.ts`
 * confere a saída contra a do Python para a candidata H (`tests/fixtures/economia/simulacao-H.py.json`).
 *
 * O que mudou em relação ao original: as premissas viraram um parâmetro (`premissasPadrao()`), para o portão da Fase 0
 * (`portao.mjs`) trocar as de mercado pelas medidas sem mexer em estado global; e só as candidatas que declaram o bloco
 * `simulador` no `.json` (H e as futuras) são aceitas — a tabela NORMALIZA das candidatas A a D do julgamento não foi portada.
 *
 *   node scripts/economia/simular.mjs scripts/economia/candidatas/H.json [--json]
 *
 * Tudo em R$ por mês.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const USD = 5.6
export const IMPOSTO = 0.06
export const DESC_NAO_PERSONALIZADO = 0.5
export const CARTAO_PCT = 0.0299
export const CARTAO_FIXO = 0.49
export const PIX_ASAAS = 1.99
export const PIX_PCT = 0.0099
export const PCT_ANUAL_PADRAO = 0.4

const _min = (usdH) => (usdH * USD) / 60

/**
 * As premissas de mercado do julgamento (iguais para todas as candidatas). Custo por minuto de nuvem (R$): STT + tradução por
 * nível, de `ops/ia-provedores.openrouter.json`; voz natural (R$/h); e os cenários.
 */
export function premissasPadrao() {
  return {
    CUSTO_MIN: {
      pessimista: { rapida: _min(0.0581), nuance: _min(0.0812), polimento: _min(0.138) },
      base: { rapida: _min(0.0279), nuance: _min(0.051), polimento: _min(0.089) },
      otimista: { rapida: _min(0.0279), nuance: _min(0.051), polimento: _min(0.089) },
    },
    VOZ_H: { pessimista: 0.22 * USD, base: 0.04 * USD, otimista: 0.04 * USD },
    CEN: {
      pessimista: {
        dau: 0.1,
        menores: 0.35,
        conv: 0.015,
        cpm_disp: 3,
        fill_disp: 0.45,
        inter_dia: 1.2,
        rew_quem: 0.1,
        rew_qtd: 2.0,
        ecpm_rew_usd: 1.0,
        cred_quem: 0.005,
        cred_mix: [0.8, 0.2, 0.0],
        cred_consumo: 1.0,
        pix: 'asaas',
        uso_cota: 0.6,
        uso_familia_pool: 0.8,
        familia_ativos: 3,
        voz_h_mes: 4,
        ia_extra: 1.0,
        fraco_quem: 0.075,
        fraco_consumo: 1.0,
        ganho_quem: 0.1,
        ganho_dias: 15,
        ganho_consumo: 1.0,
        sup_fixo: 1.3,
        anual_extra: 0.2,
      },
      base: {
        dau: 0.15,
        menores: 0.3,
        conv: 0.03,
        cpm_disp: 8,
        fill_disp: 0.6,
        inter_dia: 1.5,
        rew_quem: 0.2,
        rew_qtd: 2.5,
        ecpm_rew_usd: 2.5,
        cred_quem: 0.01,
        cred_mix: [0.6, 0.3, 0.1],
        cred_consumo: 0.7,
        pix: 'pct',
        uso_cota: 0.4,
        uso_familia_pool: 0.6,
        familia_ativos: 2,
        voz_h_mes: 2,
        ia_extra: 0.3,
        fraco_quem: 0.05,
        fraco_consumo: 0.9,
        ganho_quem: 0.06,
        ganho_dias: 10,
        ganho_consumo: 0.5,
        sup_fixo: 1.0,
        anual_extra: 0.0,
      },
      otimista: {
        dau: 0.22,
        menores: 0.25,
        conv: 0.05,
        cpm_disp: 15,
        fill_disp: 0.75,
        inter_dia: 2.0,
        rew_quem: 0.3,
        rew_qtd: 3.0,
        ecpm_rew_usd: 4.0,
        cred_quem: 0.02,
        cred_mix: [0.5, 0.35, 0.15],
        cred_consumo: 0.6,
        pix: 'pct',
        uso_cota: 0.35,
        uso_familia_pool: 0.55,
        familia_ativos: 2,
        voz_h_mes: 2,
        ia_extra: 0.3,
        fraco_quem: 0.04,
        fraco_consumo: 0.9,
        ganho_quem: 0.05,
        ganho_dias: 10,
        ganho_consumo: 0.5,
        sup_fixo: 0.9,
        anual_extra: 0.0,
      },
    },
  }
}

const NIVEIS = ['rapida', 'nuance', 'polimento']
const CENARIOS = ['pessimista', 'base', 'otimista']

/**
 * O `round` do Python 3: arredonda o meio para o PAR, sobre o valor binário exato. `toPrecision(17)` dá a expansão decimal
 * suficiente para decidir o "meio" sem o erro de `x * 10^n`.
 */
export function pyRound(x, nd = 0) {
  if (!Number.isFinite(x)) return x
  const escala = 10 ** nd
  const y = x * escala
  const f = Math.floor(y)
  const resto = y - f
  let r
  if (Math.abs(resto - 0.5) > 1e-9) r = Math.round(y)
  else {
    /* Perto do meio: decide pelo decimal exato (o Python olha o valor exato, não o produto). */
    const [int, frac = ''] = Math.abs(x)
      .toFixed(Math.min(100, nd + 20))
      .split('.')
    const cauda = frac.slice(nd)
    const acima = cauda[0] > '5' || (cauda[0] === '5' && /[1-9]/.test(cauda.slice(1)))
    const exato = cauda[0] === '5' && !/[1-9]/.test(cauda.slice(1))
    const base = Number(`${int}.${frac.slice(0, nd) || '0'}`) * escala
    const piso = Math.round(base)
    const absR = acima ? piso + 1 : exato ? (piso % 2 === 0 ? piso : piso + 1) : piso
    r = x < 0 ? -absR : absR
  }
  return nd === 0 ? r : r / escala
}

/** erfc com erro relativo < 1,2e-7 (Numerical Recipes, `erfcc`): o resultado é arredondado a uma casa de %. */
function erfc(x) {
  const z = Math.abs(x)
  const t = 1 / (1 + 0.5 * z)
  const r =
    t *
    Math.exp(
      -z * z -
        1.26551223 +
        t *
          (1.00002368 +
            t *
              (0.37409196 +
                t *
                  (0.09678418 +
                    t *
                      (-0.18628806 +
                        t *
                          (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))),
    )
  return x >= 0 ? r : 2 - r
}

export function fixo(mau, k) {
  let infra = 27.5 + (mau >= 1000 ? 137.5 : 0) + 3.3
  if (mau >= 10_000) infra += 300
  if (mau >= 100_000) infra += 1500
  return infra * k
}

/** % de sessões-dia do Ao vivo acima de q minutos (log-normal mediana 20, p90 90). */
export function pctAcima(q, mediana = 20, p90 = 90) {
  if (q === null || q === undefined) return 0.0
  if (q <= 0) return 100.0
  const s = Math.log(p90 / mediana) / 1.2816
  const z = (Math.log(q) - Math.log(mediana)) / s
  return pyRound(100 * 0.5 * erfc(z / Math.SQRT2), 1)
}

/** A candidata e o bloco `simulador` dela (os campos que o original tirava de NORMALIZA). */
export function carregar(caminho) {
  const c = JSON.parse(readFileSync(caminho, 'utf8'))
  if (!c.simulador) throw new Error(`${caminho}: sem o bloco "simulador" (só candidatas como a H são aceitas)`)
  return { c, n: { ...c.simulador } }
}

function mixPlanos(c, cen) {
  const nomes = c.planos.map((p) => p.nome)
  const pm = c.premissas_conversao ?? {}
  const m = pm.mix_por_cenario?.[cen] ?? pm[`mix_por_plano_${cen}`] ?? pm.mix_por_plano
  const pctAnual = Object.fromEntries(nomes.map((nm) => [nm, pm.pct_anual ?? PCT_ANUAL_PADRAO]))
  const low = Object.fromEntries(Object.entries(m).map(([k, v]) => [k.toLowerCase(), v]))
  const mix = Object.fromEntries(nomes.map((nm) => [nm, low[nm.toLowerCase()] ?? 0]))
  const t = Object.values(mix).reduce((a, b) => a + b, 0) || 1
  return { mix: Object.fromEntries(Object.entries(mix).map(([k, v]) => [k, v / t])), pctAnual }
}

/** Receita líquida mensal de taxa de cartão (antes do imposto). */
export function liquido(preco, periodo) {
  if (periodo === 'mensal') return preco * (1 - CARTAO_PCT) - CARTAO_FIXO
  return (preco * (1 - CARTAO_PCT) - CARTAO_FIXO) / 12
}

/** Custo variável mensal de um assinante (R$). `ctx` = { k, cm, vozH } do cenário. */
function custoPlano(p, n, ctx, { uso = null, ativos = null, vozH = null, ia = null } = {}) {
  const { k: c, cm } = ctx
  let u = uso === null ? c.uso_cota : uso
  const familia = p.nome.toLowerCase().startsWith('fam')
  let mult = 1.0
  if (familia) {
    if (n.familia_por_pessoa) mult = ativos === null ? c.familia_ativos : ativos
    else u = u === c.uso_cota ? c.uso_familia_pool : u
  }
  const h = p.nuvem_h_mes ?? {}
  const nuvem = NIVEIS.reduce((s, k) => s + (h[k] ?? 0) * 60 * cm[k], 0) * u * mult
  let horasVoz = vozH === null ? c.voz_h_mes : vozH
  if (p.voz_h_mes_max !== undefined && p.voz_h_mes_max !== null) horasVoz = Math.min(horasVoz, p.voz_h_mes_max)
  const vz = p.voz_natural ? ctx.vozH * horasVoz * (familia ? mult : 1) : 0
  const conv = n.conversoes ?? { rapida: 1 }
  let piorCredito = Math.max(...NIVEIS.map((k) => (conv[k] ?? 0) * cm[k]))
  if ('voz_h' in conv) piorCredito = Math.max(piorCredito, conv.voz_h * ctx.vozH)
  const cred = (p.creditos_mes ?? 0) * u * piorCredito
  const iae = (ia === null ? c.ia_extra : ia) * (familia ? mult : 1)
  return { nuvem, voz: vz, creditos_inclusos: cred, ia_extra: iae, total: nuvem + vz + cred + iae }
}

function custoPorCredito(n, ctx) {
  const conv = n.conversoes ?? { rapida: 1 }
  const v = {}
  for (const k of NIVEIS) if (conv[k]) v[k] = conv[k] * ctx.cm[k]
  if ('voz_h' in conv) v.voz = conv.voz_h * ctx.vozH
  return v
}

/** Um cenário: `nome` decide os ramos do pessimista e o mix; `k`, `cm` e `vozH` são os números. */
function rodar(c, n, mau, ctx) {
  const { k, cm, nome: cen } = ctx
  const R = (x) => pyRound(x)
  const adultos = mau * (1 - k.menores)
  const menores = mau * k.menores
  const pag = adultos * k.conv
  const gratisAd = adultos - pag
  const { mix, pctAnual } = mixPlanos(c, cen)
  const recPlanos = {}
  const custoPlanos = {}
  const det = {}
  for (const p of c.planos) {
    const q = pag * mix[p.nome]
    if (q === 0) continue
    const anualMenor = liquido(p.anual, 'anual') < liquido(p.mensal, 'mensal')
    let pa = cen === 'pessimista' && anualMenor ? Math.min(1.0, pctAnual[p.nome] + k.anual_extra) : pctAnual[p.nome]
    if (cen === 'pessimista' && !anualMenor) pa = Math.max(0.0, pctAnual[p.nome] - k.anual_extra)
    const liq = (1 - pa) * liquido(p.mensal, 'mensal') + pa * liquido(p.anual, 'anual')
    const bruto = (1 - pa) * p.mensal + (pa * p.anual) / 12
    const cp = custoPlano(p, n, ctx)
    recPlanos[p.nome] = q * bruto
    custoPlanos[p.nome] = q * cp.total
    det[p.nome] = {
      pagantes: pyRound(q, 1),
      pct_anual: pyRound(pa, 2),
      bruto_por: pyRound(bruto, 2),
      taxa_cartao_por: pyRound(bruto - liq, 2),
      custo_var_por: pyRound(cp.total, 2),
      nuvem_por: pyRound(cp.nuvem, 2),
      voz_por: pyRound(cp.voz, 2),
    }
  }
  const taxaCartao = Object.keys(det).reduce((s, nm) => s + pag * mix[nm] * det[nm].taxa_cartao_por, 0)
  const rAss = Object.values(recPlanos).reduce((a, b) => a + b, 0)
  const g = c.gratis
  const dauAd = gratisAd * k.dau
  const dauMen = menores * k.dau
  const comumAd = Math.min(g.comum_max_dia ?? 0, k.inter_dia)
  const comumMen = Math.min(n.menor_comum_max ?? 0, k.inter_dia)
  const rDisp =
    ((dauAd * comumAd * 30 * k.cpm_disp + dauMen * comumMen * 30 * k.cpm_disp * (1 - DESC_NAO_PERSONALIZADO)) / 1000) *
    k.fill_disp
  const prem = g.premiado ?? {}
  const views = dauAd * k.rew_quem * Math.min(k.rew_qtd, prem.max_dia ?? 0) * 30
  const rRew = (views * k.ecpm_rew_usd * USD) / 1000
  const cr = c.creditos ?? {}
  const pacotes = cr.pacotes ?? []
  let rCred = 0
  let custCred = 0
  let taxaPix = 0
  if (pacotes.length) {
    const pk = [...pacotes].sort((a, b) => a.preco - b.preco).slice(0, 3)
    const mixc = [...k.cred_mix].slice(0, pk.length)
    const t = mixc.reduce((a, b) => a + b, 0) || 1
    const compradores = gratisAd * k.cred_quem
    const pior = Math.max(...Object.values(custoPorCredito(n, ctx)))
    pk.forEach((pc, i) => {
      const w = mixc[i]
      if (w === undefined) return
      const qq = (compradores * w) / t
      rCred += qq * pc.preco
      taxaPix += qq * (k.pix === 'asaas' ? PIX_ASAAS : pc.preco * PIX_PCT)
      custCred += qq * pc.creditos * k.cred_consumo * pior
    })
  }
  const receita = rAss + rDisp + rRew + rCred
  const gratisTot = gratisAd + menores
  const frMin = (g.nuvem_aparelho_fraco_h_mes ?? 0) * 60
  let cFraco = gratisTot * k.fraco_quem * frMin * k.fraco_consumo * cm.rapida
  const ganhoMes = n.ganho_nuvem_min_dia
    ? Math.min(n.ganho_nuvem_teto_mes ?? 0, n.ganho_nuvem_min_dia * k.ganho_dias)
    : (n.ganho_nuvem_teto_mes ?? 0) * (k.ganho_dias / 20)
  const quemGanha = n.ganho_nuvem_so_aparelho_fraco ? k.fraco_quem : k.ganho_quem
  const consumoGanho = n.ganho_nuvem_so_aparelho_fraco ? 1.0 : k.ganho_consumo
  const cGanho = gratisTot * quemGanha * ganhoMes * consumoGanho * cm.rapida
  cFraco += gratisTot * k.fraco_quem * (n.custo_extra_fraco_rs_mes ?? 0)
  const imposto = receita * IMPOSTO
  const fx = fixo(mau, k.sup_fixo)
  const custos =
    Object.values(custoPlanos).reduce((a, b) => a + b, 0) +
    taxaCartao +
    taxaPix +
    custCred +
    cFraco +
    cGanho +
    imposto +
    fx
  const mapR = (o) => Object.fromEntries(Object.entries(o).map(([a, b]) => [a, R(b)]))
  return {
    mau,
    pagantes: R(pag),
    receita: R(receita),
    lucro: R(receita - custos),
    margem_pct: receita ? pyRound((100 * (receita - custos)) / receita, 1) : null,
    receita_fontes: {
      assinaturas: mapR(recPlanos),
      assinaturas_total: R(rAss),
      anuncio_comum: R(rDisp),
      anuncio_premiado: R(rRew),
      creditos: R(rCred),
    },
    custos: {
      total: R(custos),
      nuvem_e_ia_assinantes: mapR(custoPlanos),
      creditos_avulsos: R(custCred),
      nuvem_gratis_aparelho_fraco: R(cFraco),
      nuvem_gratis_ganho_estudo: R(cGanho),
      taxas_pagamento: R(taxaCartao + taxaPix),
      imposto: R(imposto),
      fixos: R(fx),
    },
    anuncio_pct_receita: receita ? pyRound((100 * (rDisp + rRew)) / receita, 1) : 0,
    por_plano: det,
    premiados_mes: R(views),
  }
}

/** Itens vendidos × custo variável no PESSIMISTA, e o alerta no teto (100% da cota). */
function portaoG3(c, n, ctx) {
  const itens = []
  const alertas = []
  for (const p of c.planos) {
    for (const per of ['mensal', 'anual']) {
      const liq = liquido(p[per], per) - (p[per] / (per === 'anual' ? 12 : 1)) * IMPOSTO
      const cp = custoPlano(p, n, ctx).total
      const cheio = custoPlano(p, n, ctx, { uso: 1.0, ativos: 5, vozH: 10, ia: 1.85 }).total
      itens.push({
        item: `${p.nome} ${per}`,
        receita_liquida: pyRound(liq, 2),
        custo_pess: pyRound(cp, 2),
        folga: pyRound(liq - cp, 2),
        passa: liq >= cp,
        custo_cota_cheia: pyRound(cheio, 2),
        folga_cota_cheia: pyRound(liq - cheio, 2),
      })
      if (liq < cheio)
        alertas.push(
          `${p.nome} ${per}: no teto (cota 100%, Família 5 ativos, 10 h de voz) custa R$ ${cheio.toFixed(2)} contra R$ ${liq.toFixed(2)} líquidos`,
        )
    }
  }
  for (const pc of c.creditos?.pacotes ?? []) {
    const liqCr = (pc.preco * (1 - IMPOSTO) - PIX_ASAAS) / pc.creditos
    for (const [modo, cu] of Object.entries(custoPorCredito(n, ctx))) {
      itens.push({
        item: `crédito (pacote R$ ${pc.preco.toFixed(2)}) em ${modo}`,
        receita_liquida: pyRound(liqCr, 4),
        custo_pess: pyRound(cu, 4),
        folga: pyRound(liqCr - cu, 4),
        passa: liqCr >= cu,
      })
    }
  }
  const prem = c.gratis.premiado ?? {}
  const recView = (ctx.k.ecpm_rew_usd * USD) / 1000
  const rec = (prem.recompensa ?? '').toLowerCase()
  const custoRew =
    rec.includes('nuvem') && !rec.includes('nunca') && !rec.includes('sem nuvem') ? 30 * ctx.cm.rapida : 0.0
  itens.push({
    item: 'anúncio premiado (recompensa)',
    receita_liquida: pyRound(recView * (1 - IMPOSTO), 4),
    custo_pess: custoRew,
    folga: pyRound(recView * (1 - IMPOSTO) - custoRew, 4),
    passa: recView * (1 - IMPOSTO) >= custoRew,
  })
  return { itens, alertas }
}

/** Ações grátis para chegar a `alvo` min num dia com teto local `cap`. 0 se cabe; null se não há saída grátis. */
function acoesPara(n, cap, alvo, premiadoMax) {
  if (cap === null || cap === undefined || alvo <= cap) return 0
  let falta = alvo - cap
  let acoes = 0
  const opc = []
  for (const [, mins, vezes] of n.ganhos_locais ?? []) for (let i = 0; i < vezes; i++) opc.push([mins, 'estudo'])
  if (n.premiado_min_local) for (let i = 0; i < premiadoMax; i++) opc.push([n.premiado_min_local, 'premiado'])
  /* `sort(reverse=True)` do Python em tuplas: pelo minuto e, no empate, pelo tipo ('premiado' > 'estudo'). */
  opc.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? 1 : a[1] > b[1] ? -1 : 0))
  let estudo = 0
  const tetoEst = n.ganho_local_teto_dia ?? 0
  for (const [mins, tipo] of opc) {
    if (falta <= 0) break
    let ganho
    if (tipo === 'estudo') {
      ganho = Math.min(mins, tetoEst - estudo)
      if (ganho <= 0) continue
      estudo += ganho
    } else ganho = mins
    falta -= ganho
    acoes += 1
  }
  return falta <= 0 ? acoes : null
}

function g2(c, n) {
  const g = c.gratis
  const cap = g.local_min_dia ?? null
  const premMax = (g.premiado ?? {}).max_dia ?? 0
  const okCap = cap === null || cap >= 90
  const ads = g.comum_max_dia ?? 0
  const okAds = ads <= 3
  const fraco = g.nuvem_aparelho_fraco_h_mes ?? 0
  const okFraco = fraco > 0
  const frDia = (fraco * 60) / 30
  return {
    passa: okCap && okAds && okFraco,
    teto_local_min_dia: cap,
    cobre_40: cap === null || cap >= 40,
    cobre_90: okCap,
    anuncios_impostos_dia: ads,
    anuncios_com_premiado_opcional: ads + premMax,
    ate_3_impostos: okAds,
    aparelho_fraco_h_mes: fraco,
    aparelho_fraco_min_por_dia_equiv: pyRound(frDia, 1),
    pct_dias_acima_do_teto_local: pctAcima(cap),
    pct_dias_acima_da_franquia_aparelho_fraco: okFraco ? pctAcima(frDia + (n.ganho_nuvem_min_dia ?? 0)) : 100.0,
    acoes_gratis_persona_tipica_40: acoesPara(n, cap, 40, premMax),
    acoes_gratis_persona_tipica_pico_90: acoesPara(n, cap, 90, premMax),
    acoes_gratis_dia_intenso_180: acoesPara(n, cap, 180, premMax),
    estudo_ilimitado: true,
  }
}

const ctxDe = (prem, nome, k = prem.CEN[nome]) => ({ nome, k, cm: prem.CUSTO_MIN[nome], vozH: prem.VOZ_H[nome] })

/** Simula a candidata `{ c, n }` com as premissas dadas (padrão: as de mercado do julgamento). */
export function simularCandidata({ c, n }, prem = premissasPadrao()) {
  const cen = Object.fromEntries(
    CENARIOS.map((nm) => [nm, [1_000, 10_000, 100_000].map((m) => rodar(c, n, m, ctxDe(prem, nm)))]),
  )
  const { itens, alertas } = portaoG3(c, n, ctxDe(prem, 'pessimista'))
  const p10 = cen.pessimista[1].lucro
  const b10 = cen.base[1].lucro
  const g3 = {
    passa: p10 >= 0 && itens.every((i) => i.passa),
    lucro_pessimista_10k: p10,
    itens_abaixo_do_custo: itens.filter((i) => !i.passa).map((i) => i.item),
    itens,
    alertas_teto: alertas,
  }
  const semAds = rodar(c, n, 10_000, ctxDe(prem, 'base', { ...prem.CEN.base, cpm_disp: 0, ecpm_rew_usd: 0 })).lucro
  const estresse = rodar(c, n, 10_000, ctxDe(prem, 'pessimista', { ...prem.CEN.pessimista, fraco_quem: 0.15 })).lucro
  const arred = (o, nd) => Object.fromEntries(Object.entries(o).map(([a, b]) => [a, pyRound(b, nd)]))
  return {
    id: c.id,
    planos_pagaveis: c.planos.length + (c.creditos?.pacotes?.length ? 1 : 0),
    n_assinaturas: c.planos.length,
    cenarios: cen,
    g2: g2(c, n),
    g3,
    robustez: {
      lucro_base_10k: b10,
      lucro_pess_10k: p10,
      queda_pess_base_pct: b10 ? pyRound((100 * (b10 - p10)) / b10, 1) : null,
      lucro_base_10k_sem_anuncio: semAds,
      estresse_fraco_15pct_pess_10k: estresse,
      perda_sem_anuncio_pct: b10 ? pyRound((100 * (b10 - semAds)) / b10, 1) : null,
    },
    custo_min_rs: Object.fromEntries(Object.entries(prem.CUSTO_MIN).map(([k2, v]) => [k2, arred(v, 5)])),
    voz_rs_h: arred(prem.VOZ_H, 3),
  }
}

/** Atalho: carrega o `.json` e simula. */
export const simular = (caminho, prem) => simularCandidata(carregar(caminho), prem)

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const json = args.includes('--json')
  for (const a of args.filter((x) => !x.startsWith('--'))) {
    const r = simular(a)
    if (json) {
      console.log(JSON.stringify(r, null, 1))
      continue
    }
    console.log(
      `== ${r.id}: G2 ${r.g2.passa ? 'passa' : 'REPROVA'} | G3 ${r.g3.passa ? 'passa' : 'REPROVA'} ${JSON.stringify(r.g3.itens_abaixo_do_custo)}`,
    )
    for (const nm of CENARIOS)
      console.log('  ', nm, JSON.stringify(r.cenarios[nm].map((x) => [x.mau, x.receita, x.lucro])))
    console.log('   robustez', JSON.stringify(r.robustez))
  }
}

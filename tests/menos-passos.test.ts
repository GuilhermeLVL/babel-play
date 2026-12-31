/** ETAPA 2 DO PLANO DE 28/12/2026 (openspec `abrir-rapido-e-menos-passos`): o número do dia e a busca dos Ajustes. */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { INDICE_DOS_AJUSTES, procurarAjuste } from '../src/components/views/ajustes/indiceDosAjustes'
import { hojeDosCartoes } from '../src/lib/cartoes/estadoDeHoje'
import { quantasHoje } from '../src/lib/cartoes/revisaoDeHoje'
import { ABAS_DOS_AJUSTES } from '../src/lib/rotas'

const resumo = (vencem: number) => ({
  total: 999,
  revisoesDeSempre: 50,
  hoje: { novas: 0, aprendendo: 0, revisar: vencem },
})

describe('o número do dia', () => {
  it('é a rodada de hoje, e não tudo o que está vencido', () => {
    const dia = hojeDosCartoes(resumo(804), { novas: 10, revisoes: 20 })
    expect(quantasHoje(dia)).toBe(20)
  })

  it('com o limite do dia já feito, nenhuma', () => {
    const dia = hojeDosCartoes(resumo(804), { novas: 10, revisoes: 20 }, null, { novas: 0, revisoes: 0 })
    expect(dia.tetoDeHoje).toBe(true)
    expect(quantasHoje(dia)).toBe(0)
  })

  it('menos do que o limite: o que vence', () => {
    expect(quantasHoje(hojeDosCartoes(resumo(7), { novas: 10, revisoes: 20 }))).toBe(7)
  })
})

describe('a busca dos Ajustes', () => {
  const ONDE: Record<string, string[]> = {
    voce: ['perfil/AbaVoce'],
    idiomas: ['ajustes/quest/AjustesDoQuest', 'ajustes/PainelDaVoz', 'ajustes/PainelDaNuance'],
    aparencia: ['ajustes/quest/AjustesDoQuest'],
    notificacoes: ['ajustes/AbaNotificacoes', 'ajustes/RelatorioSemanal'],
    contas: ['../AiEnginePanel', 'ajustes/ModelosNoAparelho'],
    privacidade: ['ajustes/AbaPrivacidade'],
    conta: ['ajustes/AbaConta'],
  }

  it('cada ajuste do índice existe, com o mesmo nome, na aba que ele diz', () => {
    for (const a of INDICE_DOS_AJUSTES) {
      const telas = ONDE[a.aba].map((f) => readFileSync(`src/components/views/${f}.tsx`, 'utf8')).join('\n')
      expect(telas, `${a.aba}: ${a.rotulo}`).toContain(`t('${a.rotulo}')`)
      expect(ABAS_DOS_AJUSTES).toContain(a.aba)
    }
  })

  it('acha pelo nome e pelo jeito que a pessoa fala, sem acento e sem caixa', () => {
    expect(procurarAjuste('VOZ')[0].rotulo).toBe('Voz')
    expect(procurarAjuste('letra').map((a) => a.rotulo)).toContain('Tamanho do texto')
    expect(procurarAjuste('duas etapas')[0].aba).toBe('conta')
    expect(procurarAjuste('traducao nuance')[0].rotulo).toBe('Tradução Nuance')
    expect(procurarAjuste('zzz')).toEqual([])
    expect(procurarAjuste('  ')).toEqual([])
  })

  it('não oferece ajuste de aba que esta pessoa não tem', () => {
    expect(procurarAjuste('meta', (c) => c, new Set(['idiomas', 'conta']))).toEqual([])
  })
})

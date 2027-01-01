/**
 * A RESERVA DE UMA CHAMADA DE LLM GERENCIADO — chamada + tokens, abertas juntas e fechadas juntas.
 *
 * Tradução e tutor faziam, cada um, "reserva a chamada; se o provedor falhar, estorna". Com o teto
 * de TOKENS aplicado (Fase 2 do lançamento) cada chamada passou a ter duas reservas, e a cota a
 * falhar FECHADA — três caminhos de recusa (402 de chamadas, 402 de tokens, 503 do contador) e dois
 * estornos que precisam andar juntos. Escrever isso duas vezes seria convidar um dos dois a
 * esquecer o estorno de tokens, que é exatamente o defeito que ninguém percebe (o usuário perde
 * cota por uma tradução que não recebeu).
 *
 * E O USO JUSTO DO DIA (matriz v2, C4): a reserva de tokens confere o mês e depois o dia; a recusa do
 * dia é o 429 `uso_justo_do_dia` (`recusaUsoJustoDoDia`), nunca o 402 — e a reserva lembra a janela
 * do dia em que caiu, para o acerto voltar para ela.
 *
 * AS RECUSAS SÃO DADO (Fase F): `reservarLlm` devolve a recusa em vez de escrever na resposta, para o
 * núcleo de IA (`server/ai/nucleo/`) servir o app, a API e o MCP com as mesmas regras. Quem traduz a
 * recusa em resposta HTTP é o adaptador (`respostaDoNucleo.ts`).
 */
import { segundosAteVirarODia } from '../../src/core/learning/economia'
import { CODIGO_USO_JUSTO_DO_DIA } from '../../src/core/usoJusto'
import { usoCreditosRepo } from '../db/repositories/usoCreditos'
import type { UserId } from '../lib/authContext'
import { cabeNoTetoDosCreditos } from '../lib/contadoresDosCreditos'
import { CODIGO_TETO_USD_DA_CONTA, conferirTetoUsdDaConta } from '../lib/tetoUsdDaConta'
import {
  acertarTokensDeLlm,
  ContadorIndisponivel,
  fusoDaCota,
  type ModoDaCota,
  refundManagedCall,
  reservarTokensDeLlm,
  reserveManagedCall,
} from '../lib/usageQuota'
import { recusaDeErro, type RecusaDeIa, recusar } from './nucleo/recusa'

/** O 503 quando o contador não responde. O cliente cai nos modelos locais. */
export function recusaContadorIndisponivel(): RecusaDeIa {
  return recusar(503, {
    error: 'O contador de uso da IA de nuvem está fora do ar agora; o app segue com os modelos locais.',
    code: 'contador_indisponivel',
  })
}

/**
 * A FRANQUIA DE ALÍVIO DO MÊS ACABOU (A10). É o 402 `quota_exceeded` de sempre — o cliente mostra o
 * aviso FUNCIONAL de fim de cota ("a cota volta no dia 1º"), nunca uma oferta promocional —, com o
 * `escopo` dizendo que foi a nuvem grátis, e não um plano, que acabou. Serve ao STT e ao LLM.
 */
export function recusaFranquiaDeAlivioEsgotada(): RecusaDeIa {
  return recusaDeErro(
    402,
    'A nuvem grátis deste mês acabou; o app segue no aparelho e ela volta no dia 1º.',
    'quota_exceeded',
    { escopo: 'alivio' },
  )
}

/** Os créditos pagos não cobrem este pedido: 402 `creditos_esgotados`. Código próprio porque não é cota de plano nem volta no dia 1º. */
export function recusaCreditosEsgotados(): RecusaDeIa {
  return recusaDeErro(
    402,
    'Seus créditos não cobrem mais a nuvem agora; a legenda segue no aparelho, sem limite.',
    'creditos_esgotados',
    { escopo: 'creditos' },
  )
}

/**
 * O USO JUSTO DE HOJE ACABOU (429 `uso_justo_do_dia`). Serve ao STT, ao LLM e à voz. A espera é o tempo
 * até a virada do dia LOCAL da pessoa (o mesmo fuso da janela do dia) e vai no `Retry-After`; o
 * cliente pausa a nuvem, o aparelho assume e o aviso é funcional — nada de venda: quem chega aqui já é
 * assinante.
 */
export async function recusaUsoJustoDoDia(userId: UserId): Promise<RecusaDeIa> {
  const retryAfter = segundosAteVirarODia(Date.now(), await fusoDaCota(userId).catch(() => ''))
  return recusaDeErro(
    429,
    'O uso justo de nuvem de hoje acabou; a legenda segue no aparelho e a nuvem volta amanhã.',
    CODIGO_USO_JUSTO_DO_DIA,
    { retryAfter },
    retryAfter,
  )
}

/**
 * O TETO EM DÓLAR DA CONTA (planos pagos) foi atingido: 402 `teto_usd_da_conta`. O cliente cai no
 * aparelho e o aviso é funcional, nunca venda. `null` = pode seguir (sem teto no plano, ou abaixo dele).
 * Vale para a franquia do plano e para os créditos do Grátis (o teto é o que foi pago); o alívio tem o teto dele. Leitura que falha = contador indisponível.
 */
export async function recusaPeloTetoDaConta(
  userId: UserId,
  plano: string | undefined,
  modo: ModoDaCota = 'plano',
  /** Só no modo `creditos`: a transcrição conta o saldo, porque é ela que o debita. */
  transcricao = false,
): Promise<RecusaDeIa | null> {
  if (modo === 'alivio') return null
  if (modo === 'creditos') {
    try {
      const saldo = transcricao ? (await usoCreditosRepo.saldo(userId)).total : 0
      return (await cabeNoTetoDosCreditos(userId, saldo)) ? null : recusaCreditosEsgotados()
    } catch (err) {
      throw new ContadorIndisponivel(err)
    }
  }
  let v: Awaited<ReturnType<typeof conferirTetoUsdDaConta>>
  try {
    v = await conferirTetoUsdDaConta(userId, plano)
  } catch (err) {
    throw new ContadorIndisponivel(err)
  }
  if (v.ok) return null
  return recusaDeErro(
    402,
    'O limite de gasto de nuvem da sua conta neste mês foi atingido; a legenda segue no aparelho e a nuvem volta no dia 1º.',
    CODIGO_TETO_USD_DA_CONTA,
    { escopo: 'conta' },
  )
}

export class ReservaDeLlm {
  private pendente = true
  constructor(
    private readonly userId: UserId,
    private readonly tokensReservados: number,
    private readonly modo: ModoDaCota = 'plano',
    /** A janela do dia em que os tokens foram reservados (`null` = sem teto no dia). */
    private readonly dia: string | null = null,
  ) {}

  /** A chamada aconteceu: a reserva de chamada vira consumo e os tokens são acertados pelo real. */
  async consumir(tokensReais: number): Promise<void> {
    if (!this.pendente) return
    this.pendente = false
    await acertarTokensDeLlm(this.userId, this.tokensReservados, tokensReais, this.modo, this.dia)
  }

  /** A chamada NÃO aconteceu (provedor fora, erro): devolve as duas reservas. */
  async estornar(): Promise<void> {
    if (!this.pendente) return
    this.pendente = false
    await refundManagedCall(this.userId, this.modo)
    await acertarTokensDeLlm(this.userId, this.tokensReservados, 0, this.modo, this.dia)
  }
}

/**
 * Abre as duas reservas, ou devolve a RECUSA (402 de cota do mês, 429 do uso justo do dia, 503 de
 * contador). Nenhum caminho de recusa deixa reserva pendurada. Erro que não é do contador sobe.
 */
export async function reservarLlm(
  userId: UserId,
  estimativaDeTokens: number,
  /** De que franquia sai a chamada: a do plano, ou a da nuvem de alívio do Grátis (A10). */
  modo: ModoDaCota = 'plano',
  /** O plano da assinatura, para o teto em dólar da conta (desligado sem `TETO_USD_MES_<PLANO>`). */
  plano?: string,
): Promise<ReservaDeLlm | RecusaDeIa> {
  try {
    const noTeto = await recusaPeloTetoDaConta(userId, plano, modo)
    if (noTeto) return noTeto
    if (!(await reserveManagedCall(userId, modo))) {
      if (modo === 'alivio') return recusaFranquiaDeAlivioEsgotada()
      return recusar(402, { error: 'limite mensal do plano atingido', code: 'quota_exceeded' })
    }
    let tokens: Awaited<ReturnType<typeof reservarTokensDeLlm>>
    try {
      tokens = await reservarTokensDeLlm(userId, estimativaDeTokens, modo)
    } catch (err) {
      await refundManagedCall(userId, modo)
      throw err
    }
    if (tokens.cabe === false) {
      await refundManagedCall(userId, modo)
      if (modo === 'creditos') return recusaCreditosEsgotados()
      if (modo === 'alivio') return recusaFranquiaDeAlivioEsgotada()
      if (tokens.recusa === 'dia') return await recusaUsoJustoDoDia(userId)
      return recusar(402, { error: 'limite mensal de IA de nuvem do plano atingido', code: 'quota_exceeded' })
    }
    return new ReservaDeLlm(userId, estimativaDeTokens, modo, tokens.dia)
  } catch (err) {
    if (err instanceof ContadorIndisponivel) return recusaContadorIndisponivel()
    throw err
  }
}

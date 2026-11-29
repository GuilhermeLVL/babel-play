/**
 * O CLIPE DE ÁUDIO DO CARTÃO NA CONTA (openspec `cartao-com-audio-do-trecho` 3.1 e 3.2; flag `cartao_com_audio`).
 *
 * O padrão do clipe é SÓ NO APARELHO. Este módulo existe para o adulto declarado, com conta, que escolheu "Na minha conta": o clipe
 * (Ogg Opus ou WAV, até 8 s, no máximo `MAIOR_CLIPE_BYTES`) vira um objeto do armazenamento de mídia (disco ou R2) ligado ao cartão
 * por `vocab_cards.audio_chave`. Nunca vai a provedor de IA, nunca tem URL pública e só o dono lê (rotas em `routes/vocab.ts`).
 *
 * DINHEIRO DE COTA: a reserva é decidida ANTES de o objeto tocar o armazenamento, e o que se devolve é só o que foi de fato reservado
 * (`audio_bytes` guarda o valor; sem teto no plano, nada foi contabilizado e nada é devolvido).
 */
import { vocabRepo } from '../db/repositories/vocab'
import { type Armazenamento } from './armazenamento'
import type { UserId } from './authContext'
import { log } from './logger'
import { liberarArmazenamento } from './storageQuota'
import { semTeto } from './tetoDoR2'

/** Um clipe de 8 s em WAV 16 kHz/16 bits tem ~256 KB; acima de 512 KB não é um clipe desta tela (o mesmo teto do aparelho). */
export const MAIOR_CLIPE_BYTES = 512 * 1024
/** A duração máxima declarada (o cliente corta em 8 s; o servidor confere o que declarou). */
export const MAIOR_CLIPE_MS = 8_000
/** O teto de clipes por CONTA, somados (o do aparelho é 200 MB): além do teto de armazenamento do plano. */
export const TETO_DE_CLIPES_POR_CONTA_BYTES = 200 * 1024 * 1024

/** O nome do objeto: sempre derivado do id do cartão e de uma extensão FECHADA (nunca texto do cliente). */
export function chaveDoClipe(cartaoId: string, ext: 'ogg' | 'wav'): string {
  return `clipe-${cartaoId}.${ext}`
}

/** O tipo do objeto pela extensão da chave que o servidor mesmo gerou. */
export function tipoDoClipe(chave: string): string {
  return chave.endsWith('.wav') ? 'audio/wav' : 'audio/ogg'
}

export interface ResultadoDaExclusao {
  /** Havia um clipe gravado neste cartão. */
  tinha: boolean
  /** O objeto saiu do armazenamento (ou já não existia). `false` = falha real: a linha continua apontando para ele, para repetir. */
  apagado: boolean
}

/**
 * Apaga o clipe do cartão: o OBJETO primeiro, depois a linha e só então a cota. Falha ao remover o objeto deixa tudo como estava (a
 * linha ainda aponta para ele e a exclusão pode ser repetida); a cota nunca é devolvida por um objeto que continua lá. Não depende da
 * flag: apagar vale mesmo depois de ela ser desligada. Cartão removido (soft delete) também passa.
 */
export async function apagarClipeDoCartao(
  store: Armazenamento,
  userId: UserId,
  cartaoId: string,
): Promise<ResultadoDaExclusao> {
  const gravado = await vocabRepo.clipeGravado(userId, cartaoId)
  if (!gravado) return { tinha: false, apagado: true }
  try {
    // Apagar não passa pelo teto de operações do R2 (`semTeto`): a exclusão do titular nunca é barrada por ele.
    await semTeto(store).remover(gravado.chave)
  } catch (err) {
    log('warn', { event: 'clipe_do_cartao_nao_apagado', error: String((err as Error)?.message ?? err).slice(0, 160) })
    return { tinha: true, apagado: false }
  }
  await vocabRepo.limparClipe(userId, cartaoId, gravado.chave)
  await liberarArmazenamento(userId, gravado.bytes)
  return { tinha: true, apagado: true }
}

/** Apaga os clipes dos cartões nascidos de uma sessão (a sessão de origem foi excluída). Devolve quantos objetos não saíram. */
export async function apagarClipesDaSessao(store: Armazenamento, userId: UserId, sessaoId: string): Promise<number> {
  let falhas = 0
  for (const id of await vocabRepo.cartoesComClipeDaSessao(userId, sessaoId)) {
    if (!(await apagarClipeDoCartao(store, userId, id)).apagado) falhas++
  }
  return falhas
}

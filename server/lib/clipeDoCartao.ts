/**
 * O CLIPE DE ÁUDIO DO CARTÃO NA CONTA (openspec `cartao-com-audio-do-trecho` 3.1 e 3.2; flag `cartao_com_audio`).
 *
 * O padrão do clipe é SÓ NO APARELHO. Este módulo existe para o adulto declarado, com conta, que escolheu "Na minha conta": o clipe
 * (Ogg Opus ou WAV, até 8 s, no máximo `MAIOR_CLIPE_BYTES`) vira um objeto do armazenamento de mídia (disco ou R2) ligado ao cartão
 * por `vocab_cards.audio_chave`. Nunca vai a provedor de IA, nunca tem URL pública e só o dono lê (rotas em `routes/vocab.ts`).
 *
 * DINHEIRO DE COTA: a reserva é decidida ANTES de o objeto tocar o armazenamento, e o que se devolve é só o que foi de fato reservado
 * (`audio_reservado` guarda o valor; sem teto no plano, nada foi contabilizado e nada é devolvido). `audio_bytes` é SEMPRE o tamanho real do
 * clipe e é o que o teto de clipes por conta soma, com ou sem teto de armazenamento no plano.
 *
 * SERIALIZADO POR CARTÃO (revisão de segurança da onda B, achado 9): ler o tamanho antigo, reservar o delta e gravar eram passos soltos, e
 * dois PUT (ou dois DELETE, ou um de cada) no mesmo cartão reservavam ou liberavam duas vezes. Agora a troca e a exclusão correm numa
 * transação com a trava do usuário e a linha do cartão em `FOR UPDATE`; a troca confere (compare-and-swap) que a linha ainda é a que a
 * reserva leu, os bytes antigos só voltam depois do UPDATE dar certo (na mesma transação) e a exclusão só devolve a cota se foi ELA que
 * limpou a linha. A RESERVA fica fora da transação (ela toma a própria trava do usuário); quem perde a corrida devolve a reserva.
 */
import { emTransacao, travarUsuario } from '../db/db'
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
  return emTransacao(async (tx) => {
    await travarUsuario(tx, userId)
    const gravado = await vocabRepo.clipeGravado(userId, cartaoId, { ex: tx, travar: true })
    if (!gravado) return { tinha: false, apagado: true }
    try {
      // Apagar não passa pelo teto de operações do R2 (`semTeto`): a exclusão do titular nunca é barrada por ele.
      await semTeto(store).remover(gravado.chave)
    } catch (err) {
      log('warn', { event: 'clipe_do_cartao_nao_apagado', error: String((err as Error)?.message ?? err).slice(0, 160) })
      return { tinha: true, apagado: false }
    }
    // Só quem limpou a linha devolve a cota, e na mesma transação: duas exclusões simultâneas não liberam duas vezes.
    if (await vocabRepo.limparClipe(userId, cartaoId, gravado.chave, tx)) {
      await liberarArmazenamento(userId, gravado.reservado, tx)
    }
    return { tinha: true, apagado: true }
  })
}

/** O clipe que a reserva leu na linha do cartão (`chave` e `bytes` como estão no banco). */
export interface ClipeEsperado {
  chave: string | null
  /** O tamanho real gravado (`audio_bytes`). */
  bytes: number | null
  /** O que está reservado na cota (`audio_reservado`). */
  reservado: number | null
}

/**
 * `ok` = trocado; `sumiu` = o cartão não é da pessoa ou foi removido; `conflito` = a linha mudou depois da reserva (outra troca ou
 * exclusão chegou antes); `clipes_cheios` = o teto de clipes por conta, conferido sob a trava. Em tudo menos `ok` nada mudou na linha
 * nem no contador: quem chamou devolve a reserva que fez.
 */
export type ResultadoDaTroca = 'ok' | 'sumiu' | 'conflito' | 'clipes_cheios'

/**
 * Troca o clipe do cartão sob a trava do usuário e a linha em `FOR UPDATE`: confere que a linha ainda é `esperado`, confere o teto de
 * clipes da conta, grava o objeto, faz o UPDATE com compare-and-swap e SÓ ENTÃO devolve `liberarDepois` (os bytes que o clipe novo
 * ocupa a menos), tudo na mesma transação. Falha ao gravar o objeto ou no UPDATE sobe (a transação desfaz a linha e a devolução), e o
 * objeto novo de chave diferente sai. O objeto antigo de outro formato sai depois do COMMIT, de novo sob a trava, só se nenhuma troca
 * posterior voltou a usá-lo.
 */
export async function trocarClipeDoCartao(
  store: Armazenamento,
  userId: UserId,
  cartaoId: string,
  novo: { chave: string; corpo: Buffer; mime: string; durMs: number; reservado: number },
  esperado: ClipeEsperado,
  liberarDepois: number,
): Promise<ResultadoDaTroca> {
  const r = await emTransacao(async (tx): Promise<ResultadoDaTroca> => {
    await travarUsuario(tx, userId)
    const linha = await vocabRepo.clipeDoCartao(userId, cartaoId, { ex: tx, travar: true })
    if (!linha) return 'sumiu'
    if (
      linha.chave !== esperado.chave ||
      (linha.bytes ?? null) !== (esperado.bytes ?? null) ||
      (linha.reservado ?? null) !== (esperado.reservado ?? null)
    ) {
      return 'conflito'
    }
    const anteriores = linha.chave ? (linha.bytes ?? 0) : 0
    if ((await vocabRepo.bytesDeClipes(userId, tx)) - anteriores + novo.corpo.length > TETO_DE_CLIPES_POR_CONTA_BYTES) {
      return 'clipes_cheios'
    }
    try {
      await store.gravar(novo.chave, novo.corpo, novo.mime)
      const ok = await vocabRepo.gravarClipe(
        userId,
        cartaoId,
        { chave: novo.chave, durMs: novo.durMs, bytes: novo.corpo.length, reservado: novo.reservado },
        { ex: tx, esperado },
      )
      if (!ok) throw new Error('cartão mudou durante a gravação do clipe')
      if (liberarDepois > 0) await liberarArmazenamento(userId, liberarDepois, tx)
    } catch (err) {
      // O objeto novo só sai se a linha não o aponta (a mesma chave é o objeto da linha, sobrescrito: não há o que tirar).
      if (esperado.chave !== novo.chave)
        await semTeto(store)
          .remover(novo.chave)
          .catch(() => undefined)
      throw err
    }
    return 'ok'
  })
  // A troca de formato (ogg <-> wav) deixa o objeto antigo sem dono: sai agora, sob a trava, se ninguém voltou a apontar para ele.
  const antigo = esperado.chave
  if (r === 'ok' && antigo && antigo !== novo.chave) {
    await emTransacao(async (tx) => {
      await travarUsuario(tx, userId)
      const agora = await vocabRepo.clipeGravado(userId, cartaoId, { ex: tx, travar: true })
      if (agora?.chave === antigo) return
      await semTeto(store)
        .remover(antigo)
        .catch(() => undefined)
    }).catch(() => undefined)
  }
  return r
}

/** Apaga os clipes dos cartões nascidos de uma sessão (a sessão de origem foi excluída). Devolve quantos objetos não saíram. */
export async function apagarClipesDaSessao(store: Armazenamento, userId: UserId, sessaoId: string): Promise<number> {
  let falhas = 0
  for (const id of await vocabRepo.cartoesComClipeDaSessao(userId, sessaoId)) {
    if (!(await apagarClipeDoCartao(store, userId, id)).apagado) falhas++
  }
  return falhas
}

/**
 * O TETO DIÁRIO DE NUVEM DO MENOR DA FAMÍLIA (openspec `economia-de-uso`, D6/2.10) E A AUTORIDADE DO RESPONSÁVEL SOBRE ELE. Folha:
 * só repositórios e funções puras, para a cota (`usageQuota.ts`) poder lê-lo sem ciclo.
 *
 * Quem não está num grupo não tem teto aqui (`Infinity`: vale o do plano, como sempre). Quem está, tem o que o
 * responsável definiu (padrão 30 min, de 0 a 120), em SEGUNDOS, e a reserva de STT do dia o aplica em todo nível (o menor
 * entre ele e o uso justo do plano). As linhas só nascem com a flag `venda_familia` ligada (`server/routes/responsavel.ts`).
 * Leitura que falha LANÇA (falha fechada, como as cotas).
 *
 * A AUTORIDADE É RECONFERIDA A CADA USO (revisão de segurança de 28/11/2026). A linha de `familia_membros` foi escrita quando o
 * alvo era menor e o vínculo era deste responsável; nenhum dos dois é para sempre. Antes de agir (teto, tirar do grupo, apagar) e
 * antes de aplicar o teto, `responsavelVigente` exige que o alvo AINDA seja perfil protegido (idade não adulta, ou não
 * declarada) e que o vínculo aceito ATUAL dele (`vinculosRepo.aceitoDoMenor`, o mais recente) seja do responsável dono da linha.
 * Quem fez 18 anos ou teve o vínculo trocado SAI do grupo (a linha é apagada, com as contagens) e o teto deixa de valer.
 */
import { tetoDeNuvemEmSegundos } from '../../src/core/familia/familia'
import { familiaRepo, type MembroDaFamilia } from '../db/repositories/familia'
import { idadesRepo } from '../db/repositories/idades'
import { vinculosRepo } from '../db/repositories/vinculos'
import type { UserId } from './authContext'
import { faixaEtaria } from './idade'
import { log } from './logger'

/** O alvo AINDA é menor protegido (faixa não adulta; sem data também conta) e o vínculo aceito ATUAL dele é de `responsavel`? */
export async function responsavelVigente(responsavel: UserId, menor: UserId): Promise<boolean> {
  const [nascimento, vinculo] = await Promise.all([idadesRepo.nascimento(menor), vinculosRepo.aceitoDoMenor(menor)])
  if (faixaEtaria(nascimento) === 'adulto') return false
  return vinculo?.responsavelUserId === responsavel
}

/**
 * A linha do menor no grupo, só se a autoridade ainda vale. Se não vale (fez 18, vínculo substituído), APAGA a linha (e as
 * contagens dele, `familiaRepo.remover`) e devolve `null`: o grupo nunca guarda quem não é mais dele.
 */
export async function membroVigente(linha: MembroDaFamilia | null): Promise<MembroDaFamilia | null> {
  if (!linha) return null
  const responsavel = linha.userId as UserId
  const menor = linha.membroUserId as UserId
  if (await responsavelVigente(responsavel, menor)) return linha
  await familiaRepo.remover(responsavel, menor)
  log('info', { event: 'familia_membro_saiu' })
  return null
}

/** O teto de STT do dia do menor, em segundos; `Infinity` se ele não está (ou não está mais, de verdade) em nenhum grupo. */
export async function tetoDoDiaDoMenorEmSegundos(userId: UserId): Promise<number> {
  const linha = await membroVigente(await familiaRepo.doMembro(userId))
  return linha ? tetoDeNuvemEmSegundos(Number(linha.tetoNuvemMin)) : Number.POSITIVE_INFINITY
}

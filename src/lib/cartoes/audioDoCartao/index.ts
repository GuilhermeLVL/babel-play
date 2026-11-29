/**
 * O ÁUDIO DO CARTÃO — a porta única (openspec `cartao-com-audio-do-trecho`, flag `cartao_com_audio`).
 *
 * Tudo atrás da flag (desligada de fábrica) e da escolha da pessoa ("Áudio dos cartões"): "Só neste aparelho" (padrão), "Na minha
 * conta" (SÓ adulto declarado com conta; o servidor confere de novo) ou "Não guardar". O aparelho (`armazem.ts`) é sempre a cópia de
 * trabalho; "Na minha conta" ACRESCENTA o envio do clipe ao servidor (`PUT /api/vocab/:id/audio`) e a leitura dele em outro aparelho.
 * Nada vai a provedor de IA.
 *
 * DECISÃO ASSUMIDA (29/11, `docs/backlog/decisoes-assumidas-2026-11-29.md`, frente `bk/midia`): "Na minha conta" existe, opt-in, só adulto,
 * atrás da mesma flag; o padrão continua sendo SÓ no aparelho (retenção zero). Reverter = desligar a flag ou nunca escolher a opção.
 */
import { FLAG_CARTAO_COM_AUDIO } from '../../../core/planos';
import { apagarClipesDaConta, baixarClipeDoCartao, enviarClipeDoCartao } from '../../../data/rotas/clipeDoCartao';
import { flagLigada } from '../../flagsCache';
import { donoDaIdentidade } from '../../identidade';
import { perfilProtegido } from '../../protecaoDoMenor';
import { armazemDeAudioDoCartao } from './armazem';
import { codificarClipe } from './codificar';
import { recortarClipe } from './recorte';

export type DestinoDoAudio = 'aparelho' | 'conta' | 'nao';

const CHAVE = 'cartoes.audioDoCartao';

/** "Na minha conta" só existe para o adulto declarado COM conta (nunca visitante, self-host nem perfil protegido), com a flag ligada. */
export function podeGuardarNaConta(): boolean {
  const dono = donoDaIdentidade();
  return flagLigada(FLAG_CARTAO_COM_AUDIO) && !perfilProtegido() && !!dono && dono !== 'anonimo' && dono !== 'selfhost';
}

/** O destino escolhido; "conta" sem direito a ela (virou menor, saiu da conta) volta a ser "aparelho", nunca a subir clipe. */
export function lerDestinoDoAudio(): DestinoDoAudio {
  try {
    const v = localStorage.getItem(CHAVE);
    if (v === 'nao') return 'nao';
    if (v === 'conta') return podeGuardarNaConta() ? 'conta' : 'aparelho';
    return 'aparelho';
  } catch {
    return 'aparelho';
  }
}

export function gravarDestinoDoAudio(d: DestinoDoAudio): void {
  try {
    localStorage.setItem(CHAVE, d);
  } catch {
    /* sem localStorage a escolha vale até recarregar */
  }
}

/** A flag está ligada E a pessoa não escolheu "Não guardar". Sem isso, nenhuma tela muda. */
export function audioDoCartaoAtivo(): boolean {
  return flagLigada(FLAG_CARTAO_COM_AUDIO) && lerDestinoDoAudio() !== 'nao';
}

/**
 * Corta, codifica e guarda o clipe do cartão. Devolve se guardou (falso: flag desligada, fala curta demais, sem IndexedDB).
 * Nunca lança: o cartão vale sem clipe.
 */
export async function guardarClipeDoCartao(cartaoId: string, pcm: Float32Array, sr: number): Promise<boolean> {
  if (!audioDoCartaoAtivo()) return false;
  try {
    const corte = recortarClipe(pcm, sr);
    if (!corte) return false;
    const clipe = await codificarClipe(corte);
    const guardou = await armazemDeAudioDoCartao().gravar(cartaoId, clipe);
    // "Na minha conta": acrescenta o envio. Falhar aqui não desfaz o clipe do aparelho (o cartão vale do mesmo jeito).
    if (lerDestinoDoAudio() === 'conta') void enviarClipeDoCartao(cartaoId, clipe.audio, clipe.durMs);
    return guardou;
  } catch {
    return false;
  }
}

/** Cartões que a conta disse não ter clipe nesta sessão do navegador: não perguntar de novo a cada toque. */
const semClipeNaConta = new Set<string>();

/** O áudio do cartão, se houver (e a flag estiver ligada): do aparelho; senão, com "Na minha conta", o da conta (guardado no aparelho). */
export async function abrirClipeDoCartao(cartaoId: string): Promise<Blob | null> {
  if (!cartaoId || !audioDoCartaoAtivo()) return null;
  const local = (await armazemDeAudioDoCartao().abrir(cartaoId))?.audio ?? null;
  if (local || lerDestinoDoAudio() !== 'conta' || semClipeNaConta.has(cartaoId)) return local;
  const daConta = await baixarClipeDoCartao(cartaoId);
  if (!daConta) {
    semClipeNaConta.add(cartaoId);
    return null;
  }
  void armazemDeAudioDoCartao().gravar(cartaoId, { audio: daConta, durMs: 0 });
  return daConta;
}

/** Excluir o cartão exclui o clipe do aparelho (o da conta sai pelo servidor, junto com o cartão). Vale mesmo com a flag desligada depois. */
export async function apagarClipeDoCartao(cartaoId: string): Promise<void> {
  if (cartaoId) await armazemDeAudioDoCartao().apagar(cartaoId);
}

/** "Apagar todos os áudios": o aparelho sempre; a conta também quando a pessoa tem o destino "Na minha conta". Devolve se a conta ficou limpa. */
export async function apagarTodosOsClipes(): Promise<boolean> {
  await armazemDeAudioDoCartao().apagarTudo();
  semClipeNaConta.clear();
  return lerDestinoDoAudio() === 'conta' ? apagarClipesDaConta() : true;
}

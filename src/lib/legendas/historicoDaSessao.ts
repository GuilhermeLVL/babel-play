/**
 * O HISTÓRICO DA SESSÃO da legenda flutuante v2 (flag `legenda_flutuante_v2`): todas as falas FECHADAS desta captura, com a
 * tradução, para a pessoa voltar ao que passou (a fala some antes de dar para ler; a captura guarda só as últimas).
 *
 * SÓ NO APARELHO. Nada vai ao servidor. Fica na memória e, para sobreviver a um recarregar no meio da captura, numa chave do
 * aparelho registrada nos CONJUNTOS POR CONTA (`armazensDoAparelhoDaConta.ts`): sai ao trocar de conta, ao sair e ao esquecer o
 * navegador. É APAGADO COM A SESSÃO: quando uma nova captura começa, quando a pessoa sai da tela da captura, e um guardado com
 * mais de 12 h é descartado ao ler (uma aba que caiu não deixa conversa velha para trás).
 */
import { useSyncExternalStore } from 'react';

export const CHAVE_DO_HISTORICO = 'frasy.legendaFlutuanteV2.historico';
/** Quantas falas o histórico guarda (as mais antigas saem primeiro). */
export const LIMITE_DO_HISTORICO = 1000;
/** Um histórico guardado há mais que isto é de outra sessão: some ao ler. */
export const VALIDADE_DO_HISTORICO_MS = 12 * 60 * 60 * 1000;
const GRAVAR_APOS_MS = 800;

export interface FalaDoHistorico {
  id: string;
  original: string;
  traducao: string;
  lang?: string;
  quem?: string;
  /** Quando fechou (ms). */
  em: number;
}

interface Guardado {
  v: 1;
  em: number;
  falas: FalaDoHistorico[];
}

let falas: FalaDoHistorico[] = [];
let lido = false;
let relogio: ReturnType<typeof setTimeout> | null = null;
const ouvintes = new Set<() => void>();

function avisar() {
  for (const o of ouvintes) o();
}

function ler(): void {
  if (lido) return;
  lido = true;
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_DO_HISTORICO) ?? 'null') as Guardado | null;
    if (!bruto || bruto.v !== 1 || !Array.isArray(bruto.falas)) return;
    if (Date.now() - bruto.em > VALIDADE_DO_HISTORICO_MS) {
      localStorage.removeItem(CHAVE_DO_HISTORICO);
      return;
    }
    falas = bruto.falas
      .filter((f) => f && typeof f.id === 'string' && typeof f.original === 'string')
      .slice(-LIMITE_DO_HISTORICO);
  } catch {
    /* sem armazenamento ou guardado estragado: começa vazio */
  }
}

function agendarGravacao() {
  if (relogio) return;
  relogio = setTimeout(() => {
    relogio = null;
    try {
      if (falas.length === 0) localStorage.removeItem(CHAVE_DO_HISTORICO);
      else localStorage.setItem(CHAVE_DO_HISTORICO, JSON.stringify({ v: 1, em: Date.now(), falas } satisfies Guardado));
    } catch {
      /* cota ou aba privada: o histórico vale só na memória */
    }
  }, GRAVAR_APOS_MS);
}

/** As falas fechadas da captura entram (ou têm a tradução atualizada); as parciais e vazias ficam de fora. */
export function registrarNoHistorico(
  vindas: ReadonlyArray<{
    id: string;
    original: string;
    traducao?: string;
    lang?: string;
    quem?: string;
    parcial?: boolean;
  }>,
  agora = Date.now(),
): void {
  ler();
  let mudou = false;
  let proximas: FalaDoHistorico[] | null = null;
  const indice = new Map(falas.map((f, i) => [f.id, i]));
  for (const v of vindas) {
    if (v.parcial || !v.original.trim()) continue;
    const i = indice.get(v.id);
    const lista = proximas ?? falas;
    if (i === undefined) {
      proximas = proximas ?? [...falas];
      proximas.push({
        id: v.id,
        original: v.original,
        traducao: v.traducao ?? '',
        lang: v.lang,
        quem: v.quem,
        em: agora,
      });
      indice.set(v.id, proximas.length - 1);
      mudou = true;
    } else if (lista[i].original !== v.original || lista[i].traducao !== (v.traducao ?? '')) {
      proximas = proximas ?? [...falas];
      proximas[i] = { ...proximas[i], original: v.original, traducao: v.traducao ?? '' };
      mudou = true;
    }
  }
  if (!mudou || !proximas) return;
  falas = proximas.length > LIMITE_DO_HISTORICO ? proximas.slice(-LIMITE_DO_HISTORICO) : proximas;
  agendarGravacao();
  avisar();
}

/** Apaga o histórico (nova sessão, saiu da captura). */
export function limparHistorico(): void {
  lido = true;
  if (relogio) clearTimeout(relogio);
  relogio = null;
  try {
    localStorage.removeItem(CHAVE_DO_HISTORICO);
  } catch {
    /* nada guardado */
  }
  if (falas.length === 0) return;
  falas = [];
  avisar();
}

export function lerHistorico(): readonly FalaDoHistorico[] {
  ler();
  return falas;
}

function assinar(o: () => void) {
  ouvintes.add(o);
  return () => {
    ouvintes.delete(o);
  };
}

/** O histórico da sessão, ao vivo (as janelas e o painel leem o MESMO). */
export function useHistoricoDaSessao(): readonly FalaDoHistorico[] {
  return useSyncExternalStore(assinar, lerHistorico, lerHistorico);
}

/** Só para os testes: esquece o que está na memória (o próximo uso relê o aparelho). */
export function _reiniciarHistoricoParaTestes(): void {
  if (relogio) clearTimeout(relogio);
  relogio = null;
  falas = [];
  lido = false;
}

/**
 * O HISTÓRICO DA SESSÃO da legenda flutuante v2 (flag `legenda_flutuante_v2`): todas as falas FECHADAS desta captura, com a
 * tradução, para a pessoa voltar ao que passou (a fala some antes de dar para ler; a captura guarda só as últimas).
 *
 * SÓ NO APARELHO, E SÓ DA CONTA DONA. Nada vai ao servidor. Fica na memória e, para sobreviver a um recarregar no meio da
 * captura, numa chave registrada nos CONJUNTOS POR CONTA (`armazensDoAparelhoDaConta.ts`, apagada ao sair, trocar de conta ou
 * excluir). FAIL-CLOSED:
 *  - as falas guardam o DONO (o marcador da conta, `CHAVE_DO_DONO`) de quando entraram; sem dono conhecido, nada é gravado no
 *    aparelho (só a memória da aba); na hora de gravar (o relógio de 800 ms), dono diferente = apaga tudo em vez de gravar;
 *  - ao ler, um guardado de outro dono (ou sem dono) é apagado, nunca mostrado;
 *  - a guarda dos armazéns limpou (`EVENTO_DE_ARMAZENS_LIMPOS`), outra aba trocou o dono ou apagou a chave (`storage`): a
 *    memória e o relógio pendente são esquecidos.
 * É APAGADO COM A SESSÃO: quando a captura começa e quando ela termina, quando a pessoa sai da tela da captura, e um guardado
 * com mais de 12 h é descartado ao ler (uma aba que caiu não deixa conversa velha para trás).
 */
import { useSyncExternalStore } from 'react';

import { CHAVE_DO_DONO, donoDoConjunto, EVENTO_DE_ARMAZENS_LIMPOS } from '../armazensDoAparelhoDaConta';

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
  v: 2;
  em: number;
  /** O marcador da conta dona destas falas. */
  dono: string;
  falas: FalaDoHistorico[];
}

let falas: FalaDoHistorico[] = [];
/** De quem são as falas na memória (o marcador de quando entraram). `null` = de ninguém conhecido: não vão ao aparelho. */
let donoDasFalas: string | null = null;
let lido = false;
let relogio: ReturnType<typeof setTimeout> | null = null;
let escutando = false;
const ouvintes = new Set<() => void>();

function avisar() {
  for (const o of ouvintes) o();
}

const apagarDoAparelho = () => {
  try {
    localStorage.removeItem(CHAVE_DO_HISTORICO);
  } catch {
    /* nada guardado */
  }
};

/** Esquece a memória e o relógio pendente (sem tocar no aparelho). */
function esquecer(): void {
  if (relogio) clearTimeout(relogio);
  relogio = null;
  donoDasFalas = null;
  if (falas.length === 0) return;
  falas = [];
  avisar();
}

/** A guarda dos armazéns limpou, ou outra aba trocou de conta / apagou o histórico: a memória desta aba vai junto. */
function escutar(): void {
  if (escutando || typeof window === 'undefined') return;
  escutando = true;
  window.addEventListener(EVENTO_DE_ARMAZENS_LIMPOS, esquecer);
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === CHAVE_DO_DONO || (e.key === CHAVE_DO_HISTORICO && e.newValue === null)) esquecer();
  });
}

function ler(): void {
  escutar();
  if (lido) return;
  lido = true;
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_DO_HISTORICO) ?? 'null') as Guardado | null;
    if (!bruto) return;
    const dono = donoDoConjunto();
    /* Formato velho, sem dono, de outro dono ou vencido: apaga, nunca mostra. */
    if (
      bruto.v !== 2 ||
      !Array.isArray(bruto.falas) ||
      !dono ||
      bruto.dono !== dono ||
      Date.now() - bruto.em > VALIDADE_DO_HISTORICO_MS
    ) {
      apagarDoAparelho();
      return;
    }
    falas = bruto.falas
      .filter((f) => f && typeof f.id === 'string' && typeof f.original === 'string')
      .slice(-LIMITE_DO_HISTORICO);
    donoDasFalas = dono;
  } catch {
    apagarDoAparelho();
  }
}

function agendarGravacao() {
  if (relogio) return;
  relogio = setTimeout(() => {
    relogio = null;
    const dono = donoDoConjunto();
    /* A conta mudou desde que as falas entraram (saiu, trocou, excluiu): apaga em vez de gravar a conversa da anterior. */
    if (!donoDasFalas || dono !== donoDasFalas) {
      const eraDeAlguem = donoDasFalas !== null;
      apagarDoAparelho();
      if (eraDeAlguem) esquecer();
      return;
    }
    try {
      if (falas.length === 0) apagarDoAparelho();
      else
        localStorage.setItem(
          CHAVE_DO_HISTORICO,
          JSON.stringify({ v: 2, em: Date.now(), dono, falas } satisfies Guardado),
        );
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
  const dono = donoDoConjunto();
  /* As falas na memória são de outra conta (trocou sem o evento chegar): começa do zero. */
  if (falas.length > 0 && donoDasFalas !== dono) esquecer();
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
  donoDasFalas = dono;
  /* Sem dono conhecido (identidade carregando, sem armazenamento): fica só na memória desta aba. */
  if (dono) agendarGravacao();
  avisar();
}

/** Apaga o histórico (a captura começou ou terminou, saiu da captura). */
export function limparHistorico(): void {
  lido = true;
  apagarDoAparelho();
  esquecer();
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
  donoDasFalas = null;
  lido = false;
}

import { useSyncExternalStore } from 'react';

import {
  JEITO_DA_CASA,
  jeitoDe,
  type JeitoDoTema,
  lerPecas,
  OPCOES_DO_JEITO,
  type PecaDoJeito,
  type Pecas,
} from '../../core/sinal/jeitoDoTema';

/**
 * O GOSTO DA PESSOA: as peças do movimento que ela trocou em "Monte o seu" (tela Estilo), a fluidez e o tamanho das partículas.
 * Cada tema traz o jeito dele (`core/sinal/jeitoDoTema.ts`); o que a pessoa escolhe vale por cima, em qualquer tema. Fica neste
 * aparelho: é gosto de tela, não dado de estudo.
 */
export interface Gosto {
  /** Só o que ela trocou; o resto é do tema. */
  pecas: Partial<Pecas>;
  /** 0,2 (seco) a 2,4 (bem fluido). */
  fluidez: number;
  /** 0,7 a 1,8. */
  tamanho: number;
}
const PADRAO: Gosto = { pecas: {}, fluidez: 1, tamanho: 1 };
const CHAVE = 'frasy.particulas';

const entre = (v: unknown, min: number, max: number, reserva: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : reserva;
export function lerGosto(bruto: string | null): Gosto {
  try {
    const g = JSON.parse(bruto ?? '{}') as Partial<Gosto> & { materia?: number };
    /* Até 29/12/2026 a matéria era um número guardado sozinho: os seis primeiros grãos, na mesma ordem. */
    const antigo = g.pecas ? undefined : OPCOES_DO_JEITO.grao[g.materia ?? -1];
    return {
      pecas: lerPecas(antigo ? { grao: antigo } : g.pecas),
      fluidez: entre(g.fluidez, 0.2, 2.4, PADRAO.fluidez),
      tamanho: entre(g.tamanho, 0.7, 1.8, PADRAO.tamanho),
    };
  } catch {
    return PADRAO;
  }
}

let atual: Gosto | null = null;
const ouvintes = new Set<() => void>();
export function gosto(): Gosto {
  if (atual) return atual;
  let bruto: string | null = null;
  try {
    bruto = localStorage.getItem(CHAVE);
  } catch {
    /* sem armazenamento: o padrão */
  }
  return (atual = lerGosto(bruto));
}
export function mudarGosto(parte: Partial<Gosto>): void {
  atual = { ...gosto(), ...parte };
  try {
    localStorage.setItem(CHAVE, JSON.stringify(atual));
  } catch {
    /* sem armazenamento: vale até fechar */
  }
  ouvintes.forEach((f) => f());
}
/** Troca uma peça; escolher a que o tema já usa é voltar a seguir o tema. */
export function escolherPeca<P extends PecaDoJeito>(tema: string | undefined, peca: P, valor: Pecas[P]): void {
  const { [peca]: _antes, ...resto } = gosto().pecas;
  mudarGosto({ pecas: jeitoDe(tema)[peca] === valor ? (resto as Partial<Pecas>) : { ...resto, [peca]: valor } });
}
export const voltarAoJeitoDoTema = (): void => mudarGosto(PADRAO);

export function assinarGosto(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}
export const useGosto = (): Gosto => useSyncExternalStore(assinarGosto, gosto, () => PADRAO);

/** O jeito de se mexer que vale AGORA. Fora do desenho do Sinal, o de sempre. */
export function jeitoAgora(): JeitoDoTema {
  const { theme, visual } = document.documentElement.dataset;
  return visual === 'sinal' ? jeitoDe(theme, gosto().pecas) : JEITO_DA_CASA;
}

/** O que o motor das partículas recebe: o jeito em vigor, com a fluidez e o tamanho da pessoa. */
export function materiaPara(tema: string | undefined, g: Gosto) {
  const { grao, escala, fisica } = jeitoDe(tema, g.pecas);
  return {
    mat: OPCOES_DO_JEITO.grao.indexOf(grao),
    esc: escala * g.tamanho,
    st: { flu: g.fluidez },
    fis: fisica,
  };
}

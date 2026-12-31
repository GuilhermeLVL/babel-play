/**
 * O QUE A LEGENDA FLUTUANTE V2 GUARDA NO APARELHO (openspec `legenda-flutuante-v2`): a escala da letra da lista e a da faixa, o
 * que mostrar (original, tradução ou os dois), o tema e a opacidade do fundo. Fica na chave `CHAVE_DA_LEGENDA_ESTUDO`,
 * registrada nos CONJUNTOS por conta (`armazensDoAparelhoDaConta.ts`): sai ao trocar de conta, ao sair e ao esquecer o
 * navegador. Nada vai ao servidor. As palavras desta sessão ficam só na memória da janela.
 */
import {
  ESCALA,
  FUNDO,
  normalizarEscala,
  normalizarFundo,
  normalizarMostrar,
  normalizarTema,
  type OQueMostrar,
  type TemaDaLegenda,
} from '../../core/legendas/legendaEstudo';

export const CHAVE_DA_LEGENDA_ESTUDO = 'frasy.legendaFlutuanteV2';

export interface PreferenciasDaLegendaEstudo {
  /** A letra da lista (os modos com lista). */
  escala: number;
  /** A letra da faixa (a janela baixa e larga), à parte: lá a letra já nasce grande. */
  escalaDaFaixa: number;
  mostrar: OQueMostrar;
  tema: TemaDaLegenda;
  /** A opacidade do fundo dentro do app (por cima da página). */
  fundo: number;
  /** Os desenhos e as partículas da janela com a cara do tema (`LegendaViva`). Desligados, nem o motor deles liga. */
  desenhos: boolean;
  /** Só a frase: sem partículas, sem lista e sem botões à vista. */
  cinema: boolean;
}

export const PREFERENCIAS_PADRAO: Readonly<PreferenciasDaLegendaEstudo> = Object.freeze({
  escala: ESCALA.padrao,
  escalaDaFaixa: ESCALA.padrao,
  mostrar: 'os-dois',
  tema: 'sistema',
  fundo: FUNDO.padrao,
  desenhos: true,
  cinema: false,
});

function normalizar(
  bruto: Partial<Record<keyof PreferenciasDaLegendaEstudo, unknown>> | null,
): PreferenciasDaLegendaEstudo {
  return {
    escala: normalizarEscala(bruto?.escala),
    escalaDaFaixa: normalizarEscala(bruto?.escalaDaFaixa),
    mostrar: normalizarMostrar(bruto?.mostrar),
    tema: normalizarTema(bruto?.tema),
    fundo: normalizarFundo(bruto?.fundo),
    desenhos: bruto?.desenhos !== false,
    cinema: bruto?.cinema === true,
  };
}

export function lerPreferenciasDaLegendaEstudo(): PreferenciasDaLegendaEstudo {
  try {
    return normalizar(JSON.parse(localStorage.getItem(CHAVE_DA_LEGENDA_ESTUDO) ?? 'null'));
  } catch {
    return { ...PREFERENCIAS_PADRAO };
  }
}

/** Grava o que mudou (o resto fica como estava). */
export function gravarPreferenciasDaLegendaEstudo(
  p: Partial<PreferenciasDaLegendaEstudo>,
): PreferenciasDaLegendaEstudo {
  const juntas = normalizar({ ...lerPreferenciasDaLegendaEstudo(), ...p });
  try {
    localStorage.setItem(CHAVE_DA_LEGENDA_ESTUDO, JSON.stringify(juntas));
  } catch {
    /* sem armazenamento (aba privada, cota): vale só nesta janela */
  }
  return juntas;
}

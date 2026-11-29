/**
 * O QUE A LEGENDA FLUTUANTE V2 GUARDA NO APARELHO (openspec `legenda-flutuante-v2`): só a escala da letra. Fica na chave
 * `CHAVE_DA_LEGENDA_ESTUDO`, registrada nos CONJUNTOS por conta (`armazensDoAparelhoDaConta.ts`): sai ao trocar de conta,
 * ao sair e ao esquecer o navegador. Nada vai ao servidor. As palavras desta sessão ficam só na memória da janela.
 */
import { ESCALA, normalizarEscala } from '../../core/legendas/legendaEstudo';

export const CHAVE_DA_LEGENDA_ESTUDO = 'frasy.legendaFlutuanteV2';

export interface PreferenciasDaLegendaEstudo {
  escala: number;
}

export function lerPreferenciasDaLegendaEstudo(): PreferenciasDaLegendaEstudo {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE_DA_LEGENDA_ESTUDO) ?? 'null') as { escala?: unknown } | null;
    return { escala: normalizarEscala(bruto?.escala) };
  } catch {
    return { escala: ESCALA.padrao };
  }
}

export function gravarPreferenciasDaLegendaEstudo(p: PreferenciasDaLegendaEstudo): void {
  try {
    localStorage.setItem(CHAVE_DA_LEGENDA_ESTUDO, JSON.stringify({ escala: normalizarEscala(p.escala) }));
  } catch {
    /* sem armazenamento (aba privada, cota): a escala vale só nesta janela */
  }
}

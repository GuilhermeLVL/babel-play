import type { Tamanho } from './janelaFlutuante';

/**
 * A FORMA DA JANELA FLUTUANTE COM A CARA DO TEMA (`LegendaViva`), pelo tamanho que a pessoa deixou: `tira` (baixa), `coluna` (em pé),
 * `grande` (larga e alta) e `cartao` (o resto). Puro.
 */
export type FormaDaJanela = 'tira' | 'cartao' | 'coluna' | 'grande';
export function formaDaJanela(m: Tamanho | null): FormaDaJanela {
  if (!m) return 'cartao';
  if (m.altura <= 175) return 'tira';
  if (m.largura <= m.altura * 0.85 && m.altura >= 400) return 'coluna';
  return m.largura >= 680 && m.altura >= 380 ? 'grande' : 'cartao';
}

/** Quantas letras do original a forma aguenta sem a letra ficar pequena demais. */
export function letrasQueCabem(f: FormaDaJanela, m: Tamanho | null): number {
  if (f !== 'tira') return f === 'grande' ? 280 : 200;
  const { largura, altura } = m ?? { largura: 600, altura: 110 };
  const letra = Math.min(34, Math.max(17, altura * 0.14 + largura * 0.01));
  return Math.max(18, Math.floor((largura - 190) / (letra * 0.5)) * (altura >= 130 ? 2 : 1));
}

/** Fala comprida encolhe a letra em degraus, para caber inteira. */
export const encolhe = (letras: number): number => (letras > 170 ? 0.62 : letras > 110 ? 0.76 : letras > 70 ? 0.9 : 1);

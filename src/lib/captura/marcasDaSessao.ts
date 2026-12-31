/**
 * O QUE A PESSOA GRIFOU E ANOTOU NESTA CAPTURA, na janela flutuante ou na tela: o mesmo lugar para as duas. Uma marca é de uma fala inteira ou de
 * uma palavra dela.
 *
 * Fica na memória da aba enquanto a captura roda, como as falas. Ao SALVAR a sessão, vira as anotações da Leitura (`readingAnnotations:<sessão>`,
 * só neste aparelho, um dos conjuntos por conta): aparecem no relatório e no histórico da palavra. Captura descartada ou nova: some.
 */
import { useSyncExternalStore } from 'react';

import { chaveDaPalavraDaSessao } from '../../core/legendas/legendaEstudo';
import { EVENTO_DE_ARMAZENS_LIMPOS } from '../armazensDoAparelhoDaConta';
import { type Anotacao, lerAnotacoes } from '../leitura/anotacaoDaFrase';

export interface AlvoDaMarca {
  falaId: string;
  /** Sem ela, a marca é da fala inteira. */
  palavra?: string;
}
export interface MarcaDaSessao extends AlvoDaMarca {
  grifada: boolean;
  nota: string;
  em: number;
}
export const TETO_DA_NOTA_DA_FALA = 280;

let marcas: ReadonlyMap<string, MarcaDaSessao> = new Map();
const ouvintes = new Set<() => void>();
/** As marcas mexidas nesta aba: só estas podem ser trocadas ou apagadas na sessão guardada. */
const mexidas = new Set<string>();
/** A sessão em que esta captura já foi salva: marcar depois de "Salvar e ficar aqui" continua indo para ela. */
let salvaEm: { sessaoId: string; ids: readonly string[] } | null = null;
const chaveDe = (a: AlvoDaMarca) => `${a.falaId}|${a.palavra ? chaveDaPalavraDaSessao(a.palavra) : ''}`;

function mudar(a: AlvoDaMarca, m: (antes: MarcaDaSessao | undefined) => Pick<MarcaDaSessao, 'grifada' | 'nota'>): void {
  const k = chaveDe(a);
  const antes = marcas.get(k);
  const depois = m(antes);
  const novas = new Map(marcas);
  if (depois.grifada || depois.nota) novas.set(k, { ...a, ...depois, em: antes?.em ?? Date.now() });
  else novas.delete(k);
  marcas = novas;
  mexidas.add(k);
  if (salvaEm) gravar(salvaEm.sessaoId, salvaEm.ids);
  ouvintes.forEach((f) => f());
}

export const alternarGrifo = (a: AlvoDaMarca): void => mudar(a, (m) => ({ grifada: !m?.grifada, nota: m?.nota ?? '' }));
export const anotar = (a: AlvoDaMarca, nota: string): void =>
  mudar(a, (m) => ({ grifada: m?.grifada ?? false, nota: nota.trim().slice(0, TETO_DA_NOTA_DA_FALA) }));
export const marcaDe = (todas: ReadonlyMap<string, MarcaDaSessao>, a: AlvoDaMarca): MarcaDaSessao | undefined =>
  todas.get(chaveDe(a));

/** Captura nova, ou a conta saiu deste aparelho: nada da anterior fica. */
export function esquecerMarcas(): void {
  salvaEm = null;
  mexidas.clear();
  if (!marcas.size) return;
  marcas = new Map();
  ouvintes.forEach((f) => f());
}
if (typeof window !== 'undefined') window.addEventListener(EVENTO_DE_ARMAZENS_LIMPOS, esquecerMarcas);

const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => void ouvintes.delete(f);
};
const ler = () => marcas;
export const useMarcasDaSessao = (): ReadonlyMap<string, MarcaDaSessao> => useSyncExternalStore(assinar, ler, ler);

/** As marcas na forma das anotações da Leitura. `idsNaOrdem` são as falas como foram salvas: a posição é o que liga a marca ao texto. */
export function comoAnotacoes(idsNaOrdem: readonly string[]): Anotacao[] {
  const onde = new Map(idsNaOrdem.map((id, i) => [id, i]));
  return [...marcas.values()].flatMap((m) => {
    const textIndex = onde.get(m.falaId);
    if (textIndex === undefined) return [];
    const base = { textIndex, createdAt: m.em, ...(m.palavra ? { wordText: m.palavra } : {}) };
    return [
      ...(m.grifada ? [{ ...base, id: `cap-g-${chaveDe(m)}`, type: 'highlight' as const, color: 'yellow' }] : []),
      ...(m.nota ? [{ ...base, id: `cap-n-${chaveDe(m)}`, type: 'note' as const, content: m.nota }] : []),
    ];
  });
}

function gravar(sessaoId: string, idsNaOrdem: readonly string[]): void {
  try {
    const trocadas = new Set([...mexidas].flatMap((k) => [`cap-g-${k}`, `cap-n-${k}`]));
    const antes = lerAnotacoes(localStorage.getItem(`readingAnnotations:${sessaoId}`)).filter(
      (a) => !trocadas.has(a.id),
    );
    const todas = [...antes, ...comoAnotacoes(idsNaOrdem)];
    if (todas.length) localStorage.setItem(`readingAnnotations:${sessaoId}`, JSON.stringify(todas));
    else localStorage.removeItem(`readingAnnotations:${sessaoId}`);
  } catch {
    /* sem armazenamento neste navegador: a sessão está salva, só as marcas não ficam */
  }
}

/** A sessão foi salva: as marcas vão junto com ela, somadas às que já houver (captura retomada). */
export function guardarMarcasNaSessao(sessaoId: string, idsNaOrdem: readonly string[]): void {
  salvaEm = { sessaoId, ids: idsNaOrdem };
  if (mexidas.size) gravar(sessaoId, idsNaOrdem);
}

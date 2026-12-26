import { describe, expect, it } from 'vitest';

import type { DefinicaoDeCena } from '../src/lib/historia/motor/boneco';
import { CENAS as TODAS } from '../src/lib/historia/motor/todasAsCenas';

const CENAS: Record<string, DefinicaoDeCena> = TODAS;

/**
 * As cenas animadas, capítulo a capítulo. Um número que falta num movimento vira NaN na placa de vídeo, some com a peça e
 * contamina as cenas seguintes: por isso cada peça é avaliada aqui em vários instantes, antes de chegar à tela.
 */
const NOMES = Object.keys(CENAS).filter((k) => /^[c-n][0-8]$/.test(k));
const INSTANTES = [0, 0.7, 2.3, 5, 11.9];
const PARADO = { ritA: 0, fase: 0, dist: 0, rit: 0, t: 0, g: 1, v: 1 };

describe('cenas da história animada', () => {
  it('os doze capítulos de Alice têm as nove cenas', () => {
    expect(NOMES).toHaveLength(12 * 9);
  });

  it.each(NOMES)('%s: todo número é número, os pais existem e o contorno cabe na folha', (nome) => {
    const cena = CENAS[nome];
    const vistos = new Set<string>();
    for (const t of INSTANTES) {
      const c = cena.cam?.(t);
      if (c) for (const v of Object.values(c)) expect(Number.isFinite(v)).toBe(true);
    }
    for (const p of cena.ps) {
      expect(vistos.has(p.n), `${nome}: a peça ${p.n} se repete`).toBe(false);
      const pai = p.pai as string | undefined;
      if (pai) expect(vistos.has(pai), `${nome}: ${p.n} aparece antes do pai ${pai}`).toBe(true);
      vistos.add(p.n);
      const contorno = (p.p as (number | number[])[]).flat() as number[];
      expect(contorno.length % 2).toBe(0);
      for (const v of [...contorno, ...(p.v ?? []), ...((p.d as number[] | undefined) ?? []), p.L ?? 1]) expect(Number.isFinite(v)).toBe(true);
      for (const t of INSTANTES)
        for (const [k, v] of Object.entries(p.m?.(t, PARADO as never, 1) ?? {}))
          expect(Number.isFinite(v), `${nome}, ${p.n}: ${k} em ${t}s é ${String(v)}`).toBe(true);
    }
  });
});

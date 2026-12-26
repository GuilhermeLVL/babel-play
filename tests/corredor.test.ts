import { describe, expect, it } from 'vitest';

import { andar, faixaAberta, faixaAoLado, passoDaPista } from '../src/core/minigames/corredor';

describe('as contas do Corredor', () => {
  it('a pista aperta a cada três acertos seguidos e tem teto', () => {
    expect([0, 2, 3, 6, 15, 99].map(passoDaPista)).toEqual([1, 1, 1.12, 1.24, 1.6, 1.6]);
  });

  it('a porta chega no tempo do nível, e correndo chega já', () => {
    let d = 1;
    for (let i = 0; i < 70; i++) d = andar(d, 0.1, 7, 1, false);
    expect(d).toBeCloseTo(0, 6);
    expect(andar(1, 0.34, 7, 1, true)).toBe(0);
    expect(andar(0.4, -1, 7, 1, false)).toBe(0.4);
  });

  it('mudar de faixa pula a porta fechada e não sai da pista', () => {
    expect(faixaAoLado(0, 1, [1])).toBe(2);
    expect(faixaAoLado(1, 1, [2])).toBe(1);
    expect(faixaAoLado(0, -1, [])).toBe(0);
  });

  it('quem estava na porta que fechou vai para a aberta mais perto', () => {
    expect(faixaAberta(2, [2])).toBe(1);
    expect(faixaAberta(1, [0])).toBe(1);
    expect(faixaAberta(0, [0, 1])).toBe(2);
  });
});

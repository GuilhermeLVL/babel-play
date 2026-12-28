import { movimentoReduzido } from '../../movimento/reduzido';

/** Em quanto tempo o destaque de uma faixa alcança o ponto novo. */
const DESLIZA_MS = 360;
/**
 * Leva um número de `de` até `para`, chamando `pinta` a cada quadro, e para. Sai depressa e freia (é um retorno, não uma
 * comemoração). Com menos movimento, pinta uma vez no fim. Devolve como parar.
 */
export function deslizar(de: number, para: number, pinta: (v: number) => void): () => void {
  if (de === para || movimentoReduzido()) {
    pinta(para);
    return () => {};
  }
  let quadro = 0;
  let comeco = 0;
  const passo = (agora: number) => {
    comeco ||= agora;
    const u = Math.min(1, (agora - comeco) / DESLIZA_MS);
    pinta(u < 1 ? de + (para - de) * (1 - (1 - u) ** 3) : para);
    quadro = u < 1 ? requestAnimationFrame(passo) : 0;
  };
  pinta(de);
  quadro = requestAnimationFrame(passo);
  return () => cancelAnimationFrame(quadro);
}

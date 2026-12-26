/**
 * O CORREDOR — as contas do jogo, sem tela: em que faixa se passa, quanto a pista aperta e quais portas entram.
 * A distância até a porta vai de 1 (acabou de aparecer) a 0 (é agora).
 */
export const PORTAS = 3;

/** O passo da pista: aperta 12% a cada três acertos seguidos, até o teto de 1,6. Um erro volta ao calmo. */
export const passoDaPista = (seguidas: number): number => 1 + 0.12 * Math.min(5, Math.floor(Math.max(0, seguidas) / 3));

/** A distância depois de `dt` segundos. Correndo (a pessoa confirmou a faixa), o resto do caminho leva um terço de segundo. */
export function andar(distancia: number, dt: number, segundos: number, passo: number, correndo: boolean): number {
  const v = correndo ? 3 : passo / Math.max(1, segundos);
  return Math.max(0, distancia - v * Math.max(0, dt));
}

/** A faixa ao lado, pulando porta fechada; sem vaga daquele lado, fica onde está. */
export function faixaAoLado(faixa: number, lado: -1 | 1, fechadas: readonly number[], quantas = PORTAS): number {
  for (let f = faixa + lado; f >= 0 && f < quantas; f += lado) if (!fechadas.includes(f)) return f;
  return faixa;
}

/** Fechou a porta em que a pessoa estava: ela vai para a aberta mais perto. */
export function faixaAberta(faixa: number, fechadas: readonly number[], quantas = PORTAS): number {
  if (!fechadas.includes(faixa)) return faixa;
  const abertas = Array.from({ length: quantas }, (_, i) => i).filter((i) => !fechadas.includes(i));
  return abertas.sort((a, b) => Math.abs(a - faixa) - Math.abs(b - faixa))[0] ?? faixa;
}

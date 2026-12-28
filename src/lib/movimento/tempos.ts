/**
 * OS TEMPOS E AS CURVAS `--mv-*` de `src/index.css`, para quem anima por código (o WAAPI não lê variável de CSS). Os dois
 * lados têm de dizer o mesmo: `tests/movimentoTempos.test.ts` compara. A regra de uso está em `docs/movimento.md`.
 */
export const TEMPO = { toque: 120, curto: 180, medio: 260, longo: 360 } as const;

export const CURVA = {
  entra: 'cubic-bezier(.22, 1, .36, 1)',
  move: 'cubic-bezier(.25, 1, .5, 1)',
  gaveta: 'cubic-bezier(.32, .72, 0, 1)',
  sai: 'cubic-bezier(.4, 0, 1, 1)',
} as const;

/** Sair leva dois terços de entrar: quem fechou já decidiu, e não espera. */
export const daSaida = (entrada: number): number => Math.round((entrada * 2) / 3);

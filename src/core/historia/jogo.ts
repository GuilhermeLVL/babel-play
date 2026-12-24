import type { EpisodioDaHistoria, PalavraDoEpisodio } from './tipos';

/** Uma rodada do jogo do fim: reconhecer o desenho, ou completar a frase que acabou de ser ouvida. */
export interface RodadaDaHistoria {
  tipo: 'desenho' | 'frase';
  certa: PalavraDoEpisodio;
  opcoes: PalavraDoEpisodio[];
  /** Só em `frase`: o trecho de onde ela saiu. */
  trecho?: number;
}

/** Uma frase maior que isto não cabe no jogo do celular. */
const TETO_DA_FRASE = 150;

function embaralhar<T>(lista: readonly T[], sorteio: () => number): T[] {
  const l = [...lista];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(sorteio() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

const comoPalavra = (p: string) => new RegExp(`(^|[^\\p{L}])(${p})(?!\\p{L})`, 'iu');

/** A frase partida em volta da palavra, ou `null` se ela não está ali. */
export function partirNaPalavra(frase: string, palavra: string): [string, string, string] | null {
  const m = comoPalavra(palavra).exec(frase);
  if (!m) return null;
  const i = m.index + m[1].length;
  return [frase.slice(0, i), frase.slice(i, i + m[2].length), frase.slice(i + m[2].length)];
}

/** O trecho mais curto em que a palavra aparece (-1 se nenhum serve para o jogo). */
export function trechoDaPalavra(e: EpisodioDaHistoria, palavra: string): number {
  return e.trechos.reduce(
    (melhor, t, i) =>
      t.en.length < TETO_DA_FRASE &&
      partirNaPalavra(t.en, palavra) &&
      (melhor < 0 || t.en.length < e.trechos[melhor].en.length)
        ? i
        : melhor,
    -1,
  );
}

/** Cinco rodadas com o que o episódio acabou de contar, alternando desenho e frase, sem repetir palavra. */
export function montarRodadas(e: EpisodioDaHistoria, sorteio: () => number = Math.random): RodadaDaHistoria[] {
  const palavras = embaralhar(e.palavras, sorteio);
  const frases = palavras.filter((p) => trechoDaPalavra(e, p.en) >= 0).slice(0, 2);
  const desenhos = palavras.filter((p) => !frases.includes(p)).slice(0, 3);
  /* Duas palavras podem ter o mesmo desenho ("tears" e "cry"): lado a lado, a pessoa não teria como escolher. */
  const opcoes = (certa: PalavraDoEpisodio) => {
    const escolhidas = [certa];
    for (const p of embaralhar(e.palavras, sorteio))
      if (escolhidas.length < 3 && !escolhidas.some((q) => q.d === p.d)) escolhidas.push(p);
    return embaralhar(escolhidas, sorteio);
  };
  const ordem: [RodadaDaHistoria['tipo'], PalavraDoEpisodio | undefined][] = [
    ['desenho', desenhos[0]],
    ['frase', frases[0]],
    ['desenho', desenhos[1]],
    ['frase', frases[1]],
    ['desenho', desenhos[2]],
  ];
  return ordem.flatMap(([tipo, certa]) =>
    certa
      ? [{ tipo, certa, opcoes: opcoes(certa), ...(tipo === 'frase' ? { trecho: trechoDaPalavra(e, certa.en) } : {}) }]
      : [],
  );
}

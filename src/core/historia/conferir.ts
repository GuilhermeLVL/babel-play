import { type EpisodioDaHistoria, type PacoteDaHistoria, palavrasDoTrecho } from './tipos';

const CENA = /^([c-n][0-8]|porta|desenhos)$/;

function errosDoEpisodio(e: EpisodioDaHistoria, nome: string, desenhos: number, traducao: string): string[] {
  const erros: string[] = [];
  const desenho = (d: number) => Number.isInteger(d) && d >= 0 && d < desenhos;
  e.trechos.forEach((t, i) => {
    const onde = `${nome}, trecho ${i + 1}`;
    const n = palavrasDoTrecho(t.en).length;
    if (!CENA.test(t.cena)) erros.push(`${onde}: cena desconhecida (${t.cena})`);
    if (!t.en || !t.pt) erros.push(`${onde}: sem texto ou sem tradução`);
    if (t.luz && t.luz !== 'dia' && t.luz !== 'noite') erros.push(`${onde}: luz desconhecida (${t.luz})`);
    if (t.bola && t.bola !== 'fina' && t.bola !== 'grande') erros.push(`${onde}: bolinha desconhecida (${t.bola})`);
    if ((t.cena === 'desenhos') !== !!t.desenhos?.length) erros.push(`${onde}: desenhos e cena não combinam`);
    for (const d of t.desenhos ?? []) {
      if (!desenho(d.d)) erros.push(`${onde}: desenho ${d.d} não existe`);
      if (d.palavra >= n) erros.push(`${onde}: a palavra ${d.palavra} do desenho não existe`);
    }
    for (const m of t.momentos ?? []) if (m.palavra >= n) erros.push(`${onde}: a palavra ${m.palavra} não existe`);
    const q = t.interacao;
    if (q?.tipo === 'tocar' && !t.desenhos?.some((d) => d.d === q.d)) erros.push(`${onde}: o alvo não está na tela`);
    if (q?.tipo === 'pescar' && q.opcoes.length < 2) erros.push(`${onde}: faltam opções para pescar`);
    for (const [voz, v] of Object.entries(e.vozes)) {
      if (!v.audio[i]) erros.push(`${onde}: sem áudio (${voz})`);
      const ditas = voz === traducao ? palavrasDoTrecho(t.pt).length : n;
      if (v.tempos[i]?.palavras.length !== ditas) erros.push(`${onde}: os tempos não batem com o texto (${voz})`);
      if (!v.volume[i]) erros.push(`${onde}: sem o volume da voz (${voz})`);
    }
  });
  for (const p of e.palavras) if (!desenho(p.d)) erros.push(`${nome}: a palavra ${p.en} não tem desenho`);
  return erros;
}

/** Tudo o que impediria a história de tocar direito. Vazio = o pacote está inteiro. */
export function errosDoPacote(p: PacoteDaHistoria): string[] {
  if (p?.versao !== 1 || !p.episodios?.length || !p.resumo) return ['o pacote não tem a forma esperada'];
  return [
    ...p.episodios.flatMap((e, i) => errosDoEpisodio(e, `episódio ${i + 1}`, p.desenhos, p.traducao)),
    ...errosDoEpisodio(p.resumo, 'resumo', p.desenhos, p.traducao),
  ];
}

import { useEffect, useMemo, useState } from 'react';

import { nivelCefr } from '../core/learning/cefrWordlist';
import { funcionais } from '../core/leitura/coberturaDoTexto';
import { chavesDeLema, dividirTexto } from '../core/leitura/textoDaLeitura';
import { baseLang } from '../core/texto/idioma';
import { SESSOES_MINIMAS_PARA_NOVA } from '../core/vocabulario/etiquetas';
import { glosaLocal } from '../lib/dicionarioLocal';
import { useConhecimentoDoIdioma } from '../lib/etiquetas/conhecimentoDoIdioma';

export interface PalavraDaCaptura {
  palavra: string;
  chave: string;
  traducao: string;
  frase: string;
  lang: string;
}

/** As falas recentes bastam: a lista é do que acabou de ser dito, não um relatório. */
const FALAS_OLHADAS = 30;
/** Nível básico: sem saber o que a pessoa conhece, "hoje" e "casa" não valem um cartão. */
const BASICO = new Set(['A1', 'A2']);

/** As palavras de uma fala que valem guardar, da mais difícil para a mais fácil. Puro. */
export function palavrasQueValem(
  texto: string,
  lang: string,
  conhecidas: ReadonlySet<string>,
  sabeOQueConhece: boolean,
): { palavra: string; chave: string }[] {
  const base = baseLang(lang);
  const sabidas = funcionais(base);
  const vistas = new Set<string>();
  const lista: { palavra: string; chave: string; peso: number }[] = [];
  for (const p of dividirTexto(texto, base).palavras) {
    const formas = chavesDeLema(p.texto, base);
    if (p.nomeProprio || p.chave.length < 3 || vistas.has(p.chave)) continue;
    if (sabidas.has(p.chave) || formas.some((c) => conhecidas.has(c))) continue;
    let nivel: string | null = null;
    for (const f of [p.chave, ...formas]) nivel ??= nivelCefr(f, base).level;
    if (!sabeOQueConhece && nivel && BASICO.has(nivel)) continue;
    vistas.add(p.chave);
    lista.push({
      palavra: p.texto.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, '').toLocaleLowerCase(base),
      chave: p.chave,
      peso: nivel ? 'A1A2B1B2C1C2'.indexOf(nivel) : 5,
    });
  }
  return lista.sort((a, b) => b.peso - a.peso).map(({ palavra, chave }) => ({ palavra, chave }));
}

/**
 * AS PALAVRAS QUE ACABARAM DE SER DITAS e valem guardar (Ao vivo, desenho do Sinal): fora as do dia a dia, os nomes e as que
 * a pessoa já conhece. Só entram as que o dicionário do APARELHO traduz: nada daqui pede rede de IA nem gasta cota. A mais
 * recente vem primeiro. `sabe` diz se dá para chamá-las de novas para a pessoa (a mesma régua da cobertura).
 */
export function usePalavrasDaCaptura(
  falas: readonly { id: string; originalText: string; lang?: string; isPartial?: boolean }[],
  idiomaPadrao: string,
  nativo: string,
  ligado: boolean,
): { palavras: PalavraDaCaptura[]; sabe: boolean } {
  const conhecimento = useConhecimentoDoIdioma(ligado ? idiomaPadrao : null);
  const sabe = conhecimento.temConta && conhecimento.sessoes >= SESSOES_MINIMAS_PARA_NOVA;
  const prontas = ligado ? falas.filter((f) => !f.isPartial && f.originalText.trim()).slice(-FALAS_OLHADAS) : [];
  const marca = prontas.map((f) => `${f.id}:${f.originalText.length}`).join('|');
  const pedidas = useMemo(() => {
    const vistas = new Map<string, Omit<PalavraDaCaptura, 'traducao'>>();
    for (const f of [...prontas].reverse()) {
      const lang = f.lang || idiomaPadrao;
      if (baseLang(lang) === baseLang(nativo)) continue;
      for (const p of palavrasQueValem(f.originalText, lang, conhecimento.conhecidas, sabe).slice(0, 3))
        if (!vistas.has(p.chave)) vistas.set(p.chave, { ...p, frase: f.originalText, lang });
    }
    return [...vistas.values()];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `marca` resume as falas prontas
  }, [marca, idiomaPadrao, nativo, conhecimento.conhecidas, sabe]);
  const [palavras, setPalavras] = useState<PalavraDaCaptura[]>([]);
  useEffect(() => {
    let vivo = true;
    void Promise.all(
      pedidas.map(async (p) => {
        const a = await glosaLocal(p.palavra, p.lang, nativo).catch(() => null);
        return a && { ...p, traducao: a.glosa };
      }),
    ).then((l) => vivo && setPalavras(l.filter((x): x is PalavraDaCaptura => !!x)));
    return () => {
      vivo = false;
    };
  }, [pedidas, nativo]);
  return { palavras, sabe };
}

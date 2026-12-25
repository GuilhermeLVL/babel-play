import { makeCloze } from '@core';

import { ficharCartao } from '../../../../lib/adicionarAoDeck';
import type { LangConfig } from '../../../../lib/langConfig';
import { resolveWord } from '../../../../lib/vocabWord';

/** Guarda a palavra da história nos cartões, com a frase de onde ela veio. `false` = não entrou (e o aviso já saiu). */
export async function guardarPalavra(
  p: { palavra: string; traducao: string; frase: string; idioma: string },
  config: LangConfig,
): Promise<boolean> {
  const resolved = await resolveWord({ word: p.palavra, context: p.frase, declaredLang: p.idioma, config });
  let jaEstava = false;
  const criados = await ficharCartao({
    word: p.palavra,
    back: p.traducao,
    sentence: p.frase,
    resolved,
    cloze: makeCloze(p.frase, p.palavra),
    aoRepetida: () => {
      jaEstava = true;
    },
  });
  return jaEstava || criados.length > 0;
}

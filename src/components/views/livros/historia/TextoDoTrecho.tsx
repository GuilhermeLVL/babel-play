import { BookmarkCheck, BookmarkPlus } from 'lucide-react';
import React, { useState } from 'react';

import { palavrasDoTrecho, type TrechoDaHistoria } from '../../../../core/historia/tipos';
import { t } from '../../../../lib/i18n';
import type { LangConfig } from '../../../../lib/langConfig';
import { guardarPalavra } from './guardarPalavra';

const NUA = /^[^\p{L}]*([\p{L}][\p{L}’'-]*)/u;

/** O tradutor só desce quando a pessoa toca numa palavra que o episódio não ensina. */
async function traduzir(palavra: string, frase: string, idioma: string, config: LangConfig): Promise<string | null> {
  const [{ buildGateway }, { getActiveProfile }, { consentiuNuvem }, { buildVocabWord }] = await Promise.all([
    import('../../../../gateway'),
    import('../../../../gateway/activeProfile'),
    import('../../../../lib/consentimentoDeNuvem'),
    import('../../../../lib/vocabWord'),
  ]);
  const { vocab } = await buildVocabWord(
    { word: palavra, context: frase, declaredLang: idioma, config },
    buildGateway({ profile: getActiveProfile(), cloudConsent: consentiuNuvem }).mt,
  );
  return vocab.translation || null;
}

/**
 * O TEXTO DO TRECHO: as palavras acendem no instante em que são ditas e a tradução fica embaixo. Tocar numa palavra
 * pausa a história e mostra o que ela quer dizer, com um botão para guardar nos cartões.
 */
export default function TextoDoTrecho({
  trecho,
  idioma,
  ditaAte,
  comTraducao,
  config,
  traducaoConhecida,
  aoTocar,
}: {
  trecho: TrechoDaHistoria;
  idioma: string;
  ditaAte: number;
  comTraducao: boolean;
  config: LangConfig;
  traducaoConhecida: (palavra: string) => string | null;
  aoTocar: () => void;
}) {
  const [palavra, setPalavra] = useState<{ texto: string; pt: string | null; estado: 'indo' | 'ok' | 'falhou' } | null>(
    null,
  );
  const [guardada, setGuardada] = useState(false);
  const fortes = new Set([
    ...(trecho.desenhos ?? []).map((d) => d.palavra),
    ...(trecho.momentos ?? []).map((m) => m.palavra),
  ]);

  const examinar = async (bruta: string) => {
    const texto = NUA.exec(bruta)?.[1].replace(/['’]s$/, '');
    if (!texto) return;
    aoTocar();
    setGuardada(false);
    const conhecida = traducaoConhecida(texto);
    setPalavra({ texto, pt: conhecida, estado: conhecida ? 'ok' : 'indo' });
    if (conhecida) return;
    const pt = await traduzir(texto, trecho.en, idioma, config).catch(() => null);
    setPalavra((p) => (p?.texto === texto ? { texto, pt, estado: pt ? 'ok' : 'falhou' } : p));
  };
  const guardar = async () => {
    if (!palavra?.pt || guardada) return;
    setGuardada(true);
    const ok = await guardarPalavra(
      { palavra: palavra.texto, traducao: palavra.pt, frase: trecho.en, idioma },
      config,
    ).catch(() => false);
    setGuardada(ok);
  };

  return (
    <div className={trecho.en.length > 112 ? 'hq-texto longo' : 'hq-texto'}>
      <p className="hq-original" lang={idioma}>
        {palavrasDoTrecho(trecho.en).map((p, i) => (
          <React.Fragment key={i}>
            <button
              type="button"
              className={[i <= ditaAte && 'dita', fortes.has(i) && 'forte'].filter(Boolean).join(' ') || undefined}
              onClick={() => void examinar(p)}
            >
              {p}
            </button>{' '}
          </React.Fragment>
        ))}
      </p>
      {comTraducao && <p className="hq-traducao">{trecho.pt}</p>}
      {palavra && (
        <p className="hq-palavra" role="status">
          <b lang={idioma}>{palavra.texto}</b>
          <span>
            {palavra.estado === 'indo'
              ? t('Traduzindo')
              : palavra.estado === 'falhou'
                ? t('Sem tradução agora')
                : palavra.pt}
          </span>
          {palavra.pt && (
            <button type="button" className="hq-botao" aria-pressed={guardada} onClick={() => void guardar()}>
              {guardada ? <BookmarkCheck aria-hidden /> : <BookmarkPlus aria-hidden />}{' '}
              {guardada ? t('Nos seus cartões') : t('Guardar nos cartões')}
            </button>
          )}
        </p>
      )}
    </div>
  );
}

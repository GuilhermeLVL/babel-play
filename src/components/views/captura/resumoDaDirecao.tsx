import type { CenarioDeCaptura } from '../../../lib/cenarioDeCaptura';
import { baseLang, langLabel } from '../../../lib/languages';
import { destinoDaTraducao, type PerfilAdaptativoDeIdioma } from '../../../lib/perfilDeIdioma';

/** O que o resumo lê da captura. Os nomes são os da `LiveCapture`, para a chamada ser a mesma. */
export interface DirecaoDaCaptura {
  captureScenario: CenarioDeCaptura;
  autoDetectLang: boolean;
  autoDetectMyLang: boolean;
  idiomaObservado: string;
  sourceLang: string;
  targetLang: string;
  /** O perfil adaptativo, lido NA HORA do desenho (como antes, pelo `ref`). */
  perfilIdioma: { readonly current: PerfilAdaptativoDeIdioma };
}

/**
 * O RESUMO HUMANO da direção da tradução — o fluxo sem jargão, para público leigo. Saiu de
 * `LiveCapture.tsx` (arquivo-deus da `estrutura-por-dominio-proposta`, 3.3) com o mesmo JSX; continua
 * uma FUNÇÃO chamada no desenho, e não um componente, para a árvore do React ficar a mesma.
 */
export function resumoDaDirecao({
  captureScenario,
  autoDetectLang,
  autoDetectMyLang,
  idiomaObservado,
  sourceLang,
  targetLang,
  perfilIdioma,
}: DirecaoDaCaptura) {
  return (
    <>
      {/* C13 — o automático agora DIZ o que descobriu. Antes prometia "é detectado sozinho"
        e nunca mostrava o resultado: numa sessão inteira em português, a tela seguia
        anunciando o idioma configurado enquanto o sistema já sabia a resposta há 40 falas. */}
      {captureScenario === 'media' &&
        (autoDetectLang ? (
          idiomaObservado ? (
            <>
              Detectei <b>{langLabel(idiomaObservado)}</b> no conteúdo (
              {Math.round(perfilIdioma.current.ler().confianca * 100)}% das falas)
              {destinoDaTraducao(idiomaObservado, baseLang(sourceLang)).destino ? (
                <>
                  , legenda em <b>{langLabel(sourceLang)}</b>.
                </>
              ) : (
                <>, o mesmo idioma da legenda: só o original, sem tradução.</>
              )}
            </>
          ) : (
            <>
              O idioma do conteúdo é detectado sozinho (pode até misturar) e tudo vira legenda em{' '}
              <b>{langLabel(sourceLang)}</b>.
            </>
          )
        ) : (
          <>
            Cada fala vira legenda bilíngue em <b>{langLabel(sourceLang)}</b>.
          </>
        ))}
      {captureScenario === 'conversation' && (
        <>
          {idiomaObservado && autoDetectLang && (
            <>
              Eles estão falando <b>{langLabel(idiomaObservado)}</b> ·{' '}
            </>
          )}
          Você lê os outros em <b>{langLabel(sourceLang)}</b> · sua fala aparece{' '}
          {autoDetectMyLang ? (
            <>no idioma da conversa (detectado ao vivo)</>
          ) : (
            <>
              em <b>{langLabel(targetLang)}</b>
            </>
          )}
          .
        </>
      )}
      {captureScenario === 'mic' &&
        (autoDetectMyLang ? (
          <>
            Sua fala é detectada em qualquer idioma e traduzida para <b>{langLabel(targetLang)}</b>.
          </>
        ) : (
          <>
            Sua fala vira texto em <b>{langLabel(sourceLang)}</b> com tradução em <b>{langLabel(targetLang)}</b>.
          </>
        ))}
    </>
  );
}

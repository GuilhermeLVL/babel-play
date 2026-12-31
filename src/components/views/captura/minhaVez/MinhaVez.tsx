import '../../../../styles/minhaVez.css';

import { Snail, Sparkles, Volume2, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { type FalaMinha, paraDizer } from '../../../../core/legendas/minhaVez';
import type { NomeDoJeito } from '../../../../data/apiDoAssistente';
import { useConsentimentoDeNuvem } from '../../../../lib/consentimentoDeNuvem';
import { t } from '../../../../lib/i18n';
import { direcaoDoTexto } from '../../../../lib/languages';
import { perfilProtegido } from '../../../../lib/protecaoDoMenor';
import { fraseDaFalhaDoAssistente } from '../assistente/copyDoAssistente';
import { TextoComOcultas } from '../legendas/TextoComOcultas';
import { useComoDigo } from './useComoDigo';

const rotuloDoJeito = (j: NomeDoJeito): string =>
  j === 'simples' ? t('Mais simples') : j === 'natural' ? t('Natural') : t('Mais formal');

/** O que a captura sabe e o painel não: os idiomas do par, a voz e se o assistente de nuvem existe nesta conta. */
export interface ConfigDaMinhaVez {
  langDaPessoa: string;
  langDaConversa: string;
  /** O plano e a flag dão o "Outros jeitos de dizer". O consentimento é pedido no próprio toque. */
  comJeitos: boolean;
  aoOuvir?: (texto: string, lang: string | undefined, lenta: boolean) => void;
}

/**
 * A SUA VEZ (pedido do dono, 30/12/2026): a pessoa fala no idioma dela e lê, grande, a frase para dizer no idioma da conversa. Fica
 * separada da legenda do que os outros falam. Ouvir no ritmo normal e devagar ajuda na pronúncia; "Outros jeitos de dizer" traz a mesma
 * ideia mais simples, natural e formal, olhando para o assunto da conversa. Serve à janela flutuante e à tela do Ao vivo.
 */
export default function MinhaVez({
  fala,
  contexto,
  config,
  aoFechar,
}: {
  fala: FalaMinha;
  /** As últimas linhas da conversa, para os jeitos caberem no assunto. */
  contexto: string[];
  config: ConfigDaMinhaVez;
  aoFechar?: () => void;
}) {
  const { langDaPessoa, langDaConversa, comJeitos, aoOuvir } = config;
  const base = paraDizer(fala, langDaPessoa, langDaConversa);
  const { estado, pedir, escolhido, escolher } = useComoDigo(fala.id);
  const { consentiu, autorizar } = useConsentimentoDeNuvem();
  const [pedindoPermissao, setPedindoPermissao] = useState(false);
  useEffect(() => {
    setPedindoPermissao(false);
  }, [fala.id]);
  const jeitos = estado.estado === 'ok' ? estado.jeitos : [];
  const jeito = jeitos.find((j) => j.jeito === escolhido);
  const dizer = jeito?.texto ?? base.dizer;
  const embaixo = jeito?.traducao ?? base.pensei;

  const buscar = () => void pedir({ minhaFala: fala.original, lang: langDaConversa, langDaPessoa, contexto });
  const pedirJeitos = () => {
    if (consentiu) buscar();
    else setPedindoPermissao(true);
  };
  const autorizarEPedir = async () => {
    if (await autorizar()) buscar();
    setPedindoPermissao(false);
  };

  return (
    <section className="mv" aria-label={t('Sua vez de falar')} data-parcial={fala.parcial ? '' : undefined}>
      <header>
        <b>{base.jaFalou ? t('Você disse') : t('Diga assim')}</b>
        {fala.parcial && <span className="mv-ouvindo">{t('ouvindo você…')}</span>}
        {aoFechar && (
          <button type="button" className="mv-ic" aria-label={t('Fechar a sua vez')} onClick={aoFechar}>
            <X aria-hidden />
          </button>
        )}
      </header>
      <p
        className="mv-dizer"
        lang={base.langDizer}
        dir={direcaoDoTexto(base.langDizer)}
        data-espera={dizer ? undefined : ''}
      >
        {dizer ? <TextoComOcultas texto={dizer} /> : fala.parcial ? '…' : t('Traduzindo…')}
      </p>
      {embaixo && (
        <p className="mv-pensei" lang={langDaPessoa}>
          <TextoComOcultas texto={embaixo} />
        </p>
      )}
      {jeitos.length > 0 && (
        <div className="mv-jeitos" role="group" aria-label={t('Jeitos de dizer')}>
          <button type="button" aria-pressed={!jeito} onClick={() => escolher(null)}>
            {base.jaFalou ? t('O seu') : t('Tradução')}
          </button>
          {jeitos.map((j) => (
            <button key={j.jeito} type="button" aria-pressed={j === jeito} onClick={() => escolher(j.jeito)}>
              {rotuloDoJeito(j.jeito)}
            </button>
          ))}
        </div>
      )}
      {dizer && !fala.parcial && (
        <div className="mv-acoes">
          {aoOuvir && (
            <>
              <button type="button" onClick={() => aoOuvir(dizer, base.langDizer, false)}>
                <Volume2 aria-hidden /> {t('Ouvir')}
              </button>
              <button type="button" onClick={() => aoOuvir(dizer, base.langDizer, true)}>
                <Snail aria-hidden /> {t('Devagar')}
              </button>
            </>
          )}
          {comJeitos && !jeitos.length && !pedindoPermissao && (
            <button type="button" className="mv-mais" disabled={estado.estado === 'pensando'} onClick={pedirJeitos}>
              <Sparkles aria-hidden /> {estado.estado === 'pensando' ? t('Pensando…') : t('Outros jeitos de dizer')}
            </button>
          )}
        </div>
      )}
      {pedindoPermissao && (
        <div className="mv-acoes">
          <p className="mv-nota">
            {t('A sua fala e as duas linhas antes dela vão para a IA na nuvem. Nada fica guardado lá.')}
          </p>
          <button type="button" className="mv-mais" onClick={() => void autorizarEPedir()}>
            {t('Permitir')}
          </button>
          <button type="button" onClick={() => setPedindoPermissao(false)}>
            {t('Agora não')}
          </button>
        </div>
      )}
      {estado.estado === 'erro' && (
        <p className="mv-nota" role="status">
          {fraseDaFalhaDoAssistente(estado.motivo, perfilProtegido())}
        </p>
      )}
    </section>
  );
}

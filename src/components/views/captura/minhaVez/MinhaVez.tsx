import '../../../../styles/minhaVez.css';

import { Shapes, Snail, Sparkles, Volume2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { frasePronta } from '../../../../core/legendas/fala/frasesProntas';
import { type FalaMinha, paraDizer } from '../../../../core/legendas/minhaVez';
import { versoesDaFala } from '../../../../core/legendas/outrosJeitos';
import { useConsentimentoDeNuvem } from '../../../../lib/consentimentoDeNuvem';
import { t } from '../../../../lib/i18n';
import { direcaoDoTexto } from '../../../../lib/languages';
import { perfilProtegido } from '../../../../lib/protecaoDoMenor';
import { fraseDaFalhaDoAssistente } from '../assistente/copyDoAssistente';
import { TextoComOcultas } from '../legendas/TextoComOcultas';
import { type NomeDoJeitoNaTela, useComoDigo } from './useComoDigo';

const rotuloDoJeito = (j: NomeDoJeitoNaTela): string =>
  j === 'partes'
    ? t('Em partes')
    : j === 'simples'
      ? t('Mais simples')
      : j === 'natural'
        ? t('Natural')
        : t('Mais formal');

/** O que a captura sabe e o painel não: os idiomas do par, a voz e se o assistente de nuvem existe nesta conta. */
export interface ConfigDaMinhaVez {
  langDaPessoa: string;
  langDaConversa: string;
  /** O plano e a flag dão os jeitos COM IA. Os do aparelho não dependem disto. O consentimento é pedido no próprio toque. */
  comJeitos: boolean;
  aoOuvir?: (texto: string, lang: string | undefined, lenta: boolean) => void;
}

/**
 * A SUA VEZ (pedido do dono, 30/12/2026): a pessoa fala no idioma dela e lê, grande, a frase para dizer no idioma da conversa. Fica
 * separada da legenda do que os outros falam. Ouvir no ritmo normal e devagar ajuda na pronúncia; "Outros jeitos de dizer" traz a mesma
 * ideia em frases curtas, no jeito natural e no formal, no próprio aparelho; com IA, só para quem pede. Serve à janela flutuante e à tela do Ao vivo.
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
  const { estado, jeitos, escolhido, comIa, escolher, pedirNoAparelho, pedirComIa } = useComoDigo(fala.id);
  const { consentiu, autorizar } = useConsentimentoDeNuvem();
  const [pedindoPermissao, setPedindoPermissao] = useState(false);
  useEffect(() => setPedindoPermissao(false), [fala.id]);
  const jeito = jeitos.find((j) => j.jeito === escolhido);
  const dizer = jeito?.texto ?? base.dizer;
  const embaixo = jeito?.traducao ?? base.pensei;
  const paraOuvir = dizer.replace(/\n/g, ' ');
  const ocupado = estado === 'pensando' || estado === 'preparando';
  /* Só oferece o que muda alguma coisa: "Bom dia" não tem outro jeito que valha um botão. */
  const temNoAparelho = useMemo(
    () =>
      !base.jaFalou &&
      !fala.parcial &&
      (versoesDaFala(fala.original, langDaPessoa).length > 0 ||
        !!frasePronta(fala.original, langDaPessoa, langDaConversa)),
    [base.jaFalou, fala.parcial, fala.original, langDaPessoa, langDaConversa],
  );

  const pedido = { minhaFala: fala.original, lang: langDaConversa, langDaPessoa, contexto, naTela: base.dizer };
  const pedirIa = () => {
    if (consentiu) void pedirComIa(pedido);
    else setPedindoPermissao(true);
  };
  const autorizarEPedir = async () => {
    if (await autorizar()) void pedirComIa(pedido);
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
              <button type="button" onClick={() => aoOuvir(paraOuvir, base.langDizer, false)}>
                <Volume2 aria-hidden /> {t('Ouvir')}
              </button>
              <button type="button" onClick={() => aoOuvir(paraOuvir, base.langDizer, true)}>
                <Snail aria-hidden /> {t('Devagar')}
              </button>
            </>
          )}
          {temNoAparelho && !jeitos.length && estado !== 'ok' && (
            <button type="button" className="mv-mais" disabled={ocupado} onClick={() => void pedirNoAparelho(pedido)}>
              <Shapes aria-hidden /> {ocupado ? t('Preparando…') : t('Outros jeitos de dizer')}
            </button>
          )}
          {temNoAparelho && estado === 'ok' && !jeitos.length && (
            <span className="mv-nota">{t('A tradução já é o melhor jeito.')}</span>
          )}
          {comJeitos && !comIa && (jeitos.length > 0 || !temNoAparelho) && !pedindoPermissao && (
            <button type="button" disabled={ocupado} onClick={pedirIa}>
              <Sparkles aria-hidden /> {ocupado ? t('Pensando…') : t('Mais jeitos com IA')}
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
      {estado === 'preparando' && (
        <p className="mv-nota" role="status">
          {t('Baixando o tradutor deste idioma. É só na primeira vez.')}
        </p>
      )}
      {typeof estado === 'object' && (
        <p className="mv-nota" role="status">
          {estado.erro === 'sem_tradutor'
            ? t('Este idioma ainda não tem tradutor neste aparelho.')
            : fraseDaFalhaDoAssistente(estado.erro, perfilProtegido())}
        </p>
      )}
    </section>
  );
}

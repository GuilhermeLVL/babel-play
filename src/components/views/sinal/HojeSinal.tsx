import React, { type ReactNode } from 'react';

import type { ResumoDosCartoes } from '../../../core/learning/resumoDosCartoes';
import {
  diasAPartirDeAmanha,
  type Hoje,
  porcentoDeLembradas,
  proximaAbertura,
} from '../../../lib/cartoes/estadoDeHoje';
import { numero, t, tp } from '../../../lib/i18n';
import type { OpcoesDaRevisao } from '../../../lib/revisao/preferencias';
import { guia } from '../../../lib/sinal/guia';
import { diaCurto } from '../cartoes/pecas';
import CenaDosCartoes from './CenaDosCartoes';
import { Item, Numeros, Painel } from './pecas';

/** Quantas voltam em cada um dos próximos sete dias. */
export function SemanaSinal({ previsao, inicioDoDia }: { previsao: readonly number[]; inicioDoDia: number }) {
  const dias = previsao.slice(1, 8);
  const maior = Math.max(1, ...dias);
  const nomes = diasAPartirDeAmanha(inicioDoDia, dias.length);
  return (
    <ol className="st-sem" aria-label={t('Quantas palavras voltam nos próximos sete dias')}>
      {dias.map((n, i) => (
        <li key={i}>
          <i style={{ '--h': `${(n / maior) * 100}%` } as React.CSSProperties} aria-hidden />
          <b>{numero(n)}</b>
          {i === 0 ? t('amanhã') : diaCurto(nomes[i])}
        </li>
      ))}
    </ol>
  );
}

/**
 * CARTÕES, HOJE (flag `visual_sinal`; protótipo "Frasy Sinal"): a palavra que está para sumir, quantas querem voltar e um
 * botão. O que a tela de antes espalhava (origem, limites, semana, memória, trazer e levar) mora em "Próximos dias e
 * gravações" e em "Opções", a um toque.
 */
export default function HojeSinal({
  resumo,
  dia,
  total,
  opcoes,
  sequencia,
  origem,
  dificeis,
  aoEstudar,
  aoPraticar,
  aoTipo,
  aoJogar,
  aoCapturar,
  aoTrazerDoAnki,
  aoTrilha,
  aoAjustes,
  aoResto,
  aoMais,
  aoMemoria,
}: {
  resumo: ResumoDosCartoes | null;
  dia: Hoje;
  /** Cartões do conteúdo escolhido. */
  total: number;
  opcoes: OpcoesDaRevisao;
  sequencia: number | null;
  /** A escolha de onde vêm as palavras (o catálogo de conteúdo do app). */
  origem: ReactNode;
  dificeis: number;
  aoEstudar: (p?: { limite?: number; livre?: boolean; soDificeis?: boolean; soNovas?: boolean }) => void;
  aoPraticar: () => void;
  aoTipo: (tipo: OpcoesDaRevisao['tipo']) => void;
  aoJogar: () => void;
  aoCapturar: () => void;
  aoTrazerDoAnki: () => void;
  aoTrilha: () => void;
  aoAjustes: () => void;
  aoResto: () => void;
  /** Palavra nova, trazer e levar, atalhos: a folha de sempre. */
  aoMais: () => void;
  aoMemoria: () => void;
}) {
  const vazio = dia.estado === 'vazio' || !resumo;
  const quantas = dia.rodada || dia.vencem;
  const feito = !vazio && dia.vencem === 0;
  const proxima = resumo ? proximaAbertura(resumo.previsao) : null;
  const lembradas = resumo ? porcentoDeLembradas(resumo.retencao.d7) : null;

  const titulo = vazio
    ? t('Suas palavras aparecem aqui.')
    : dia.tetoDeHoje
      ? t('Por hoje, chega.')
      : feito
        ? t('Tudo em dia.')
        : tp(quantas, '{n} palavra quer voltar.', '{n} palavras querem voltar.', { n: numero(quantas) });
  const frase = vazio
    ? t('Toque numa palavra de qualquer legenda e ela vira um cartão, com a frase de onde veio.')
    : dia.tetoDeHoje
      ? t('Você chegou ao limite de hoje. {n} esperam para amanhã, sem pressa.', { n: numero(dia.vencem) })
      : feito
        ? proxima
          ? proxima.emDias === 1
            ? tp(proxima.n, 'Amanhã volta {n}.', 'Amanhã voltam {n}.', { n: numero(proxima.n) })
            : t('A próxima volta em {dias} dias.', { dias: proxima.emDias })
          : t('Nada volta nos próximos 30 dias.')
        : t('Veja a palavra, tente lembrar e diga como foi. Quanto mais borrada, mais perto de sumir da memória.');

  const jeitos: [string, string, () => void][] = vazio
    ? [
        ['capturar', t('Legendar algo agora'), aoCapturar],
        ['anki', t('Trazer do Anki'), aoTrazerDoAnki],
        ['trilha', t('Jogar com a Trilha'), aoTrilha],
      ]
    : feito
      ? [
          ['jogar', t('Jogar com elas'), aoJogar],
          ['livre', t('Rever fora da agenda'), () => aoEstudar({ livre: true })],
        ]
      : [
          ['digitar', t('Escrever a tradução'), () => aoTipo('digitar')],
          ['escolha', t('Completar a frase'), () => aoTipo('escolha')],
          ['outro', t('Ouvir e escrever'), aoPraticar],
        ];

  return (
    <>
      <CenaDosCartoes className="st-cena-cheia" hoje={feito || vazio ? 0 : quantas} total={vazio ? 0 : total} />
      <div className="st-pe-centro" data-testid="hoje-sinal" data-estado={dia.estado}>
        <h1>{titulo}</h1>
        <p>{frase}</p>
        {vazio ? (
          <button type="button" className="st-b g" onClick={aoCapturar}>
            {t('Começar uma captura')}
          </button>
        ) : dia.tetoDeHoje ? (
          <button type="button" className="st-b g" onClick={aoAjustes}>
            {t('Mudar o limite do dia')}
          </button>
        ) : feito ? (
          <button type="button" className="st-b g" onClick={aoPraticar}>
            {t('Praticar mesmo assim')}
          </button>
        ) : (
          <button
            type="button"
            className="st-b g"
            data-testid="comecar-revisao"
            onClick={() => aoEstudar()}
            {...guia('cartoes-comecar', t('Toque para começar'), { espera: 11 })}
          >
            {t('Começar')}
          </button>
        )}
        <p className="st-sm">{vazio ? t('Ou comece de outro jeito') : t('Ou revise de outro jeito')}</p>
        <div className="st-chs">
          {(vazio ? jeitos.slice(1) : jeitos).map(([id, rotulo, acao]) => (
            <button key={id} type="button" data-jeito={id} onClick={acao}>
              {rotulo}
            </button>
          ))}
        </div>
        <Painel rotulo={t('Próximos dias e gravações')} nome="proximos-dias">
          <h3>{t('De onde vêm as palavras')}</h3>
          {origem}
          {!vazio && resumo && (
            <>
              <h3>{t('Próximos 7 dias')}</h3>
              <SemanaSinal previsao={resumo.previsao} inicioDoDia={resumo.inicioDoDia} />
              <Numeros
                itens={[
                  [tp(sequencia ?? 0, '{n} dia', '{n} dias'), t('de sequência')],
                  lembradas !== null && [`${lembradas}%`, t('lembradas na semana')],
                ]}
              />
              <Item detalhe={t('{n} novas por dia', { n: opcoes.novas })} aoClicar={aoAjustes}>
                {t('Ajustes da revisão')}
              </Item>
              {dia.vencem > dia.rodada && (
                <Item detalhe={tp(dia.vencem - dia.rodada, '{n} esperando', '{n} esperando')} aoClicar={aoResto}>
                  {t('E o resto?')}
                </Item>
              )}
              {dificeis > 0 && (
                <Item detalhe={numero(dificeis)} aoClicar={() => aoEstudar({ livre: true, soDificeis: true })}>
                  {t('Só as que mais escapam')}
                </Item>
              )}
              <Item aoClicar={aoMemoria}>{t('Ver a memória')}</Item>
            </>
          )}
          <Item aoClicar={aoMais}>{t('Palavra nova, Anki e exportar')}</Item>
        </Painel>
      </div>
    </>
  );
}

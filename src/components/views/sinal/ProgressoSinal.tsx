import React, { type ReactNode, useMemo, useState } from 'react';

import { chanceDeLembrar } from '../../../core/learning/estadoDoCartao';
import { numero, t, tp } from '../../../lib/i18n';
import { cabeNoPalco } from '../../../lib/sinal/cenas';
import type { VocabCard } from '../../../types';
import CenaSinal from '../../sinal/CenaSinal';
import CurvaDaMemoria from '../estatisticas/CurvaDaMemoria';
import MinutosEmParticulas from '../estatisticas/MinutosEmParticulas';
import type { PainelDoQuest } from '../estatisticas/quest/EstatisticasDoQuest';
import { Filtros, Item, Numeros, Painel, Seg, TelaSinal, useJanelaEstreita } from './pecas';

type Grafico = 'minutos' | 'memoria' | 'palavras';
type Periodo = 7 | 14 | 30 | 90;
export interface DiaDoProgresso {
  /** "ter · 24 dez". */
  rotulo: string;
  min: number;
  /** O que foi feito no dia: o jogo ou a revisão, e quantos minutos. */
  feito: readonly (readonly [nome: string, min: number])[];
}

/** Abaixo disto a palavra ainda não é firme. */
const FIRME = 0.6;

/**
 * PROGRESSO NO DESENHO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal"): três gráficos de partículas, um por vez, do
 * tamanho da tela, e o que eles dizem no pé. O calendário, as revisões da semana, o acerto por jogo, os níveis, a meta e as
 * tabelas continuam em "Mais números", com as mesmas contas (`Estatisticas.tsx`).
 */
export default function ProgressoSinal({
  dias,
  meta,
  sequencia,
  cartoes,
  outros,
  periodo,
  aoTrocarPeriodo,
  aoCapturar,
  aoRevisar,
  aoExportarCsv,
  aoImprimir,
  anuncio,
  comecando = null,
  aoLer,
  aoJogar,
}: {
  dias: readonly DiaDoProgresso[];
  meta: number;
  sequencia: number;
  cartoes: readonly VocabCard[];
  /** Os outros painéis de sempre, um por vez. */
  outros: readonly PainelDoQuest[];
  periodo: Periodo;
  aoTrocarPeriodo: (p: Periodo) => void;
  aoCapturar: () => void;
  aoRevisar: () => void;
  aoExportarCsv: () => void;
  aoImprimir: () => void;
  anuncio?: ReactNode;
  /** Quem ainda não estudou nada: quantas gravações e quantas palavras já tem. */
  comecando?: { sessoes: number; palavras: number } | null;
  aoLer: () => void;
  aoJogar: () => void;
}) {
  const [grafico, setGrafico] = useState<Grafico>('minutos');
  const [outro, setOutro] = useState<string | null>(null);
  const extra = outros.find((o) => o.id === outro);
  if (comecando)
    return (
      <TelaSinal nome="progresso" data-testid="progresso-do-sinal" barra={null}>
        <PrimeirosPassos {...comecando} aoCapturar={aoCapturar} aoLer={aoLer} aoJogar={aoJogar} />
        {anuncio}
      </TelaSinal>
    );
  return (
    <TelaSinal
      nome="progresso"
      data-testid="progresso-do-sinal"
      barra={
        <>
          <Seg<Grafico>
            rotulo={t('Gráfico')}
            valor={extra ? null : grafico}
            aoTrocar={(g) => {
              setOutro(null);
              setGrafico(g);
            }}
            opcoes={[
              { id: 'minutos', rotulo: t('Minutos') },
              { id: 'memoria', rotulo: t('Memória') },
              { id: 'palavras', rotulo: t('Palavras') },
            ]}
          />
          <Painel rotulo={t('Mais números')} classe="st-lk e" nome="mais-numeros">
            <h3>{t('Período')}</h3>
            <Filtros<string>
              rotulo={t('Período')}
              valor={String(periodo)}
              aoTrocar={(p) => aoTrocarPeriodo(Number(p) as Periodo)}
              opcoes={(['7', '14', '30', '90'] as const).map((id) => ({
                id,
                rotulo: t('{n} dias', { n: id }),
              }))}
            />
            <h3>{t('Ver')}</h3>
            {outros.map((o) => (
              <Item key={o.id} aoClicar={() => setOutro(o.id)}>
                {o.titulo ?? o.aba}
              </Item>
            ))}
            <h3>{t('Levar')}</h3>
            <Item aoClicar={aoExportarCsv}>{t('Baixar planilha (CSV)')}</Item>
            <Item aoClicar={aoImprimir}>{t('Imprimir ou salvar em PDF')}</Item>
          </Painel>
        </>
      }
    >
      {extra ? (
        <Outro painel={extra} />
      ) : grafico === 'minutos' ? (
        <Minutos key={periodo} dias={dias} meta={meta} sequencia={sequencia} aoCapturar={aoCapturar} />
      ) : grafico === 'memoria' ? (
        <CurvaDaMemoria cartoes={[...cartoes]} />
      ) : (
        <Mapa cartoes={cartoes} aoRevisar={aoRevisar} />
      )}
      {anuncio}
    </TelaSinal>
  );
}

/** Quantas palavras fazem a primeira rodada: o mínimo dos jogos. */
const PALAVRAS_PARA_COMECAR = 5;

/**
 * O PRIMEIRO DIA. Um gráfico sem dado não ajuda ninguém: aqui estão os três passos que o enchem, o que já foi feito e um botão, o do
 * passo que falta. Some sozinho na primeira resposta.
 */
function PrimeirosPassos({
  sessoes,
  palavras,
  aoCapturar,
  aoLer,
  aoJogar,
}: {
  sessoes: number;
  palavras: number;
  aoCapturar: () => void;
  aoLer: () => void;
  aoJogar: () => void;
}) {
  const passos = [
    { nome: t('Ouvir ou ler algo no idioma'), atual: Math.min(1, sessoes || palavras), alvo: 1 },
    {
      nome: t('Guardar {n} palavras: toque nelas na legenda ou no livro', { n: PALAVRAS_PARA_COMECAR }),
      atual: Math.min(PALAVRAS_PARA_COMECAR, palavras),
      alvo: PALAVRAS_PARA_COMECAR,
    },
    { nome: t('Jogar uma rodada com elas'), atual: 0, alvo: 1 },
  ];
  const prontas = palavras >= PALAVRAS_PARA_COMECAR;
  return (
    <div className="st-grafico-e-pe">
      <CenaSinal
        className="st-cena-cheia"
        cena={prontas ? { tipo: 'objeto', nome: 'controle' } : { tipo: 'objeto', nome: 'fone', momento: 'vazio' }}
      />
      <div className="st-pe st-comeco" data-testid="progresso-primeiros-passos">
        <div>
          <h1>{prontas ? t('Falta só uma rodada.') : t('O seu progresso começa aqui.')}</h1>
          <div className="st-ac">
            {prontas ? (
              <button type="button" className="st-b" onClick={aoJogar}>
                {t('Jogar agora')}
              </button>
            ) : (
              <>
                <button type="button" className="st-b" onClick={aoCapturar}>
                  {t('Ouvir 5 minutos agora')}
                </button>
                <button type="button" className="st-b o" onClick={aoLer}>
                  {t('Ler um livro')}
                </button>
              </>
            )}
          </div>
        </div>
        <ol className="s-missoes">
          {passos.map((p) => (
            <li key={p.nome} data-feita={p.atual >= p.alvo || undefined}>
              <b>{p.nome}</b>
              <span>
                {p.atual}/{p.alvo}
              </span>
              <i style={{ '--feito': p.atual / p.alvo } as React.CSSProperties} aria-hidden="true" />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Minutos({
  dias,
  meta,
  sequencia,
  aoCapturar,
}: {
  dias: readonly DiaDoProgresso[];
  meta: number;
  sequencia: number;
  aoCapturar: () => void;
}) {
  const [sel, setSel] = useState(dias.length - 1);
  const d = dias[sel];
  const hoje = sel === dias.length - 1;
  const soma = dias.reduce((a, x) => a + x.min, 0);
  const naMeta = dias.filter((x) => x.min >= meta).length;
  const quando = d.rotulo.replace(/^.*· /, '');
  return (
    <div className="st-grafico-e-pe">
      <MinutosEmParticulas dados={[...dias]} meta={meta} sel={sel} aoEscolher={setSel} />
      <div className="st-pe">
        <div>
          <h1 aria-live="polite">
            {d.min > 0 ? (
              <>
                <span className="st-my">{tp(d.min, '{n} minuto', '{n} minutos', { n: numero(d.min) })}</span>{' '}
                {hoje ? t('hoje.') : t('em {dia}.', { dia: quando })}
              </>
            ) : hoje ? (
              t('Nada hoje, ainda.')
            ) : (
              t('Nada em {dia}. Acontece.', { dia: quando })
            )}
          </h1>
          <Numeros
            itens={[
              [t('{n} min', { n: numero(soma) }), t('em {n} dias', { n: dias.length })],
              [naMeta, t('dias na meta de {n}', { n: meta })],
              [tp(sequencia, '{n} dia', '{n} dias'), t('de sequência')],
            ]}
          />
        </div>
        <div>
          {d.feito.length > 0 ? (
            <ul className="st-feito">
              {d.feito.map(([nome, min]) => (
                <li key={nome}>
                  {nome}
                  <span>{min ? t('{n} min', { n: numero(min) }) : t('menos de 1 min')}</span>
                </li>
              ))}
            </ul>
          ) : (
            hoje && (
              <button type="button" className="st-b" onClick={aoCapturar}>
                {t('Ouvir 5 minutos agora')}
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}

/** Um sorteio que dá sempre o mesmo resultado para as mesmas palavras: o mapa não muda de lugar a cada visita. */
const sorteio = (semente: number) => () => {
  semente = (semente * 1664525 + 1013904223) >>> 0;
  return semente / 4294967296;
};

/** Onde cada palavra fica: longe das outras, dentro do espaço, com folga para o nome embaixo. */
function lugares(palavras: readonly string[], largo: number): [number, number][] {
  const r = sorteio(palavras.join('').length * 7919 + (palavras[0]?.charCodeAt(0) ?? 1));
  const feitos: [number, number][] = [];
  for (let i = 0; i < palavras.length; i++) {
    let melhor: [number, number] = [0.5, 0.5];
    let maior = -1;
    for (let k = 0; k < 40; k++) {
      const p: [number, number] = [0.04 + r() * 0.92, 0.08 + r() * 0.74];
      const d = Math.min(9, ...feitos.map(([x, y]) => Math.hypot((x - p[0]) * largo, (y - p[1]) * 1.25)));
      if (d > maior) {
        maior = d;
        melhor = p;
      }
    }
    feitos.push(melhor);
  }
  return feitos;
}

/** O MAPA DAS PALAVRAS: cada uma é um punhado de pontos, maior e mais aceso quanto mais firme na memória. */
function Mapa({ cartoes, aoRevisar }: { cartoes: readonly VocabCard[]; aoRevisar: () => void }) {
  const estreita = useJanelaEstreita();
  const [aberta, setAberta] = useState<string | null>(null);
  const [agora] = useState(() => Date.now());
  const todas = useMemo(
    () => cartoes.filter((c) => c.inDeck).map((c) => ({ c, f: chanceDeLembrar(c, agora) ?? 0 })),
    [cartoes, agora],
  );
  const noMapa = useMemo(() => {
    /* metade das mais firmes e metade das que estão sumindo: as duas pontas contam a história */
    const ordem = [...todas].sort((a, b) => b.f - a.f);
    const cabem = estreita ? 11 : 20;
    return ordem.length <= cabem
      ? ordem
      : [...ordem.slice(0, Math.ceil(cabem / 2)), ...ordem.slice(-Math.floor(cabem / 2))];
  }, [todas, estreita]);
  const onde = useMemo(
    () =>
      lugares(
        noMapa.map((x) => x.c.word),
        estreita ? 1 : 2.9,
      ),
    [noMapa, estreita],
  );
  const firmes = todas.filter((x) => x.f >= FIRME).length;
  const z = todas.find((x) => x.c.id === aberta);

  if (!todas.length)
    return (
      <>
        <CenaSinal className="st-cena-cheia" cena={{ tipo: 'objeto', nome: 'fone', momento: 'vazio' }} />
        <div className="st-pe">
          <h1>{t('As palavras que você guardar aparecem neste mapa.')}</h1>
        </div>
      </>
    );
  if (z) {
    const dias = z.c.dueAtMs ? Math.ceil((z.c.dueAtMs - agora) / 86_400_000) : 0;
    return (
      <div className="st-grafico-e-pe">
        <CenaSinal
          className="st-cena-cheia"
          cena={cabeNoPalco(z.c.word) ? { tipo: 'texto', texto: z.c.word, borrao: (1 - z.f) * 0.8 } : { tipo: 'onda' }}
        />
        <div className="st-pe">
          <div>
            <h1>
              <span lang={z.c.srcLang || undefined}>{z.c.word}</span>, <span className="st-my">{z.c.translation}</span>
            </h1>
            <Numeros
              itens={[
                [`${Math.round(z.f * 100)}%`, t('de firmeza')],
                [
                  dias <= 0 ? t('hoje') : dias === 1 ? t('amanhã') : t('em {n} dias', { n: dias }),
                  t('próxima revisão'),
                ],
              ]}
            />
          </div>
          <div className="st-acoes">
            <button type="button" className="st-b" onClick={() => setAberta(null)}>
              {t('Voltar ao mapa')}
            </button>
            <button type="button" className="st-b o" onClick={aoRevisar}>
              {t('Revisar')}
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="st-grafico-e-pe">
      <div className="st-mapa">
        <CenaSinal
          className="st-cena-do-mapa"
          cena={{
            tipo: 'mapa',
            pontos: noMapa.map((x, i) => [
              Math.round(onde[i][0] * 1000) / 1000,
              Math.round(onde[i][1] * 1000) / 1000,
              Math.round(x.f * 100) / 100,
            ]),
          }}
        />
        {noMapa.map((x, i) => (
          <button
            key={x.c.id}
            type="button"
            lang={x.c.srcLang || undefined}
            data-firme={x.f >= FIRME ? '' : undefined}
            style={{ left: `${onde[i][0] * 100}%`, top: `${onde[i][1] * 100}%` }}
            onClick={() => setAberta(x.c.id)}
          >
            {x.c.word}
          </button>
        ))}
      </div>
      <div className="st-pe">
        <div>
          <h1>
            {firmes ? (
              <>
                <span className="st-my">{tp(firmes, '{n} palavra', '{n} palavras', { n: numero(firmes) })}</span>{' '}
                {tp(firmes, 'já é firme.', 'já são firmes.')}
              </>
            ) : (
              t('Nenhuma palavra firme, por enquanto.')
            )}
          </h1>
          <Numeros itens={[[numero(todas.length), t('no seu caderno')]]} />
        </div>
        <p className="st-sm">{t('Quanto maior e mais acesa, mais firme. Toque numa palavra para abrir.')}</p>
      </div>
    </div>
  );
}

/** Um dos gráficos de sempre, na moldura nova: o título, o que ele diz, o gráfico e a tabela. */
function Outro({ painel: p }: { painel: PainelDoQuest }) {
  const [tabela, setTabela] = useState(false);
  if (p.conteudo) return <div className="st-dentro st-outro">{p.conteudo}</div>;
  return (
    <div className="st-dentro st-outro">
      <h1>{p.titulo}</h1>
      <p className="st-sm">{p.desc}</p>
      {p.vazio ? (
        <p>{p.vazio}</p>
      ) : tabela ? (
        <table>
          <thead>
            <tr>{p.cab?.map((c) => <th key={c}>{c}</th>)}</tr>
          </thead>
          <tbody>
            {p.linhas?.map((l, i) => (
              <tr key={i}>
                {l.map((v, k) => (
                  <td key={k}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="st-grafico">{p.grafico?.(1000)}</div>
      )}
      {p.nota && <p className="st-sm">{p.nota}</p>}
      <div className="st-acoes">
        {p.acao && (
          <button type="button" className="st-b" onClick={p.acao.aoTocar}>
            {p.acao.rotulo}
          </button>
        )}
        {!p.vazio && (
          <button type="button" className="st-b o" aria-pressed={tabela} onClick={() => setTabela((v) => !v)}>
            {tabela ? t('Ver o gráfico') : t('Ver a tabela')}
          </button>
        )}
      </div>
    </div>
  );
}

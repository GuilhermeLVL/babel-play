import React, { type ReactNode, useState } from 'react';

import { chanceDeLembrar } from '../../../core/learning/estadoDoCartao';
import { numero, t, tp } from '../../../lib/i18n';
import type { Recording, VocabCard } from '../../../types';
import CenaSinal from '../../sinal/CenaSinal';
import type { ParaEstudarNaTela } from '../analise/ParaEstudarDaSessao';
import { desenhoDaGravacao } from './GravacoesSinal';
import { firmeza } from './PalavrasSinal';
import { Filtros, Numeros, Seg, TelaSinal, useJanelaEstreita, VoltarSinal } from './pecas';

type Aba = 'transcript' | 'estudar' | 'overview' | 'practice' | 'reading';

/**
 * A GRAVAÇÃO ABERTA NO DESENHO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal"): um cabeçalho numa linha, o texto com a
 * tradução, o que estudar ao lado e o som desenhado no pé. Só a moldura: o texto, o player e as contas continuam com a
 * `Analysis` e os componentes dela. No celular, "Estudar" é uma aba; no computador, o painel da direita.
 */
export default function GravacaoAbertaSinal({
  gravacao,
  aba,
  aoTrocarAba,
  aoVoltar,
  aoExportar,
  aoJogar,
  estudo,
  children,
}: {
  gravacao: Recording;
  /** A aba da `Analysis` (`practice` = jogos com esta gravação; `reading` = modo de leitura). */
  aba: string;
  aoTrocarAba: (id: string) => void;
  aoVoltar: () => void;
  aoExportar: () => void;
  /** Abre Jogar com esta gravação como conteúdo. */
  aoJogar: () => void;
  /** O painel "Para estudar". */
  estudo: ReactNode;
  children: ReactNode;
}) {
  const estreita = useJanelaEstreita();
  const [estudando, setEstudando] = useState(false);
  const noTexto = aba === 'transcript';
  const naTela: Aba = noTexto && estreita && estudando ? 'estudar' : (aba as Aba);
  return (
    <TelaSinal nome="gravacao" data-testid="sessao-do-quest" data-aba={naTela}>
      <header className="st-gh">
        <VoltarSinal
          rotulo={noTexto || aba === 'overview' ? t('Gravações') : t('Voltar')}
          aoClicar={() => (noTexto || aba === 'overview' ? aoVoltar() : aoTrocarAba('transcript'))}
        />
        <div>
          <h1>{gravacao.title}</h1>
          <span>
            {[
              gravacao.type === 'document' ? t('Texto') : gravacao.type === 'video' ? t('Vídeo') : t('Áudio'),
              /\d:\d/.test(gravacao.durationStr) && gravacao.durationStr,
              gravacao.date,
            ]
              .filter(Boolean)
              .join('\u00a0 · \u00a0')}
          </span>
        </div>
        <Seg<Aba>
          rotulo={t('Conteúdo')}
          valor={naTela}
          aoTrocar={(id) => {
            setEstudando(id === 'estudar');
            aoTrocarAba(id === 'estudar' ? 'transcript' : id);
          }}
          opcoes={[
            { id: 'transcript', rotulo: t('Texto') },
            ...(estreita ? [{ id: 'estudar' as const, rotulo: t('Estudar') }] : []),
            { id: 'overview', rotulo: t('Resumo') },
          ]}
        />
        <button
          type="button"
          className="st-b o p"
          data-testid="jogar-com-a-gravacao"
          onClick={aoJogar}
        >
          {t('Jogar')}
        </button>
        <button type="button" className="st-b o p" aria-haspopup="dialog" onClick={aoExportar}>
          {t('Exportar')}
        </button>
      </header>
      {children}
      {noTexto && (!estreita || estudando) && (
        <aside className="st-lab" aria-label={t('Para estudar')}>
          <CenaSinal className="st-vs" cena={{ tipo: 'desenho', nome: desenhoDaGravacao(gravacao) }} />
          {estudo}
        </aside>
      )}
    </TelaSinal>
  );
}

/** Uma palavra do painel: ela, a tradução quando há, e o que fazer. */
function LinhaDaPalavra({
  palavra,
  lang,
  detalhe,
  aoAbrir,
  children,
}: {
  palavra: string;
  lang: string;
  detalhe: string;
  aoAbrir: () => void;
  children?: ReactNode;
}) {
  return (
    <li>
      <button type="button" className="st-pg" onClick={aoAbrir}>
        <b lang={lang}>{palavra}</b>
        <span>{detalhe}</span>
      </button>
      {children}
    </li>
  );
}

/** "PARA ESTUDAR" no Sinal: as palavras novas, as frases em que só falta uma, e as que já estão guardadas. */
export function EstudoDaGravacao({
  dados,
  idioma,
  guardadas,
  aoAbrirPalavra,
  aoIrParaFala,
}: {
  dados: ParaEstudarNaTela;
  idioma: string;
  /** Os cartões que nasceram desta gravação. */
  guardadas: readonly VocabCard[];
  aoAbrirPalavra: (palavra: string, frase: string) => void;
  aoIrParaFala?: (indice: number) => void;
}) {
  const [parte, setParte] = useState<'novas' | 'frases' | 'guardadas' | null>(null);
  const qual = parte ?? (dados.palavras.length || !guardadas.length ? 'novas' : 'guardadas');
  const nivelE = (nivel: string | null, vezes: number) =>
    [tp(vezes, '{n} vez', '{n} vezes'), nivel].filter(Boolean).join(', ');
  return (
    <div className="st-lae" data-testid="para-estudar-da-sessao">
      <Seg<'novas' | 'frases' | 'guardadas'>
        classe="w"
        rotulo={t('Para estudar')}
        valor={qual}
        aoTrocar={setParte}
        opcoes={[
          { id: 'novas', rotulo: t('Novas') },
          { id: 'frases', rotulo: t('Frases') },
          { id: 'guardadas', rotulo: t('Guardadas') },
        ]}
      />
      {qual === 'novas' &&
        (dados.palavras.length ? (
          <ul className="st-pw">
            {dados.palavras.map((p) => {
              const ja = dados.guardada(p.chave, p.palavra);
              return (
                <LinhaDaPalavra
                  key={p.chave}
                  palavra={p.palavra}
                  lang={idioma}
                  detalhe={dados.falhou(p.chave) ? t('Não deu para salvar agora.') : nivelE(p.nivel, p.vezes)}
                  aoAbrir={() => aoAbrirPalavra(p.palavra, p.frase)}
                >
                  {ja ? (
                    <em>{t('Guardada')}</em>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="st-js"
                        aria-label={t('Já sei: {palavra}', { palavra: p.palavra })}
                        disabled={dados.ocupada(p.chave)}
                        onClick={() => dados.jaSei(p.chave, p.palavra)}
                      >
                        {t('Já sei')}
                      </button>
                      <button
                        type="button"
                        className="st-ad"
                        aria-label={t('Guardar: {palavra}', { palavra: p.palavra })}
                        disabled={dados.ocupada(p.chave)}
                        onClick={() => dados.guardar(p.chave, p)}
                      >
                        <Mais />
                      </button>
                    </>
                  )}
                </LinhaDaPalavra>
              );
            })}
          </ul>
        ) : (
          <p className="st-vz">
            {t('Toque numa palavra do texto para ver o que ela quer dizer e guardar. As novas para você aparecem aqui.')}
          </p>
        ))}
      {qual === 'frases' &&
        (dados.frases.length ? (
          <ul className="st-fr">
            {dados.frases.map((f) => (
              <li key={f.chave}>
                <p lang={idioma}>
                  {aoIrParaFala ? (
                    <button
                      type="button"
                      aria-label={t('Ir para esta frase no áudio: {frase}', { frase: f.frase })}
                      onClick={() => aoIrParaFala(f.fala)}
                    >
                      <Alvo f={f} />
                    </button>
                  ) : (
                    <Alvo f={f} />
                  )}
                </p>
                {dados.guardada(f.chave, f.palavra) ? (
                  <em>{t('Guardada')}</em>
                ) : (
                  <button
                    type="button"
                    className="st-b o p"
                    disabled={dados.ocupada(f.chave)}
                    onClick={() => dados.guardar(f.chave, f)}
                  >
                    {t('Guardar {palavra}', { palavra: f.palavra })}
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="st-vz">{t('Quando uma frase tiver só uma palavra nova para você, ela aparece aqui.')}</p>
        ))}
      {qual === 'guardadas' &&
        (guardadas.length ? (
          <ul className="st-pw">
            {guardadas.map((c) => {
              const f = chanceDeLembrar(c);
              return (
                <LinhaDaPalavra
                  key={c.id}
                  palavra={c.word}
                  lang={c.srcLang || idioma}
                  detalhe={c.translation || t('sem tradução')}
                  aoAbrir={() => aoAbrirPalavra(c.word, c.sentence || c.word)}
                >
                  <i
                    className="st-fz"
                    style={{ '--f': `${Math.round((f ?? 0) * 100)}%` } as React.CSSProperties}
                    role="img"
                    aria-label={firmeza(f)}
                  />
                </LinhaDaPalavra>
              );
            })}
          </ul>
        ) : (
          <p className="st-vz">{t('Guarde uma palavra e ela aparece aqui, com a força da memória.')}</p>
        ))}
    </div>
  );
}
const Alvo = ({ f }: { f: { frase: string; destaque: { inicio: number; fim: number } } }) => (
  <>
    {f.frase.slice(0, f.destaque.inicio)}
    <b>{f.frase.slice(f.destaque.inicio, f.destaque.fim)}</b>
    {f.frase.slice(f.destaque.fim)}
  </>
);
export const Mais = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

/** O RESUMO: os números desta gravação, as palavras dela e o ritmo de quem fala, numa tela só. */
export function ResumoSinal({
  numeros,
  palavrasChave,
  aoAbrirPalavra,
  maisVistas,
  ritmo,
  fluencia,
  documento,
  children,
}: {
  numeros: readonly (readonly [valor: string, nome: string])[];
  palavrasChave: readonly string[];
  aoAbrirPalavra: (palavra: string) => void;
  /** As guardadas daqui e quantas vezes cada uma foi dita. */
  maisVistas: readonly { palavra: string; vezes: number }[];
  ritmo: readonly { nome: string; ppm: number; pct: number }[];
  fluencia: readonly (readonly [valor: string, nome: string])[];
  documento: boolean;
  /** O resumo escrito (IA de estudo), quando existe. */
  children?: ReactNode;
}) {
  const maior = Math.max(1, ...maisVistas.map((m) => m.vezes));
  return (
    <div className="st-pvg" data-testid="visao-geral-do-quest">
      <Numeros itens={numeros} />
      <div>
        <section>
          <h3>{t('Palavras desta gravação')}</h3>
          {palavrasChave.length ? (
            <Filtros<string>
              rotulo={t('Palavras desta gravação')}
              valor={null}
              aoTrocar={aoAbrirPalavra}
              opcoes={palavrasChave.map((id) => ({ id, rotulo: id }))}
            />
          ) : (
            <p className="st-vz">{t('Sem texto ainda: as contas aparecem quando houver.')}</p>
          )}
          {maisVistas.length > 0 && (
            <>
              <h3>{t('Quantas vezes as suas apareceram')}</h3>
              <Barras itens={maisVistas.map((m) => [m.palavra, m.vezes / maior, numero(m.vezes)])} />
            </>
          )}
        </section>
        <section>
          {!documento && ritmo.length > 0 && (
            <>
              <h3>{t('Ritmo de quem fala')}</h3>
              <Barras itens={ritmo.map((r) => [r.nome, r.pct / 100, numero(r.ppm)])} />
              <p className="st-vz">{t('Palavras por minuto.')}</p>
            </>
          )}
          {!documento && <Numeros itens={fluencia} />}
          {children}
        </section>
      </div>
    </div>
  );
}
const Barras = ({ itens }: { itens: readonly (readonly [string, number, string])[] }) => (
  <ul className="st-bar1">
    {itens.map(([nome, f, valor]) => (
      <li key={nome}>
        <span>{nome}</span>
        <i style={{ '--w': `${Math.round(f * 100)}%` } as React.CSSProperties} aria-hidden />
        <b>{valor}</b>
      </li>
    ))}
  </ul>
);

import '../../../styles/sinalApp.css';
import '../../../styles/sinalTemas.css';

import type { EstadoDasMissoes } from '@core';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { FLAG_CENA_VIVA } from '../../../core/planos';
import { tetoAnonimoDa } from '../../../core/tetoAnonimo';
import { type AppMetrics, fetchExerciseResults } from '../../../data/api';
import { useVoltouAoInicio } from '../../../lib/anuncios/pausas';
import { quantasHoje, useRevisaoDeHoje } from '../../../lib/cartoes/revisaoDeHoje';
import { edicaoEstatica } from '../../../lib/edicaoEstatica';
import { tirarEsqueletoQuandoOInicioEstiverPronto } from '../../../lib/esqueleto';
import { useFlag } from '../../../lib/flags';
import { numero, t, tp } from '../../../lib/i18n';
import { abrirLivroNoLeitor } from '../../../lib/livros/abrir';
import { recentes, useMeusLivros } from '../../../lib/livros/meusLivros';
import { leitorMenor, tetoDoLeitor } from '../../../lib/livros/quemLe';
import { movimentoReduzido } from '../../../lib/movimento/reduzido';
import TextoQueTroca from '../../../lib/movimento/TextoQueTroca';
import { pedirTela } from '../../../lib/polimento/precarga';
import { usePreferencias } from '../../../lib/preferencias';
import type { AgeProfileType } from '../../../lib/profile';
import type { DerivedProgress } from '../../../lib/progress';
import type { CenaDoSinal } from '../../../lib/sinal/cenas';
import { guia } from '../../../lib/sinal/guia';
import type { Recording } from '../../../types';
import EspacoDeAnuncio from '../../anuncios/EspacoDeAnuncio';
import OfertaDeMinutosPremiados from '../../anuncios/OfertaDeMinutosPremiados';
import AvisoDeConta from '../../conta/AvisoDeConta';
import { rotuloDaMissao } from '../../progress/MissoesDoDia';
import CenaSinal from '../../sinal/CenaSinal';

type QualCena = 'som' | 'meta' | 'rev' | 'jogo' | 'livro' | 'duo';
interface Convite {
  id: QualCena;
  frase: string;
  cena: CenaDoSinal;
  ir: () => void;
}

interface Props {
  onChangeView: (view: string, data?: { id?: string; modo?: 'signup' }) => void;
  recordings: Recording[];
  progress: DerivedProgress;
  metrics: AppMetrics | null;
  missoes?: EstadoDasMissoes | null;
  semConta?: boolean;
  ageProfile?: AgeProfileType;
  carregandoSessoes?: boolean;
}

/** Quanto cada convite fica na tela antes do próximo. */
const FICA_MS = 5600;
const PRIMEIRA_MS = 6800;
/** Com os temas em forma, a cena do tema é a casa: fica bem mais tempo, e volta depois de cada convite. */
const RONDA: readonly QualCena[] = ['som', 'duo', 'som', 'jogo', 'som', 'meta', 'som', 'livro', 'som', 'rev'];
const NA_RONDA_MS = 4200;
const EM_CASA_MS = 14_000;
const OIS = ['hello', 'hola', 'ciao', 'bonjour', 'olá', 'hallo'];

/** Os minutos de prática de hoje: a soma do tempo das respostas, a mesma conta de Progresso. */
function useMinutosDeHoje(ligado: boolean): number | null {
  const [min, setMin] = useState<number | null>(null);
  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    const hoje = new Date().setHours(0, 0, 0, 0);
    void fetchExerciseResults()
      .then((linhas) => {
        if (!vivo) return;
        const ms = linhas.reduce((s, r) => s + (r.createdAt >= hoje && typeof r.ms === 'number' ? r.ms : 0), 0);
        setMin(Math.round(ms / 60_000));
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [ligado]);
  return min;
}

/**
 * O INÍCIO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal"). A primeira dobra é o protótipo: as partículas mostram o
 * que dá para fazer agora, uma frase diz o que é e tocar nela faz; embaixo, a pergunta, os quatro caminhos e de onde a pessoa
 * parou. O que o Início de antes tinha e o protótipo esqueceu (missões, sessões recentes, avisos de conta e o espaço de
 * anúncio) vem depois da dobra, no mesmo desenho.
 */
export default function InicioSinal({
  onChangeView,
  recordings,
  progress,
  metrics,
  missoes = null,
  semConta = false,
  ageProfile = 'pro',
  carregandoSessoes = false,
}: Props) {
  const voltouAoInicio = useVoltouAoInicio();
  useEffect(() => tirarEsqueletoQuandoOInicioEstiverPronto(), []);
  const prefs = usePreferencias();
  const minutos = useMinutosDeHoje(!semConta);
  /* O mesmo número de Cartões; enquanto ele não chega, o convite existe sem número. */
  const dia = useRevisaoDeHoje(!semConta, metrics);
  const hoje = dia ? quantasHoje(dia) : 0;
  const esperando = !dia && !semConta && (metrics?.dueToday ?? 0) > 0;
  const temCartoes = !semConta && (metrics?.deckSize ?? 0) > 0;
  const livros = useMeusLivros();
  const livro = useMemo(
    () =>
      recentes(
        livros.filter((l) => !!l.abertoEm),
        1,
      )[0],
    [livros],
  );
  /* Sem conta as sessões vivem neste navegador, até o teto. */
  const sessoes = semConta
    ? recordings.slice(0, tetoAnonimoDa({ edicaoEstatica: edicaoEstatica() }).sessoes)
    : recordings;
  const ultima = sessoes[0];
  /* DE ONDE PAROU: uma coisa só, a mais recente, e um toque abre direto nela. O título de um livro do catálogo passa pelo filtro
     do perfil em Livros; para quem é menor, aqui ele não aparece. */
  const continuar = useMemo(() => {
    const l = livro && {
      quando: livro.abertoEm ?? 0,
      titulo: livro.origem !== 'catalogo' || !leitorMenor(tetoDoLeitor(ageProfile)) ? livro.titulo : t('o seu livro'),
      ir: () => void abrirLivroNoLeitor({ id: livro.id }),
    };
    const g = ultima && {
      quando: ultima.criadaEm ?? 0,
      titulo: ultima.title,
      ir: () => onChangeView(semConta ? 'play' : 'analysis', { id: ultima.id }),
    };
    return l && g ? (l.quando >= g.quando ? l : g) : (l ?? g);
  }, [livro, ultima, ageProfile, semConta, onChangeView]);

  const emForma = useFlag(FLAG_CENA_VIVA);
  const [oi, setOi] = useState(0);
  const convites = useMemo<Convite[]>(() => {
    const l: Convite[] = [
      { id: 'som', frase: t('Pronto para ouvir'), cena: { tipo: 'onda' }, ir: () => onChangeView('capture') },
    ];
    if (minutos !== null)
      l.push({
        id: 'meta',
        frase: t('{n} de {meta} minutos hoje', { n: numero(minutos), meta: numero(prefs.metaMin) }),
        cena: { tipo: 'medida', fracao: minutos / prefs.metaMin, texto: String(minutos) },
        ir: () => onChangeView('estatisticas'),
      });
    if (hoje > 0)
      l.push({
        id: 'rev',
        frase: tp(hoje, '{n} palavra quer voltar', '{n} palavras querem voltar', { n: numero(hoje) }),
        cena: { tipo: 'texto', texto: hoje > 999 ? '999+' : String(hoje) },
        ir: () => onChangeView('cartoes'),
      });
    else if (temCartoes && !esperando)
      l.push({
        id: 'rev',
        frase: t('Revisão em dia'),
        cena: { tipo: 'objeto', nome: 'trofeu' },
        ir: () => onChangeView('cartoes'),
      });
    l.push(
      {
        id: 'jogo',
        frase: t('Uma partida leva 2 minutos'),
        cena: { tipo: 'objeto', nome: 'controle' },
        ir: () => onChangeView('play'),
      },
      {
        id: 'livro',
        /* O título do catálogo passa pelo filtro do perfil na tela de Livros: aqui só o do livro que a pessoa trouxe. */
        frase:
          livro && livro.origem !== 'catalogo'
            ? t('Continue lendo {titulo}', { titulo: livro.titulo })
            : livro
              ? t('Continue o seu livro')
              : t('Um livro no seu nível'),
        cena: { tipo: 'objeto', nome: 'livro' },
        ir: () => (livro ? void abrirLivroNoLeitor({ id: livro.id }) : onChangeView('livros')),
      },
      {
        id: 'duo',
        frase: t('Uma conversa, dois idiomas'),
        /* com os temas em forma, um oi de cada vez, cada vez num idioma */
        cena: emForma ? { tipo: 'texto', texto: OIS[oi % OIS.length] } : { tipo: 'objeto', nome: 'baloes' },
        ir: () => onChangeView('interprete'),
      },
    );
    return l;
  }, [minutos, prefs.metaMin, hoje, esperando, temCartoes, livro, onChangeView, emForma, oi]);

  const [qual, setQual] = useState<QualCena>('som');
  const segura = useRef(false);
  const volta = useRef(0);
  /** Conta as vezes em que era hora de trocar e alguém estava com a mão na cena: sem isto a ronda parava de vez. */
  const [espera, setEspera] = useState(0);
  const aqui = convites.find((c) => c.id === qual) ?? convites[0];
  /* Os convites se revezam sozinhos (menos a conversa, que só aparece ao apontar para ela). Param com o ponteiro ou o foco
     num dos caminhos, com a aba escondida e para quem pediu menos movimento. */
  useEffect(() => {
    if (movimentoReduzido()) return;
    const id = window.setTimeout(
      () => {
        if (segura.current || document.hidden) return setEspera((n) => n + 1);
        if (!emForma) {
          const roda = convites.filter((c) => c.id !== 'duo');
          return setQual(roda[(roda.findIndex((c) => c.id === qual) + 1) % roda.length].id);
        }
        if (qual === 'duo') setOi((n) => n + 1);
        /* o anel de zero minuto não convida ninguém */
        const vale = (id: QualCena) => convites.some((c) => c.id === id) && !(id === 'meta' && !minutos);
        do volta.current = (volta.current + 1) % RONDA.length;
        while (!vale(RONDA[volta.current]) || RONDA[volta.current] === qual);
        setQual(RONDA[volta.current]);
      },
      emForma ? (qual === 'som' ? EM_CASA_MS : NA_RONDA_MS) : qual === 'som' ? PRIMEIRA_MS : FICA_MS,
    );
    return () => window.clearTimeout(id);
  }, [qual, convites, emForma, minutos, espera]);
  const apontar = useCallback(
    (id: QualCena, rota: string) => ({
      onPointerEnter: (e: React.PointerEvent) => {
        void pedirTela(rota, true);
        if (e.pointerType !== 'mouse') return;
        segura.current = true;
        setQual(id);
      },
      onFocus: () => {
        void pedirTela(rota, true);
        segura.current = true;
        setQual(id);
      },
      onPointerLeave: () => {
        segura.current = false;
      },
      onBlur: () => {
        segura.current = false;
      },
      onPointerDown: () => void pedirTela(rota),
    }),
    [],
  );

  const lista = missoes?.missoes ?? [];
  const minutosDeRevisao = Math.max(1, Math.round(hoje * 0.35));

  return (
    <div className="s-tela" data-testid="inicio-do-sinal">
      <section
        className="s-dobra"
        onPointerOver={(e) => {
          if (e.pointerType !== 'mouse' || !(e.target as Element).closest('[data-cena-sinal]')) return;
          segura.current = true;
        }}
        onPointerOut={(e) => {
          if ((e.target as Element).closest('[data-cena-sinal]')) segura.current = false;
        }}
      >
        <CenaSinal cena={aqui.cena} className="s-cena-do-inicio" />
        <button type="button" className="s-convite" onClick={aqui.ir} data-testid="convite-do-inicio">
          <TextoQueTroca texto={aqui.frase} />
        </button>
        <h1>
          {ageProfile === 'kids'
            ? t('Pronto para os desafios?')
            : ageProfile === 'senior'
              ? t('Bem-vindo ao Frasy')
              : t('O que vamos fazer?')}
        </h1>
        <div className="s-caminhos">
          <button
            type="button"
            className="s-bloco pri"
            onClick={() => onChangeView('capture')}
            {...apontar('som', 'capture')}
            {...guia('inicio-legendar', t('Comece por aqui'), { espera: 14 })}
          >
            <b>{t('Legendar agora')}</b>
            <small>{t('vídeo, aula, reunião ou jogo')}</small>
          </button>
          <button
            type="button"
            className="s-bloco"
            onClick={() => onChangeView('livros')}
            data-testid="livros-no-inicio"
            {...apontar('livro', 'livros')}
          >
            <b>{t('Ler um livro')}</b>
            <small>{t('leia, ouça ou veja a história')}</small>
          </button>
          <button
            type="button"
            className="s-bloco"
            onClick={() => onChangeView('interprete')}
            {...apontar('duo', 'interprete')}
          >
            <b>{t('Conversar')}</b>
            <small>{t('cada um no seu idioma')}</small>
          </button>
          <button
            type="button"
            className="s-bloco"
            onClick={() => onChangeView('cartoes')}
            data-testid="cartoes-no-inicio"
            {...apontar('rev', 'cartoes')}
          >
            <b>
              {hoje > 0
                ? tp(hoje, 'Revisar {n} palavra', 'Revisar {n} palavras', { n: numero(hoje) })
                : esperando
                  ? t('Revisar')
                  : temCartoes
                    ? t('Revisão em dia')
                    : t('Cartões')}
            </b>
            <small>
              {hoje > 0
                ? t('uns {n} min', { n: numero(minutosDeRevisao) })
                : dia?.tetoDeHoje
                  ? t('você já fez o limite de hoje')
                  : temCartoes && !esperando
                    ? t('nada vence agora')
                    : t('suas palavras, de volta na hora certa')}
            </small>
          </button>
          <button type="button" className="s-bloco" onClick={() => onChangeView('play')} {...apontar('jogo', 'play')}>
            <b>{t('Jogar')}</b>
            <small>{t('com o que você ouviu')}</small>
          </button>
        </div>
        {continuar ? (
          <button type="button" className="s-continuar" onClick={continuar.ir} data-testid="continuar-de-onde-parou">
            <span>{t('Continuar')}</span> {continuar.titulo}
          </button>
        ) : (
          !carregandoSessoes && (
            <button type="button" className="s-continuar" onClick={() => onChangeView('library')}>
              <span>{t('Trazer')}</span> {t('um vídeo, áudio, PDF ou texto seu')}
            </button>
          )
        )}
      </section>

      {lista.length > 0 && missoes && (
        <section className="s-secao" aria-label={t('Missões do dia')} data-testid="missoes-no-inicio">
          <header>
            <h2>{missoes.metaConcluida ? t('Meta do dia concluída') : t('Missões do dia')}</h2>
            <p>
              {missoes.metaConcluida
                ? t('Por hoje é isso: amanhã chegam missões novas.')
                : t('Três coisas pequenas, no seu ritmo.')}
            </p>
          </header>
          <ul className="s-missoes">
            {lista.map((m) => {
              const atual = Math.min(m.atual, m.alvo);
              return (
                <li key={m.id} data-feita={atual >= m.alvo || undefined}>
                  <b>{rotuloDaMissao(m)}</b>
                  <span>
                    {atual}/{m.alvo}
                  </span>
                  <i style={{ '--feito': atual / m.alvo } as React.CSSProperties} aria-hidden="true" />
                </li>
              );
            })}
          </ul>
          {progress.available && (
            <button type="button" className="s-continuar" onClick={() => onChangeView('estatisticas')}>
              <span>{t('Nível {nivel}', { nivel: progress.level })}</span>{' '}
              {progress.streakDays > 0
                ? tp(progress.streakDays, '{n} dia seguido', '{n} dias seguidos', { n: numero(progress.streakDays) })
                : t('Uma revisão hoje começa a sua ofensiva.')}
            </button>
          )}
        </section>
      )}

      <AvisoDeConta metrics={metrics} onEntrar={() => onChangeView('login')} />

      {sessoes.length > 1 && (
        <section className="s-secao" aria-label={t('Sessões recentes')} data-testid="recentes-no-inicio">
          <header>
            <h2>{t('Sessões recentes')}</h2>
            {!semConta && (
              <button type="button" className="s-link" onClick={() => onChangeView('library')}>
                {t('Ver biblioteca completa')}
              </button>
            )}
          </header>
          {semConta && !edicaoEstatica() && (
            <p>
              {t('Elas ficam só neste navegador. Com uma conta, vão com você.')}{' '}
              <button type="button" className="s-link" onClick={() => onChangeView('login', { modo: 'signup' })}>
                {t('Criar conta')}
              </button>
            </p>
          )}
          <ul className="s-lista">
            {sessoes.slice(0, 6).map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onChangeView(semConta ? 'play' : 'analysis', { id: r.id })}>
                  <b>{r.title}</b>
                  <small>
                    {r.type === 'video' ? t('Vídeo') : r.type === 'document' ? t('Documento') : t('Áudio')} · {r.date}
                    {r.durationStr ? ` · ${r.durationStr}` : ''}
                    {r.status !== 'Processado' ? ` · ${t('processando')}` : ''}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!semConta && <OfertaDeMinutosPremiados />}
      <EspacoDeAnuncio
        espaco="inicio-nativo"
        formato="nativo"
        pausa={voltouAoInicio ? 'volta_ao_inicio' : undefined}
        aoSemAnuncios={() => onChangeView('planos')}
      />
    </div>
  );
}

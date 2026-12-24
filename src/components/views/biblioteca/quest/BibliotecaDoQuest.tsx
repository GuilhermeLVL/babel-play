import '../../../../styles/questBiblioteca.css';

import {
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Gamepad2,
  Languages,
  Library,
  Mic,
  Monitor,
  Plus,
  Search,
  Target,
} from 'lucide-react';
import { Fragment, type ReactNode, useLayoutEffect, useRef, useState } from 'react';

import { FLAG_VISUAL_SINAL } from '../../../../core/planos';
import { assuntoDoTitulo } from '../../../../core/sinal/assuntos';
import { noCelular } from '../../../../lib/dispositivo/telaNovaDoQuest';
import { useFlag } from '../../../../lib/flags';
import { idiomaDaInterface, numero, t, tp } from '../../../../lib/i18n';
import { type ComoRedesenhar, redesenharBib } from '../../../../lib/polimento/biblioteca';
import { desenhoDoAssunto, type NomeDoDesenho } from '../../../../lib/sinal/desenhos';
import type { Recording } from '../../../../types';
import AncoraNoCelular from '../../../anuncios/AncoraNoCelular';
import EspacoDeAnuncio from '../../../anuncios/EspacoDeAnuncio';
import { CabecalhoComFicha } from '../../../conteudo/FichaDeConteudo';
import CenaSinal from '../../../sinal/CenaSinal';
import DesenhoSinal from '../../../sinal/DesenhoSinal';

/**
 * A BIBLIOTECA NO QUEST — a maquete aprovada pelo dono em 01/10/2026 (tela 9), refeita em 02/10/2026
 * para ocupar a tela: a lista de um lado, a gravação selecionada inteira do outro.
 *
 * No headset a lista não rola: são PÁGINAS de linhas de 72 px, cada gravação um alvo inteiro, uma
 * selecionada por vez. O painel ao lado diz o que ela é (tipo, palavras, duração, idioma, data) e traz
 * tudo o que se faz com ela, com um único botão principal ("Abrir"). Nada de menu de botão direito nem
 * de ícone pequeno dentro da linha.
 *
 * Só apresentação: recebe a lista já ordenada pela `Library` e devolve a gravação escolhida a cada
 * ação.
 *
 * A MARCAÇÃO É A DO PROTÓTIPO (`htmlDaBib()` e `detalheDaBib()` de `telas.js:396-434`, itens D48 e
 * D49 de `fidelidade/casca-e-telas.md`): os mesmos elementos, classes e textos, com as gravações de
 * verdade. O movimento (`redesenharBib()`, `telas.js:436-454`) está em `lib/polimento/biblioteca.ts`.
 */

export type OrdemDaBiblioteca = 'recentes' | 'palavras' | 'az';
type Tipo = Recording['type'];

/** Quatro linhas de 72 px cabem na janela padrão do navegador do Quest (1280 × 670) sem rolar. */
export const GRAVACOES_POR_PAGINA = 4;

const ORDENS: OrdemDaBiblioteca[] = ['recentes', 'palavras', 'az'];
const rotuloDaOrdem = (ordem: OrdemDaBiblioteca) =>
  ordem === 'palavras' ? t('Mais palavras') : ordem === 'az' ? t('A–Z') : t('Mais recentes');

const TIPOS: Tipo[] = ['audio', 'video', 'document'];
/* Os ícones do protótipo (`telas.js:386-391`): microfone, monitor e livro. */
const ICONE_DO_TIPO = { audio: Mic, video: Monitor, document: BookOpen } as const;
const rotuloDoTipo = (tipo: Tipo) => (tipo === 'video' ? t('Vídeo') : tipo === 'document' ? t('Texto') : t('Áudio'));

/** Os segundos do `durationStr` ("m:ss" ou "h:mm:ss"); documento ('-') não tem duração. */
function segundosDe(durationStr: string): number {
  const partes = durationStr.split(':').map(Number);
  if (partes.length < 2 || partes.some((n) => !Number.isFinite(n))) return 0;
  return partes.reduce((soma, n) => soma * 60 + n, 0);
}

function minutosDe(durationStr: string): string {
  const segundos = segundosDe(durationStr);
  return segundos ? t('{n} min', { n: Math.max(1, Math.round(segundos / 60)) }) : '';
}

/** "inglês": o idioma do conteúdo, escrito no idioma da interface. Sem idioma gravado, nada. */
function nomeDoIdioma(codigo?: string): string {
  const base = (codigo ?? '').split('-')[0].toLowerCase();
  if (!base) return '';
  try {
    const nome = new Intl.DisplayNames([idiomaDaInterface()], { type: 'language' }).of(base) ?? base;
    /* "Inglês", com a inicial maiúscula, como no protótipo (`telas.js:386`). */
    return nome.charAt(0).toLocaleUpperCase() + nome.slice(1);
  } catch {
    return base;
  }
}

const palavrasDe = (g: Recording) =>
  g.pronta === false
    ? g.wordCount
      ? t('Processando')
      : t('Sem texto ainda')
    : tp(g.wordCount, '{n} palavra', '{n} palavras', { n: numero(g.wordCount) });

/** O que a Biblioteca precisa saber do conteúdo escolhido: quem lê e guarda é a `Library`. */
export interface ConteudoNaBiblioteca {
  /** A ficha (`SeletorDeConteudo`), já ligada. */
  ficha: ReactNode;
  /** O baralho da sessão: palavras guardadas como cartão e o que vence hoje. Sem cartão, `undefined`. */
  daSessao: (id: string) => { palavras: number; paraHoje: number } | undefined;
  /** As contagens já chegaram? Antes disso (ou sem rede) a linha mostra as palavras da transcrição e nada fica desligado. */
  carregado: boolean;
  /** O id da sessão que é o conteúdo escolhido, se for uma sessão. */
  emUso: string | null;
  /** "espanhol": o idioma mostrado, em minúscula, quando a conta tem dois ou mais; senão vazio. */
  idioma: string;
  /** O outro idioma com gravações: o link "Ver a gravação em …" (`telas.js:414-415, 438`). */
  outro: { nome: string; quantas: number; aoIr: () => void } | null;
  /** "Trazer ou capturar": abre "Trazer uma fonte" (`telas.js:439`). */
  aoTrazer: () => void;
}

/** O desenho de uma gravação no Sinal: pelo assunto do título; sem assunto reconhecido, o do tipo de mídia. */
const desenhoDaGravacao = (g: { title: string; type: NomeDoDesenho }): NomeDoDesenho => {
  const assunto = assuntoDoTitulo(g.title);
  return assunto ? desenhoDoAssunto(assunto) : g.type;
};

export default function BibliotecaDoQuest({
  gravacoes,
  total = gravacoes,
  ordem,
  aoTrocarOrdem,
  aoAbrir,
  aoJogar,
  aoRevisar,
  aoCapturar,
  aoImportar,
  aoLivros,
  aoFixar,
  aoRenomear,
  aoExcluir,
  aoExportar,
  aoRetomar,
  busca,
  aoBuscar,
  duploCliqueAbre = false,
  porPagina = GRAVACOES_POR_PAGINA,
  conteudo,
}: {
  /**
   * O SELETOR DE CONTEÚDO (`telas.js:395-446` de `cartoes-enxuto-src`). Com ele o cabeçalho ganha a
   * ficha, a linha de totais vai para a direita, cada linha mostra as palavras GUARDADAS (as do baralho
   * da sessão) e as duas ações diretas, e a sessão em uso ganha a marca. Sem ele, a tela é a de antes.
   */
  conteudo?: ConteudoNaBiblioteca;
  /** Já na ordem em que aparecem (fixadas primeiro) e já filtradas pela busca. */
  gravacoes: readonly Recording[];
  /**
   * A biblioteca INTEIRA, sem a busca: é dela que saem a sobrancelha e as contagens das abas, que no
   * protótipo não mudam enquanto se digita (`telas.js:417, 420`). Ausente = `gravacoes`.
   */
  total?: readonly Recording[];
  ordem: OrdemDaBiblioteca;
  aoTrocarOrdem: (ordem: OrdemDaBiblioteca) => void;
  aoAbrir: (gravacao: Recording) => void;
  aoJogar: (gravacao: Recording) => void;
  aoRevisar: (gravacao: Recording) => void;
  aoCapturar: () => void;
  /** Abre o formulário de importar (YouTube, documento, link, áudio, texto colado). */
  aoImportar?: () => void;
  /** Abre Livros (o catálogo de domínio público e os livros da pessoa). */
  aoLivros?: () => void;
  aoFixar?: (gravacao: Recording) => void;
  aoRenomear?: (gravacao: Recording) => void;
  /** Quem recebe oferece o "Desfazer": aqui o toque já tira a gravação da lista. */
  aoExcluir?: (gravacao: Recording) => void;
  /*
   * O QUE O COMPUTADOR TRAZ PARA DENTRO DESTA TELA (02/10/2026). No headset estas quatro props não vêm;
   * quem decide é a `Library`, pelo aparelho.
   */
  /** "Exportar transcrição" da gravação selecionada (o diálogo de sempre). */
  aoExportar?: (gravacao: Recording) => void;
  /** "Retomar captura": só as sessões de áudio têm captura para retomar. */
  aoRetomar?: (gravacao: Recording) => void;
  /** A busca por título. Com `aoBuscar`, o campo aparece; `gravacoes` já chega filtrada por ela. */
  busca?: string;
  aoBuscar?: (texto: string) => void;
  /** Com o mouse, o duplo clique numa linha abre a gravação (o clique simples seleciona). */
  duploCliqueAbre?: boolean;
  porPagina?: number;
}) {
  const [pagina, setPagina] = useState(0);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [tipo, setTipo] = useState<Tipo | 'todas'>('todas');

  /* `redesenharBib()` roda depois de o React pintar o que o toque pediu (`telas.js:436-454`). */
  const palco = useRef<HTMLDivElement>(null);
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  const movimento = useRef<{ como: ComoRedesenhar; dir: number } | null>(null);
  const redesenhar = (como: ComoRedesenhar, dir = 1) => {
    movimento.current = { como, dir };
  };
  useLayoutEffect(() => {
    const m = movimento.current;
    if (!m) return;
    movimento.current = null;
    redesenharBib(palco.current, m.como, m.dir);
  });

  const quantas = (qual: Tipo) => total.filter((g) => g.type === qual).length;
  const filtradas = tipo === 'todas' ? gravacoes : gravacoes.filter((g) => g.type === tipo);

  const paginas = Math.max(1, Math.ceil(filtradas.length / porPagina));
  // A lista pode encolher (uma exclusão, uma troca de ordem ou de tipo): a página nunca passa do fim.
  const atual = Math.min(pagina, paginas - 1);
  const visiveis = filtradas.slice(atual * porPagina, (atual + 1) * porPagina);
  /* Sempre há UMA selecionada, e ela continua selecionada ao mudar de página (`telas.js:414`). */
  const selecionada = filtradas.find((g) => g.id === escolhida) ?? filtradas[0];

  /* `telas.js:541, 550-556`: filtro e busca voltam para a primeira gravação da primeira página. */
  const recomecar = () => {
    setPagina(0);
    setEscolhida(null);
    redesenhar('lista');
  };

  const segundos = total.reduce((soma, g) => soma + segundosDe(g.durationStr), 0);
  const palavras = total.reduce((soma, g) => soma + (g.wordCount || 0), 0);
  /* `telas.js:417`: "{n} gravações · {min} min · {palavras} palavras". */
  const resumo = [
    tp(total.length, '{n} gravação', '{n} gravações'),
    t('{n} min', { n: numero(Math.round(segundos / 60)) }),
    tp(palavras, '{n} palavra', '{n} palavras', { n: numero(palavras) }),
  ].join(' · ');

  const buscando = !!busca?.trim();
  const semNada = total.length === 0 && !buscando;

  const botaoDaOrdem = (classe = '') => (
    <button
      type="button"
      className={`q-chip ${classe}`.trim()}
      aria-label={t('Ordem: {ordem}. Trocar a ordem', { ordem: rotuloDaOrdem(ordem) })}
      title={conteudo ? t('Ordem: {ordem}. Trocar a ordem', { ordem: rotuloDaOrdem(ordem) }) : undefined}
      onClick={() => {
        aoTrocarOrdem(ORDENS[(ORDENS.indexOf(ordem) + 1) % ORDENS.length]);
        setPagina(0);
      }}
    >
      <ArrowUpDown aria-hidden /> {rotuloDaOrdem(ordem)}
    </button>
  );

  /* LIVROS (26/10/2026): a porta do catálogo de livros mora aqui, ao lado do que a pessoa já tem. */
  const botaoDosLivros = aoLivros && !sinal && (
    <button type="button" className="q-chip" onClick={aoLivros} data-testid="livros-na-biblioteca">
      <BookOpen aria-hidden /> {t('Livros')}
    </button>
  );

  /* `telas.js:422-423`: título, ficha e, à direita, a linha de totais e a ordem. */
  const cabecalho = conteudo ? (
    <CabecalhoComFicha titulo={t('Biblioteca')} ficha={conteudo.ficha} classe="fs-cab-bib">
      <p className="q-sobre fs-bib-sobre">{resumo}</p>
      {botaoDosLivros}
      {botaoDaOrdem('fs-bib-ordem')}
    </CabecalhoComFicha>
  ) : (
    <header className="q-cab">
      <div>
        <p className="q-sobre">{resumo}</p>
        <h1>{t('Biblioteca')}</h1>
      </div>
      {botaoDosLivros}
      {botaoDaOrdem()}
      {aoImportar && (
        <button type="button" className="q-chip" onClick={aoImportar}>
          <Plus aria-hidden /> {t('Importar')}
        </button>
      )}
    </header>
  );

  const campoDeBusca = aoBuscar && !semNada && (
    <label className="q-campo q-bib-busca">
      <Search aria-hidden />
      <input
        type="search"
        autoComplete="off"
        placeholder={t('Buscar por título')}
        aria-label={t('Buscar por título')}
        value={busca ?? ''}
        onChange={(e) => {
          aoBuscar(e.target.value);
          recomecar();
        }}
      />
    </label>
  );

  /* `telas.js:420`: as quatro abas, sempre, com a contagem da biblioteca inteira. */
  const abas = !semNada && (
    <div className="q-abas" role="group" aria-label={t('Tipo de gravação')}>
      {(['todas', ...TIPOS] as const).map((cada) => {
        const n = cada === 'todas' ? total.length : quantas(cada);
        return (
          <button
            key={cada}
            type="button"
            role="radio"
            className="q-aba"
            data-px-tipo={cada}
            aria-checked={tipo === cada}
            /* Um tipo sem nenhuma gravação não tem o que mostrar (no protótipo todos têm). */
            disabled={n === 0 && tipo !== cada}
            onClick={() => {
              setTipo(cada);
              recomecar();
            }}
          >
            {cada === 'todas' ? t('Todas') : rotuloDoTipo(cada)} <span className="n">{n}</span>
          </button>
        );
      })}
    </div>
  );

  /* A biblioteca vazia de verdade (o protótipo nasce com seis gravações e não tem este estado). */
  if (semNada) {
    return (
      <div className="q-palco q-bib" ref={palco}>
        {cabecalho}
        <div className="q-vazio q-bib-vazia">
          <span className="q-ic" aria-hidden>
            <Library />
          </span>
          <h2>{t('Sua biblioteca começa aqui')}</h2>
          <p>{t('Nada gravado ainda. O que você capturar aparece aqui, pronto para abrir, jogar e revisar.')}</p>
          <div className="q-acoes">
            <button type="button" className="q-ctl pri" onClick={aoCapturar}>
              <Mic aria-hidden /> {t('Capturar uma sessão')}
            </button>
            {aoImportar && (
              <button type="button" className="q-ctl" onClick={aoImportar}>
                <Plus aria-hidden /> {t('Importar')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* `telas.js:431`: nada com este título (ou deste tipo, com a busca ligada). */
  if (!selecionada) {
    return (
      <div className="q-palco q-bib" ref={palco}>
        {cabecalho}
        {campoDeBusca}
        {abas}
        <div className="q-vazio" data-testid="busca-sem-resultado">
          <h2>{t('Nenhum resultado')}</h2>
          <p>
            {!conteudo?.idioma
              ? t('Nenhuma gravação tem “{busca}” no título.', { busca: busca?.trim() ?? '' })
              : buscando
                ? t('Nenhuma gravação tem “{busca}” no título em {idioma}.', {
                    busca: busca?.trim() ?? '',
                    idioma: conteudo.idioma,
                  })
                : t('Nenhuma gravação em {idioma}.', { idioma: conteudo.idioma })}
          </p>
          <button
            type="button"
            className="q-ctl"
            data-px="limpar"
            onClick={() => {
              aoBuscar?.('');
              setTipo('todas');
              recomecar();
            }}
          >
            {t('Limpar a busca')}
          </button>
        </div>
        {/* A FAIXA ÂNCORA DO CELULAR (flag `anuncios`): só nesta tela da Biblioteca, a única sem a gravação
            escolhida presa ao pé com o "Abrir" (a faixa ficaria colada nele; spec, "Identificação e saída"). */}
        <AncoraNoCelular />
      </div>
    );
  }

  // Sessão que ficou no meio (sem texto, ou ainda processando) abre, mas não tem o que jogar nem revisar.
  const semTexto = selecionada.pronta === false;
  const IconeDaSelecionada = ICONE_DO_TIPO[selecionada.type] ?? Mic;
  /* `fxDaGravacao()` de `fontes.js:114`: o baralho desta sessão (as palavras guardadas como cartão). */
  const baralhoDaSelecionada = conteudo?.daSessao(selecionada.id);
  const semBaralho = !!conteudo?.carregado && !baralhoDaSelecionada;
  /* "Jogar com esta" e "Revisar palavras" desligados dizem POR QUÊ (antes só ficavam apagados). */
  const motivoSemJogo = semTexto
    ? selecionada.wordCount
      ? t('Ainda processando: jogar e revisar abrem quando terminar')
      : t('Sem texto ainda: jogar e revisar precisam das palavras')
    : semBaralho
      ? t('Sem palavras guardadas desta sessão: guarde algumas para jogar')
      : null;
  const fatos: [string, string, string?][] = [
    conteudo?.carregado
      ? [
          t('Guardadas'),
          selecionada.wordCount
            ? t('{guardadas} de {total}', {
                guardadas: numero(baralhoDaSelecionada?.palavras ?? 0),
                total: numero(selecionada.wordCount),
              })
            : '—',
          t('Palavras guardadas como cartão, do total de palavras da transcrição'),
        ]
      : [t('Palavras'), selecionada.wordCount ? numero(selecionada.wordCount) : '—'],
    [t('Duração'), minutosDe(selecionada.durationStr) || '—'],
    [t('Idioma'), nomeDoIdioma(selecionada.idioma) || '—'],
    [t('Data'), selecionada.date || '—'],
  ];
  /* A LINHA PATROCINADA (flag `anuncios`, desligada de fábrica; sem provedor não desenha nada): entre a
     2ª e a 3ª gravação, só em página com pelo menos duas. No celular a gravação escolhida fica presa ao
     pé, com o botão "Abrir", e qualquer linha passaria colada nele ao rolar: ali o espaço não existe
     (`anuncios.js:132-137` do protótipo; spec, "Linha patrocinada na Biblioteca"). */
  const linhaPatrocinada = visiveis.length >= 2 && !noCelular();
  // Retomar captura: só sessões de áudio têm captura (documento e vídeo importado não).
  const podeRetomar = !!aoRetomar && selecionada.type === 'audio';

  return (
    <div className="q-palco q-bib" ref={palco}>
      {cabecalho}
      {campoDeBusca}
      {abas}

      <div className="q-bib-corpo">
        <div className="q-bib-col">
          <div className="q-lista" role="group" aria-label={t('Gravações')}>
            {visiveis.map((g, i) => {
              const Icone = ICONE_DO_TIPO[g.type] ?? Mic;
              const detalhes = [g.date, minutosDe(g.durationStr), nomeDoIdioma(g.idioma)].filter(Boolean).join(' · ');
              const linha = (fim: ReactNode, marca?: ReactNode, titulo?: string) => (
                <button
                  type="button"
                  className="q-linha"
                  data-px-grav={g.id}
                  aria-pressed={g.id === selecionada.id}
                  onClick={() => {
                    setEscolhida(g.id);
                    redesenhar('detalhe');
                  }}
                  onDoubleClick={duploCliqueAbre ? () => aoAbrir(g) : undefined}
                >
                  {sinal ? (
                    <DesenhoSinal nome={desenhoDaGravacao(g)} />
                  ) : (
                    <span className="q-ic" aria-hidden>
                      <Icone />
                    </span>
                  )}
                  <span>
                    <b>{g.title}</b>
                    <small>
                      {detalhes}
                      {marca}
                    </small>
                  </span>
                  <span className="q-fim" title={titulo}>
                    {fim}
                  </span>
                </button>
              );
              /* `telas.js:430-436`: o número é o das palavras GUARDADAS, e a linha traz Revisar e Jogar. */
              const bar = conteudo?.daSessao(g.id);
              return (
                <Fragment key={g.id}>
                  {conteudo ? (
                    <div className="ct-linha-caixa fx-bib-caixa">
                      {linha(
                        bar
                          ? tp(bar.palavras, '{n} palavra', '{n} palavras', { n: numero(bar.palavras) })
                          : g.pronta === false || !conteudo.carregado
                            ? palavrasDe(g)
                            : t('sem cartões'),
                        conteudo.emUso === g.id && (
                          <>
                            {' · '}
                            <span className="fs-em-uso">
                              <Check aria-hidden />
                              {t('em uso')}
                            </span>
                          </>
                        ),
                        t('Palavras guardadas como cartão nesta sessão'),
                      )}
                      {bar && (
                        <span className="fx-bib-acoes">
                          <button
                            type="button"
                            className="q-ctl ct-so-icone"
                            disabled={!bar.paraHoje}
                            aria-label={
                              bar.paraHoje
                                ? t('Revisar {titulo}: {n} para hoje', { titulo: g.title, n: bar.paraHoje })
                                : t('Revisar {titulo}: nada vence hoje', { titulo: g.title })
                            }
                            title={
                              bar.paraHoje ? t('Revisar · {n} para hoje', { n: bar.paraHoje }) : t('Nada vence hoje')
                            }
                            onClick={() => aoRevisar(g)}
                          >
                            <Target aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="q-ctl ct-so-icone"
                            aria-label={t('Jogar com {titulo}', { titulo: g.title })}
                            title={t('Jogar com esta sessão: ela vira o conteúdo escolhido')}
                            onClick={() => aoJogar(g)}
                          >
                            <Gamepad2 aria-hidden />
                          </button>
                        </span>
                      )}
                    </div>
                  ) : (
                    linha(palavrasDe(g))
                  )}
                  {i === 1 && linhaPatrocinada && <EspacoDeAnuncio espaco="bib-infeed" formato="nativo" />}
                </Fragment>
              );
            })}
          </div>

          {conteudo?.outro && (
            <button type="button" className="ex-lig fs-outro-idioma" onClick={conteudo.outro.aoIr}>
              <Languages aria-hidden />
              {tp(conteudo.outro.quantas, 'Ver a gravação em {idioma}', 'Ver as {n} gravações em {idioma}', {
                idioma: conteudo.outro.nome,
              })}
            </button>
          )}
          {conteudo ? (
            <button type="button" className="q-linha q-bib-nova" data-fx="trazer" onClick={conteudo.aoTrazer}>
              <span className="q-bib-nova-dentro">
                <span className="q-ic" aria-hidden>
                  <Plus />
                </span>
                <span>
                  <b>{t('Trazer ou capturar')}</b>
                  <small>{t('Vídeo, áudio, PDF, texto ou captura ao vivo.')}</small>
                </span>
              </span>
            </button>
          ) : (
            <button type="button" className="q-linha q-bib-nova" data-px="capturar" onClick={aoCapturar}>
              <span className="q-bib-nova-dentro">
                <span className="q-ic" aria-hidden>
                  <Mic />
                </span>
                <span>
                  <b>{t('Capturar outra sessão')}</b>
                  <small>{t('O que você ouvir vira texto, palavras e jogos.')}</small>
                </span>
              </span>
            </button>
          )}

          <div className="q-faixa q-bib-paginas">
            <button
              type="button"
              className="q-ctl"
              data-px-pag="-1"
              disabled={atual === 0}
              onClick={() => {
                setPagina(atual - 1);
                redesenhar('lista', -1);
              }}
            >
              <ChevronLeft aria-hidden /> {t('Anterior')}
            </button>
            <span className="q-espaco" />
            <span className="q-tempo" aria-label={t('Página {n} de {total}', { n: atual + 1, total: paginas })}>
              {atual + 1} / {paginas}
            </span>
            <span className="q-espaco" />
            <button
              type="button"
              className="q-ctl"
              data-px-pag="1"
              disabled={atual >= paginas - 1}
              onClick={() => {
                setPagina(atual + 1);
                redesenhar('lista', 1);
              }}
            >
              {/* No protótipo esta seta sai menor que a de "Anterior" (16 px, `telas.js:428`). */}
              {t('Próxima')} <ChevronRight aria-hidden style={{ width: 16, height: 16, verticalAlign: -3 }} />
            </button>
          </div>
        </div>

        <section
          className={`q-cartao q-bib-det${motivoSemJogo ? ' q-bib-det-motivo' : ''}`}
          aria-label={t('Gravação selecionada')}
        >
          {/* No desenho do Sinal (flag `visual_sinal`) a gravação escolhida aparece em partículas, no alto do painel. */}
          {sinal && (
            <CenaSinal className="s-cena-da-vitrine" cena={{ tipo: 'desenho', nome: desenhoDaGravacao(selecionada) }} />
          )}
          <div className="q-bib-topo">
            <span className="q-ic" aria-hidden>
              <IconeDaSelecionada />
            </span>
            <div>
              <p className="q-bib-tags">
                <span className="q-tag">{rotuloDoTipo(selecionada.type)}</span>
                {conteudo?.emUso === selecionada.id && <span className="q-tag ct-rv">{t('Em uso')}</span>}
                {selecionada.pinned && <span className="q-tag">{t('Fixada')}</span>}
                {semTexto && <span className="q-tag off">{palavrasDe(selecionada)}</span>}
              </p>
              <h2>{selecionada.title}</h2>
            </div>
          </div>

          <dl className="q-bib-fatos">
            {fatos.map(([rotulo, valor, dica]) => (
              <div key={rotulo} title={dica}>
                <dt>{rotulo}</dt>
                <dd>{valor}</dd>
              </div>
            ))}
          </dl>

          <div className="q-bib-acoes" role="toolbar" aria-label={t('Ações da gravação selecionada')}>
            <button type="button" className="q-ctl pri" onClick={() => aoAbrir(selecionada)}>
              <BookOpen aria-hidden /> {t('Abrir')}
            </button>
            <div className="q-acoes">
              <button
                type="button"
                className="q-ctl"
                data-px="jogar"
                disabled={semTexto || semBaralho}
                aria-describedby={motivoSemJogo ? 'q-bib-motivo' : undefined}
                title={conteudo ? t('Esta sessão vira o conteúdo escolhido e o Jogar abre') : undefined}
                onClick={() => aoJogar(selecionada)}
              >
                <Gamepad2 aria-hidden /> {t('Jogar com esta')}
              </button>
              <button
                type="button"
                className="q-ctl"
                disabled={semTexto || semBaralho}
                aria-describedby={motivoSemJogo ? 'q-bib-motivo' : undefined}
                title={conteudo ? t('Esta sessão vira o conteúdo escolhido e a revisão abre') : undefined}
                onClick={() => aoRevisar(selecionada)}
              >
                {conteudo && <Target aria-hidden />} {t('Revisar palavras')}
              </button>
            </div>
            {motivoSemJogo && (
              <p id="q-bib-motivo" className="q-bib-motivo" data-testid="motivo-sem-jogo" title={motivoSemJogo}>
                {motivoSemJogo}
              </p>
            )}
            {(aoExportar || aoRetomar) && (
              <div className="q-acoes q-bib-cuidar q-bib-levar">
                {aoExportar && (
                  <button
                    type="button"
                    className="q-ctl"
                    aria-haspopup="dialog"
                    onClick={() => aoExportar(selecionada)}
                  >
                    <Download aria-hidden /> {t('Exportar transcrição')}
                  </button>
                )}
                {aoRetomar && (
                  <button
                    type="button"
                    className="q-ctl"
                    disabled={!podeRetomar}
                    onClick={() => aoRetomar(selecionada)}
                  >
                    {t('Retomar captura')}
                  </button>
                )}
              </div>
            )}
            {(aoFixar || aoRenomear || aoExcluir) && (
              <div className="q-acoes q-bib-cuidar">
                {aoFixar && (
                  <button type="button" className="q-ctl" onClick={() => aoFixar(selecionada)}>
                    {selecionada.pinned ? t('Desafixar') : t('Fixar no topo')}
                  </button>
                )}
                {aoRenomear && (
                  <button type="button" className="q-ctl" onClick={() => aoRenomear(selecionada)}>
                    {t('Renomear')}
                  </button>
                )}
                {aoExcluir && (
                  <button type="button" className="q-ctl perigo" onClick={() => aoExcluir(selecionada)}>
                    {t('Excluir')}
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

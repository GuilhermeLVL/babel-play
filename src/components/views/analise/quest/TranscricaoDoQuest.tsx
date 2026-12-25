import '../../../../styles/etiquetas.css';

import {
  AlertTriangle,
  BookOpen,
  CircleHelp,
  MessagesSquare,
  MoreHorizontal,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import { Fragment, type ReactNode, type RefObject, useEffect, useMemo, useRef, useState } from 'react';

import { FLAG_VISUAL_SINAL } from '../../../../core/planos';
import { chaveAtiva } from '../../../../core/texto/chaveAtiva';
import { type EstadoNoCaderno, estadoNoCaderno, resumoDasEtiquetas } from '../../../../core/vocabulario/etiquetas';
import type { FalaDaAnalise } from '../../../../lib/analise/tiposDaAnalise';
import { type Etiquetador, useSnapshotDasEtiquetas } from '../../../../lib/etiquetas/indiceDeEtiquetas';
import { descricaoDaLinha } from '../../../../lib/etiquetas/rotulos';
import { useFlag } from '../../../../lib/flags';
import { t } from '../../../../lib/i18n';
import {
  criarMarcador,
  ESPERA_DO_AVISO_MS,
  type GuiaDaFala,
  pedacosDaFrase,
  seguirFala,
} from '../../../../lib/polimento/sessao';
import { toast } from '../../../Toast';
import { Dialogo, fecharDialogoDe } from '../../../ui';
import { Filtros, Painel, Seg } from '../../sinal/pecas';

/** Um ajuste de "Ajustar exibição": o nome, as opções e a escolhida. */
export interface AjusteDeExibicao {
  rotulo: string;
  opcoes: ReadonlyArray<readonly [valor: string, rotulo: string]>;
  atual: string;
  aoEscolher: (valor: string) => void;
}

/** Uma palavra desta sessão que já está no caderno. */
interface PalavraDaSessao {
  id: string;
  word: string;
  translation?: string;
  cefrLevel?: string;
  sentence?: string;
  /** O idioma da palavra (o do cartão): é com ele que o estado no caderno é lido. */
  srcLang?: string;
}

type FiltroDasPalavras = 'todas' | EstadoNoCaderno;

/** O estado no caderno com o nome da etiqueta (a cor da palavra na lista é a mesma da legenda). */
const etiquetaDoEstado = (e: EstadoNoCaderno | undefined) => (e === 'nova' ? 'salva' : e);

/**
 * A ABA TRANSCRIÇÃO DO DESENHO NOVO — a marcação do primeiro painel de `PAINEIS_DA_SESSAO`
 * (`telas3.js:64-70`): três chips, as falas com CADA PALAVRA numa `span.w`, e o player preso embaixo.
 *
 *   · tocar numa fala (ou em "Opções da fala") abre a folha da frase, a mesma da captura
 *     (`telas3.js:175-177`, item D53); quem a monta é a `Analysis`;
 *   · "Ouvir este trecho" faz o player recomeçar daquela fala (`telas3.js:174`);
 *   · enquanto toca, a fala ativa acende e as palavras dela vão sendo marcadas (`tocar()`,
 *     `telas3.js:28-62`, item D51), em `lib/polimento/sessao.ts`, no tempo do som de verdade: pausar
 *     mantém o que já foi marcado, retomar continua, e um salto recomeça limpo.
 *
 * Só apresentação: nenhuma regra mora aqui. A `Analysis` entrega as falas, o estado e as ações.
 */
export default function TranscricaoDoQuest({
  falas,
  estado,
  aoTentarDeNovo,
  documento,
  indiceAtivo,
  tocando,
  classes,
  traducaoPrimeiro,
  ocultarOriginal,
  falaOculta = null,
  aoRevelarFala,
  traducaoDe,
  idiomaDaTraducao,
  procedencia,
  player,
  palavras,
  podeOuvir,
  aoOuvir,
  aoAbrirFala,
  aoAbrirPalavra,
  ajustes,
  audio,
  velocidade = 1,
  palavraFalada,
  vozAvisaPalavra = true,
  escolhida,
  etiquetador,
  idiomaDasFalas,
  maisAjustes,
}: {
  falas: readonly FalaDaAnalise[];
  /** A transcrição ainda está vindo, chegou, ou o pedido falhou. */
  estado: 'carregando' | 'pronta' | 'erro';
  aoTentarDeNovo: () => void;
  /** Sessão de documento: sem player e sem tempo. */
  documento: boolean;
  /** A fala em que o player está (`-1` = nenhuma). */
  indiceAtivo: number;
  /** O player está tocando: só então a fala acende e as palavras são marcadas. */
  tocando: boolean;
  /** As classes de "Ajustar exibição" (`t-sepia f-serif s-grande`), as mesmas da tela de sempre. */
  classes: string;
  traducaoPrimeiro: boolean;
  ocultarOriginal: boolean;
  /** Escuta guiada: o `index` da fala com o texto oculto até a etapa de ler (`null` = nenhuma). */
  falaOculta?: number | null;
  /** Tocar numa fala oculta revela o texto (etapa de ler) em vez de abrir a folha, que o mostraria. */
  aoRevelarFala?: () => void;
  /** A tradução que a fala mostra agora (a polida, quando é ela a escolhida). */
  traducaoDe: (fala: FalaDaAnalise) => { texto: string; polida: boolean };
  /** O idioma da tradução, para o `lang` da linha traduzida. */
  idiomaDaTraducao?: string;
  /** De onde veio a transcrição (o chip "Procedência" diz isto ao toque). */
  procedencia: string | null;
  /** A faixa do player, já montada. Documento não tem. */
  player?: ReactNode;
  palavras: readonly PalavraDaSessao[];
  /** Há como ouvir esta fala aqui (o áudio gravado, ou uma voz para o idioma dela)? */
  podeOuvir: (fala: FalaDaAnalise) => boolean;
  /** "Ouvir este trecho": o player recomeça desta fala. */
  aoOuvir: (fala: FalaDaAnalise) => void;
  /** Abre a folha da frase desta fala. */
  aoAbrirFala: (fala: FalaDaAnalise) => void;
  aoAbrirPalavra: (palavra: string, frase: string) => void;
  ajustes: readonly AjusteDeExibicao[];
  /** O `<audio>` do áudio gravado. Com ele, a marcação das palavras segue o tempo do áudio. */
  audio?: RefObject<HTMLAudioElement | null>;
  /** Sem áudio gravado, a velocidade da voz que narra (a cadência da marcação a acompanha). */
  velocidade?: number;
  /**
   * Sem áudio gravado: a tela põe aqui quem recebe o aviso de palavra da voz (`boundary`), e o player
   * o chama com a posição da fala e o caractere que está sendo dito.
   */
  palavraFalada?: { current: ((posicao: number, charIndex: number) => void) | null };
  /** A voz que narra avisa a palavra? A voz do site (o headset) não avisa: vale só a cadência. */
  vozAvisaPalavra?: boolean;
  /** O id da fala (`id`, ou o índice sem ele) em que o painel da frase está aberto: ela fica marcada. */
  escolhida?: string | null;
  /** As ETIQUETAS DE PALAVRAS (`lib/etiquetas`): `null`/ausente = desligadas. */
  etiquetador?: Etiquetador | null;
  /** O idioma das falas que não trazem o próprio (o da sessão). */
  idiomaDasFalas?: string;
  /** Só o desenho do Sinal: o que mais entra em "Ajustes" (o modo de leitura). */
  maisAjustes?: ReactNode;
}) {
  const [verPalavras, setVerPalavras] = useState(false);
  const [filtro, setFiltro] = useState<FiltroDasPalavras>('todas');
  /* O estado de cada palavra da sessão no caderno (vale com as etiquetas desligadas: é o filtro do diálogo). */
  const caderno = useSnapshotDasEtiquetas();
  const estadoDaPalavra = (c: PalavraDaSessao) =>
    estadoNoCaderno(caderno.caderno, chaveAtiva(c.word, c.srcLang || idiomaDasFalas), c.srcLang || idiomaDasFalas);
  const filtradas = filtro === 'todas' ? palavras : palavras.filter((c) => estadoDaPalavra(c) === filtro);
  const [ajustando, setAjustando] = useState(false);

  /* O PLAYER MARCA PALAVRA POR PALAVRA (`tocar()` e `pararPlayer()`, `telas3.js:16-62`), e quem manda é
     o SOM. Com áudio gravado, a fala e a palavra saem do tempo do `<audio>`; sem ele, da voz que
     narra. Pausar mantém o que já foi marcado; um salto (anterior, próxima, "Ouvir este trecho")
     recomeça limpo, como `tocar(i)` no protótipo. */
  const raiz = useRef<HTMLDivElement>(null);
  /* No desenho do Sinal (flag `visual_sinal`; protótipo "Frasy Sinal"): três jeitos de ver o texto, a busca dentro dele e os
     ajustes num painel; a fala é uma linha só, com o tempo ao lado. A marcação das palavras é a mesma. */
  const sinal = useFlag(FLAG_VISUAL_SINAL);
  const [jeito, setJeito] = useState<'fala' | 'lado' | 'original'>('fala');
  const [busca, setBusca] = useState('');
  const marcador = useMemo(() => criarMarcador(() => raiz.current, sinal ? '.st-fala' : '.qs-fala'), [sinal]);
  const linhaDeAntes = useRef(-1);
  const posicao = tocando && !documento ? falas.findIndex((f) => f.index === indiceAtivo) : -1;
  const falasDeAgora = useRef(falas);
  falasDeAgora.current = falas;

  /* ÁUDIO GRAVADO: a cada quadro (e a cada `timeupdate`, para a aba em segundo plano), a fala em que o
     áudio está e a fração dela que já tocou dizem quantas palavras marcar. As gravações não guardam o
     tempo de cada palavra: dentro da fala a marcação é proporcional, do começo ao fim gravados dela. */
  useEffect(() => {
    if (!audio || !tocando || documento) return;
    let quadro = 0;
    let feito = '';
    const acerta = () => {
      const a = audio.current;
      const todas = falasDeAgora.current;
      if (!a) return;
      const t = a.currentTime;
      let i = -1;
      for (let n = 0; n < todas.length; n++) if (todas[n].startTime <= t) i = n;
      if (i < 0) return;
      const fala = todas[i];
      const inicio = fala.inicioExato ?? fala.startTime;
      const fim =
        fala.fimExato && fala.fimExato > inicio
          ? fala.fimExato
          : (todas[i + 1]?.startTime ?? (Number.isFinite(a.duration) && a.duration > inicio ? a.duration : inicio + 6));
      const n = pedacosDaFrase(fala.original).length;
      const fracao = Math.min(1, Math.max(0, (t - inicio) / Math.max(0.05, fim - inicio)));
      const k = t < inicio ? 0 : Math.min(n, Math.floor(fracao * n) + 1);
      if (feito === `${i}:${k}`) return;
      feito = `${i}:${k}`;
      const antes = linhaDeAntes.current;
      if (antes !== -1 && i !== antes && i !== antes + 1) marcador.parar();
      marcador.ate(i, k);
      linhaDeAntes.current = i;
    };
    const laco = () => {
      acerta();
      quadro = requestAnimationFrame(laco);
    };
    laco();
    const a = audio.current;
    a?.addEventListener('timeupdate', acerta);
    return () => {
      cancelAnimationFrame(quadro);
      a?.removeEventListener('timeupdate', acerta);
    };
  }, [audio, tocando, documento, marcador]);

  /* SEM ÁUDIO GRAVADO: o player narra por voz, fala a fala. A palavra é a que a voz avisa; a voz que
     não avisa segue a cadência estimada pela velocidade. Pausar cala a voz e retomar relê a fala: a
     marcação dela recomeça junto. */
  const guia = useRef<GuiaDaFala | null>(null);
  useEffect(() => {
    if (audio) return;
    if (posicao < 0) {
      marcador.pausar();
      guia.current = null;
      return;
    }
    const antes = linhaDeAntes.current;
    if (antes !== -1 && posicao !== antes && posicao !== antes + 1) marcador.parar();
    linhaDeAntes.current = posicao;
    const fala = falasDeAgora.current[posicao];
    guia.current = seguirFala(marcador, {
      linha: posicao,
      texto: fala.original || fala.translation || '',
      palavras: pedacosDaFrase(fala.original),
      velocidade,
    });
    guia.current.comecou(vozAvisaPalavra ? ESPERA_DO_AVISO_MS : 0);
  }, [audio, posicao, marcador, velocidade, vozAvisaPalavra]);
  useEffect(() => {
    if (!palavraFalada) return;
    palavraFalada.current = (p, charIndex) => {
      if (p === linhaDeAntes.current) guia.current?.palavra(charIndex);
    };
    return () => {
      palavraFalada.current = null;
    };
  }, [palavraFalada]);
  useEffect(() => () => marcador.parar(), [marcador]);

  const barraDoSinal = (
    <div className="st-ptr-barra">
      <Seg<'fala' | 'lado' | 'original'>
        rotulo={t('Como ver o texto')}
        valor={jeito}
        aoTrocar={setJeito}
        opcoes={[
          { id: 'fala', rotulo: t('Fala a fala') },
          { id: 'lado', rotulo: t('Lado a lado') },
          { id: 'original', rotulo: t('Original') },
        ]}
      />
      <input
        type="search"
        autoComplete="off"
        placeholder={t('Buscar')}
        aria-label={t('Buscar nesta gravação')}
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />
      <Painel rotulo={t('Ajustes')} classe="st-b o" nome="ajustes-do-texto">
        {ajustes.map((a) => (
          <Fragment key={a.rotulo}>
            <h3>{t(a.rotulo)}</h3>
            <Filtros<string>
              rotulo={t(a.rotulo)}
              valor={a.atual}
              aoTrocar={a.aoEscolher}
              opcoes={a.opcoes.map(([id, rotulo]) => ({ id, rotulo: t(rotulo) }))}
            />
          </Fragment>
        ))}
        {maisAjustes}
        <h3>{t('De onde veio o texto')}</h3>
        <p data-testid="procedencia">{procedencia ?? t('Esta sessão não registrou de onde veio a transcrição.')}</p>
      </Painel>
    </div>
  );
  const barra = sinal ? (
    barraDoSinal
  ) : (
    <div className="q-acoes qs-barra">
      <button
        type="button"
        className="q-chip"
        data-testid="procedencia"
        onClick={() =>
          toast.info(
            procedencia
              ? t('Procedência: {origem}', { origem: procedencia })
              : t('Esta sessão não registrou de onde veio a transcrição.'),
          )
        }
      >
        <CircleHelp aria-hidden /> {t('Procedência')}
      </button>
      <button type="button" className="q-chip" aria-haspopup="dialog" onClick={() => setVerPalavras(true)}>
        <BookOpen aria-hidden /> {t('Palavras desta sessão')} <span className="qs-n">{palavras.length}</span>
      </button>
      <button type="button" className="q-chip" aria-haspopup="dialog" onClick={() => setAjustando(true)}>
        <SlidersHorizontal aria-hidden /> {t('Ajustar exibição')}
      </button>
    </div>
  );

  const texto = (
    <>
      {barra}

      {estado === 'carregando' ? (
        <div
          className="q-lista"
          aria-busy="true"
          aria-label={t('Carregando a transcrição')}
          data-testid="falas-carregando"
        >
          <div className="q-esqueleto qs-esqueleto" />
          <div className="q-esqueleto qs-esqueleto" />
          <div className="q-esqueleto qs-esqueleto" />
        </div>
      ) : estado === 'erro' ? (
        <div className="q-vazio" role="alert">
          <span className="q-ic">
            <AlertTriangle aria-hidden />
          </span>
          <h2>{t('Não deu para carregar a transcrição')}</h2>
          <p>{t('Confira a conexão e tente de novo. A gravação continua guardada.')}</p>
          <button type="button" className="q-ctl pri" onClick={aoTentarDeNovo}>
            <RotateCcw aria-hidden /> {t('Tentar de novo')}
          </button>
        </div>
      ) : falas.length === 0 ? (
        <div className="q-vazio">
          <span className="q-ic">
            <MessagesSquare aria-hidden />
          </span>
          <h2>{t('Sem texto nesta sessão')}</h2>
          <p>{t('Esta gravação não tem transcrição. Quando houver falas, elas aparecem aqui, com a tradução.')}</p>
        </div>
      ) : (
        <div
          ref={raiz}
          className={sinal ? `st-txs ${classes}` : `transcrito qs-falas ${classes}`}
          data-jeito={sinal ? jeito : undefined}
          role="group"
          aria-label={documento ? t('Texto da sessão') : t('Transcrição da sessão')}
        >
          {falas.map((fala, i) => {
            const traducao = traducaoDe(fala);
            const pedacos = pedacosDaFrase(fala.original);
            const langDaFala = fala.lang || idiomaDasFalas;
            const etiquetas = etiquetador ? pedacos.map((p) => etiquetador.etiqueta(p, langDaFala)) : null;
            const descricao = etiquetas
              ? descricaoDaLinha(resumoDasEtiquetas(pedacos.map((p, k) => [p, etiquetas[k]] as const)))
              : undefined;
            const oculta = falaOculta === fala.index;
            const original = !ocultarOriginal && !oculta && (
              <span className={sinal ? 'st-or' : 'qs-o'} lang={fala.lang || undefined}>
                {pedacos.map((p, k) => (
                  // As palavras de uma fala não mudam de ordem: o índice é a identidade delas.
                  <Fragment key={k}>
                    {k > 0 && ' '}
                    <span className="w" data-etiqueta={etiquetas?.[k]}>
                      {p}
                    </span>
                  </Fragment>
                ))}
              </span>
            );
            const traduzida = !oculta && traducao.texto && (
              <span
                className={sinal ? 'st-tz' : 'qs-t'}
                lang={idiomaDaTraducao || undefined}
                data-polida={traducao.polida ? '' : undefined}
              >
                {traducao.texto}
              </span>
            );
            const ativa = i === posicao;
            const marcada = !!escolhida && (fala.id ?? String(fala.index)) === escolhida;
            if (sinal) {
              const q = busca.trim().toLocaleLowerCase();
              const casa = !q || `${fala.original} ${traducao.texto}`.toLocaleLowerCase().includes(q);
              return (
                <div
                  key={fala.index}
                  className={ativa || marcada ? 'st-fala on' : 'st-fala'}
                  data-fala={fala.index}
                  hidden={!casa}
                >
                  <span className="st-tp">{fala.time}</span>
                  <button
                    type="button"
                    className="st-fala-texto"
                    aria-current={ativa || marcada ? 'true' : undefined}
                    aria-description={descricao}
                    onClick={() => (oculta && aoRevelarFala ? aoRevelarFala() : aoAbrirFala(fala))}
                  >
                    {fala.speaker !== '-' && <span className="st-quem">{fala.speaker}</span>}
                    {oculta && <span className="st-or">{t('Texto oculto')}</span>}
                    {traducaoPrimeiro && jeito === 'fala' && traduzida}
                    {original}
                    {jeito !== 'original' && !(traducaoPrimeiro && jeito === 'fala') && traduzida}
                  </button>
                  <span className="st-ax">
                    {podeOuvir(fala) && !documento && (
                      <button
                        type="button"
                        className="st-lk"
                        aria-label={t('Ouvir este trecho')}
                        data-px-ouvir={fala.index}
                        onClick={() => aoOuvir(fala)}
                      >
                        {t('Ouvir')}
                      </button>
                    )}
                    <button
                      type="button"
                      className="st-lk"
                      aria-label={t('Opções da fala')}
                      data-px-opcoes={fala.index}
                      disabled={oculta}
                      onClick={() => aoAbrirFala(fala)}
                    >
                      {t('Estudar')}
                    </button>
                  </span>
                </div>
              );
            }
            return (
              <div key={fala.index} className={ativa ? 'qs-fala ativa' : 'qs-fala'} data-fala={fala.index}>
                <button
                  type="button"
                  className="qs-fala-texto"
                  aria-current={ativa || marcada ? 'true' : undefined}
                  aria-description={descricao}
                  data-frase-escolhida={marcada ? '' : undefined}
                  onClick={() => (oculta && aoRevelarFala ? aoRevelarFala() : aoAbrirFala(fala))}
                >
                  <span className="qs-meta">
                    {fala.speaker !== '-' && <span className="qs-quem">{fala.speaker}</span>}
                    {fala.time && <span className="qs-tempo tn">{fala.time}</span>}
                    {traducao.polida && <span className="q-tag">{t('Polida')}</span>}
                  </span>
                  {oculta && <span className="qs-o qs-oculto">{t('Texto oculto')}</span>}
                  {traducaoPrimeiro ? (
                    <>
                      {traduzida}
                      {original}
                    </>
                  ) : (
                    <>
                      {original}
                      {traduzida}
                    </>
                  )}
                </button>
                <div className="qs-acoes-da-fala">
                  {podeOuvir(fala) && !documento && (
                    <button
                      type="button"
                      className="q-ctl"
                      aria-label={t('Ouvir este trecho')}
                      data-px-ouvir={fala.index}
                      onClick={() => aoOuvir(fala)}
                    >
                      <Volume2 aria-hidden />
                    </button>
                  )}
                  <button
                    type="button"
                    className="q-ctl"
                    aria-label={t('Opções da fala')}
                    data-px-opcoes={fala.index}
                    disabled={oculta}
                    onClick={() => aoAbrirFala(fala)}
                  >
                    <MoreHorizontal aria-hidden />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );

  return (
    <>
      {sinal ? <div className="st-ptr">{texto}</div> : texto}

      {player}

      {/* AS PALAVRAS DESTA SESSÃO que já estão no caderno. */}
      {verPalavras && (
        <Dialogo
          icone={BookOpen}
          titulo={t('Palavras desta sessão')}
          sub={t('As que esta gravação já pôs no seu caderno.')}
          aoFechar={() => setVerPalavras(false)}
        >
          {palavras.length ? (
            <div className="dlg-corpo qs-miolo q-lista">
              <div className="etq-filtros q-abas q-seg" role="group" aria-label={t('Mostrar')}>
                {(
                  [
                    ['todas', t('Todas')],
                    ['nova', t('Salvas')],
                    ['aprendendo', t('Aprendendo')],
                    ['dominada', t('Dominadas')],
                  ] as Array<[FiltroDasPalavras, string]>
                ).map(([valor, rotulo]) => (
                  <button
                    key={valor}
                    type="button"
                    className="q-aba"
                    aria-pressed={filtro === valor}
                    onClick={() => setFiltro(valor)}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
              {filtradas.length === 0 && <p className="q-texto">{t('Nenhuma palavra desta sessão neste grupo.')}</p>}
              {filtradas.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className="q-linha"
                  onClick={(e) => {
                    fecharDialogoDe(e.currentTarget);
                    aoAbrirPalavra(c.word.toLowerCase(), c.sentence || c.word);
                  }}
                >
                  <span>
                    <b data-etiqueta={etiquetaDoEstado(estadoDaPalavra(c))}>{c.word}</b>
                    {c.translation && <small>{c.translation}</small>}
                  </span>
                  {c.cefrLevel && <span className="q-fim">{c.cefrLevel}</span>}
                </button>
              ))}
            </div>
          ) : (
            <div className="dlg-corpo qs-miolo">
              <p className="q-texto">
                {t(
                  'Nenhuma palavra desta sessão foi para o caderno ainda. Toque numa fala e depois numa palavra para analisá-la e guardá-la.',
                )}
              </p>
            </div>
          )}
        </Dialogo>
      )}

      {/* AJUSTAR EXIBIÇÃO: os mesmos cinco ajustes, um por linha. */}
      {ajustando && (
        <Dialogo
          icone={SlidersHorizontal}
          titulo={t('Ajustar exibição')}
          sub={t('Vale para o texto desta tela.')}
          aoFechar={() => setAjustando(false)}
        >
          <div className="dlg-corpo qs-miolo qs-ajustes">
            {ajustes.map((a) => (
              <div key={a.rotulo} className="q-ajuste">
                <b>{a.rotulo}</b>
                <div className="q-abas q-seg" role="group" aria-label={a.rotulo}>
                  {a.opcoes.map(([valor, rotulo]) => (
                    <button
                      key={valor}
                      type="button"
                      className="q-aba"
                      aria-pressed={a.atual === valor}
                      onClick={() => a.aoEscolher(valor)}
                    >
                      {rotulo}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Dialogo>
      )}
    </>
  );
}

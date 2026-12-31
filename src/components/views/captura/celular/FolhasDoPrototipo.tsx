/* A folha traz o próprio CSS: ela abre também na Sessão, sem passar por Capturar. */
import '../../../../styles/capturaNoCelular.css';
import '../../../../styles/polimentoCaptura.css';
import '../../../../styles/etiquetas.css';
import '../../../../styles/sinalFolha.css';

import {
  ArrowLeft,
  Check,
  Copy,
  Gauge,
  Languages,
  Lock,
  MessageCircleReply,
  Mic,
  Plus,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';

import type { MarcaNaLinha } from '../../../../core/assistente/telaDoAssistente';
import { FLAG_VISUAL_SINAL } from '../../../../core/planos';
import { etiquetaSilenciosa } from '../../../../core/vocabulario/etiquetas';
import type { CorrecaoDaFala } from '../../../../data/apiDoAssistente';
import { type DictionaryResult, lookup } from '../../../../lib/dictionary';
import type { Etiquetador } from '../../../../lib/etiquetas/indiceDeEtiquetas';
import { rotuloDaEtiqueta } from '../../../../lib/etiquetas/rotulos';
import { useFlag } from '../../../../lib/flags';
import { t } from '../../../../lib/i18n';
import { direcaoDoTexto } from '../../../../lib/languages';
import { usePlanoDeEntrada } from '../../../../lib/planoAVenda';
import { comNomeDoPlano } from '../../../../lib/planoDeEntrada';
import { comemorarGuardada, entrarConteudoDaFolha, entrarFolha } from '../../../../lib/polimento/captura';
import { haVozPara } from '../../../../lib/voz/haVoz';
import { FiguraDaPalavra, FigurasDaFrase } from '../../../sinal/FigurasDaFrase';
import { toast } from '../../../Toast';
import { CorrecaoNaPagina } from '../assistente/AssistenteNaPagina';
import { rotuloDaMarca } from '../assistente/TextoComMarcas';
import ExplicacaoDaFrase from '../estudo/ExplicacaoDaFrase';
import { type FalaTocada, type NuanceNaFolhaDaFrase, palavrasDaFrase } from './FolhaDaFrase';
import FolhaDeBaixo from './FolhaDeBaixo';
import { useMarcar } from './MarcarNaFala';
import PainelDaFrase, { useModoDoPainel } from './PainelDaFrase';

const SombraDaFala = lazy(() => import('../../analise/SombraDaFala'));
const NuanceDaFrase = lazy(() => import('../nuance/NuanceDaFrase'));
const HistoricoDaPalavra = lazy(() => import('../../../vocab/HistoricoDaPalavra'));

type Consultar = (palavra: string, frase: string, lang?: string) => Promise<{ traducao: string }>;
type Salvar = (item: { palavra: string; frase?: string; lang?: string; traducao?: string }) => Promise<string>;

/** Sem resposta nisto (MT fora, rede lenta), a folha diz "sem tradução" em vez de esperar para sempre. */
const PACIENCIA_MS = 8000;
/** A resposta do fichamento quando a palavra entrou (`lib/captura/palavraDaFala.ts`: "adicionado ao seu deck"). */
const ENTROU = /adicionad/i;

/**
 * A FOLHA DA FRASE DO DESENHO NOVO — `abrirFrase()` de `telas.js:197-222` (itens D14 e D15 de
 * `fidelidade/casca-e-telas.md`): a frase, a tradução, cinco ações, a Nuance e as palavras como botões.
 *
 * A subida, a cascata e a descida são de `lib/polimento/dialogos.ts` (`telas.js:163-188`).
 * As ações são as de verdade (voz, repetir, copiar), as mesmas de `FolhaDaFrase`.
 */
function CorpoDaFrase({
  fala,
  aoOuvir,
  audioReal,
  semPratica = false,
  aoTocarPalavra,
  ehNova,
  guardada,
  aoPraticar,
  nuance,
  assistente,
  etiquetador,
  marcavel = false,
  aoSalvar,
  aoConsultar,
}: {
  fala: FalaTocada;
  /** Grifar e anotar (as falas desta captura). */
  marcavel?: boolean;
  /** Guardar a frase inteira como cartão. */
  aoSalvar?: Salvar;
  aoConsultar?: Consultar;
  aoOuvir: (texto: string, lang: string, lenta: boolean) => void;
  /** Toca o áudio REAL da fala, onde não há voz de leitura (o Quest) e a fala foi guardada. */
  audioReal?: (lenta: boolean) => void;
  /** Sem "Repetir eu": a nota da repetição usa o reconhecimento de voz do navegador. */
  semPratica?: boolean;
  aoTocarPalavra: (palavra: string) => void;
  ehNova?: (palavra: string) => boolean;
  /** A palavra já está no caderno. */
  guardada?: (palavra: string) => boolean;
  aoPraticar?: () => void;
  nuance?: NuanceNaFolhaDaFrase;
  assistente?: AssistenteNaFolha;
  /** As ETIQUETAS DE PALAVRAS nos botões de palavra (`data-etiqueta` e a `aria-description`). */
  etiquetador?: Etiquetador | null;
}) {
  const comFiguras = useFlag(FLAG_VISUAL_SINAL);
  /* Acompanha as flags: o nome do plano à venda (Plus com a v4) chega mesmo se elas vierem depois. */
  const planoDeEntrada = usePlanoDeEntrada();
  const [praticando, setPraticando] = useState(false);
  const marcar = useMarcar(marcavel ? { falaId: fala.id } : null);
  const [guardando, setGuardando] = useState<'nao' | 'indo' | 'foi'>('nao');
  const guardarFrase = () => {
    if (!aoSalvar || guardando !== 'nao') return;
    setGuardando('indo');
    aoSalvar({ palavra: fala.texto, lang: fala.lang, traducao: temTraducao ? fala.traducao : undefined }).then(
      (r) => {
        setGuardando(ENTROU.test(r) ? 'foi' : 'nao');
        toast.info(r);
      },
      () => {
        setGuardando('nao');
        toast.warn(t('Não deu para salvar agora.'));
      },
    );
  };
  const palavras = palavrasDaFrase(fala.texto, fala.lang);
  /* Os destaques da frase, um por trecho (a mesma palavra de nível repetida aparece uma vez). */
  const destaques = (assistente?.destaques ?? []).filter(
    (m, i, todas) => todas.findIndex((x) => x.tipo === m.tipo && x.texto.toLowerCase() === m.texto.toLowerCase()) === i,
  );
  const temTraducao = !!fala.traducao && fala.traducao !== '…';
  const vozDoOriginal = haVozPara(fala.lang);

  const copiar = () => {
    const texto = fala.traducao ? `${fala.texto}\n${fala.traducao}` : fala.texto;
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(texto))
      .then(
        () => toast.info(t('Frase copiada')),
        () => toast.warn(t('Não deu para copiar neste navegador.')),
      );
  };

  return (
    <>
      {comFiguras && (
        <FigurasDaFrase
          id={fala.id}
          texto={fala.texto}
          lang={fala.lang}
          aoTocar={aoTocarPalavra}
          aoConsultar={aoConsultar}
        />
      )}
      <p className="folha-frase" lang={fala.lang} dir={direcaoDoTexto(fala.lang)}>
        {fala.texto}
      </p>
      {temTraducao && (
        <p
          className="folha-frase-trad"
          lang={fala.langDaTraducao}
          dir={fala.langDaTraducao ? direcaoDoTexto(fala.langDaTraducao) : undefined}
        >
          {fala.traducao}
        </p>
      )}
      <CorrecaoNaPagina correcao={assistente?.correcao} lang={fala.lang} className="asst-correcao folha-correcao" />
      <div className="folha-grade">
        <button
          type="button"
          className="folha-acao pri"
          data-precisa={audioReal || vozDoOriginal ? undefined : 'voz'}
          data-sfx={audioReal ? 'none' : undefined}
          onClick={() => (audioReal ? audioReal(false) : aoOuvir(fala.texto, fala.lang, false))}
        >
          <Volume2 aria-hidden /> {t('Ouvir')}
        </button>
        <button
          type="button"
          className="folha-acao"
          data-precisa={audioReal || vozDoOriginal ? undefined : 'voz'}
          data-sfx={audioReal ? 'none' : undefined}
          onClick={() => (audioReal ? audioReal(true) : aoOuvir(fala.texto, fala.lang, true))}
        >
          <Gauge aria-hidden /> {t('Ouvir devagar')}
        </button>
        {temTraducao && fala.langDaTraducao && (
          <button
            type="button"
            className="folha-acao"
            data-precisa={haVozPara(fala.langDaTraducao) ? undefined : 'voz'}
            onClick={() => aoOuvir(fala.traducao, fala.langDaTraducao!, false)}
          >
            <Languages aria-hidden /> {t('Ouvir tradução')}
          </button>
        )}
        {!semPratica && (
          <button
            type="button"
            className="folha-acao"
            aria-pressed={praticando}
            onClick={() => {
              if (!praticando) aoPraticar?.();
              setPraticando((v) => !v);
            }}
          >
            <Mic aria-hidden /> {t('Repetir eu')}
          </button>
        )}
        <button type="button" className="folha-acao" onClick={copiar}>
          <Copy aria-hidden /> {t('Copiar')}
        </button>
        {marcar.botoes}
        {marcavel && aoSalvar && (
          <button type="button" className="folha-acao" disabled={guardando !== 'nao'} onClick={guardarFrase}>
            {guardando === 'foi' ? <Check aria-hidden /> : <Plus aria-hidden />}{' '}
            {guardando === 'foi' ? t('Guardada') : t('Guardar a frase')}
          </button>
        )}
        {/* "Como respondo?" (Fase C3): ajuda de idioma, sob pedido — a folha das sugestões abre na página. */}
        {assistente?.aoComoRespondo && (
          <button
            type="button"
            className="folha-acao"
            title={t('Sugestões para você responder com as suas palavras')}
            onClick={assistente.aoComoRespondo}
          >
            <MessageCircleReply aria-hidden /> {t('Como respondo?')}
          </button>
        )}
      </div>
      {marcar.nota}
      {destaques.length > 0 && assistente?.aoTocarDestaque && (
        <>
          <p className="folha-rotulo">{t('Destaques desta frase')}</p>
          <div className="folha-palavras folha-destaques" dir={direcaoDoTexto(fala.lang)}>
            {destaques.map((m) => (
              <button
                key={`${m.tipo}|${m.texto}`}
                type="button"
                lang={fala.lang}
                className="asst-marca"
                data-marca={m.tipo}
                aria-label={`${m.texto}, ${rotuloDaMarca(m)}`}
                onClick={() => assistente.aoTocarDestaque?.(m)}
              >
                {m.texto}
              </button>
            ))}
          </div>
        </>
      )}
      {praticando && (
        <Suspense fallback={null}>
          <SombraDaFala
            texto={fala.texto}
            idioma={fala.lang}
            aoOuvirOriginal={() => aoOuvir(fala.texto, fala.lang, false)}
          />
        </Suspense>
      )}
      {/* Em coluna (o painel da frase, 24/10/2026): primeiro a explicação, depois as outras formas. */}
      {nuance && (
        <ExplicacaoDaFrase
          fala={fala}
          destino={nuance.destino}
          contexto={nuance.contexto}
          aoConhecer={nuance.aoConhecer}
        />
      )}
      {/* `nuanceDaFrase()` de `telas.js:190-196`: no Grátis, com cadeado e um exemplo desfocado. */}
      {nuance && !nuance.disponivel && (
        <div className="q-aviso px-nuance">
          <span>
            <b>
              <Lock aria-hidden /> {t('Outras formas de dizer')}
            </b>
            <span className="px-nuance-previa" aria-hidden>
              <i>{t('Formal')}</i> {t('Vamos concluir a entrega ainda hoje?')} <i>{t('Informal')}</i>{' '}
              {t('E aí, sai hoje?')}
            </span>
            {t('Sua legenda já usa a Tradução rápida ao vivo, sem esperar.')}
          </span>
          {nuance.aoConhecer && (
            <button type="button" className="q-ctl" data-px="planos" onClick={nuance.aoConhecer}>
              {comNomeDoPlano(t('Conhecer o Premium'), planoDeEntrada)}
            </button>
          )}
        </div>
      )}
      {/* No Premium a Nuance é a de verdade: as formas vêm da nuvem, a pedido. */}
      {nuance?.disponivel && (
        <>
          <div className="q-aviso px-nuance">
            <span>
              <b>
                <Sparkles aria-hidden /> {t('Outras formas de dizer')}
              </b>
            </span>
          </div>
          <Suspense fallback={null}>
            <NuanceDaFrase
              fala={fala}
              destino={nuance.destino}
              contexto={nuance.contexto}
              falada={nuance.falada}
              disponivel
              aoConhecer={nuance.aoConhecer}
              aoEscolher={nuance.aoEscolher}
            />
          </Suspense>
        </>
      )}
      {palavras.length > 0 && (
        <>
          <p className="folha-rotulo">{t('Toque numa palavra')}</p>
          {/* A fila segue a ordem de leitura da frase: em árabe, a primeira palavra fica à direita. */}
          <div className="folha-palavras" dir={direcaoDoTexto(fala.lang)}>
            {palavras.map((p) => {
              const ja = !!guardada?.(p);
              const etiqueta = etiquetador?.etiqueta(p, fala.lang);
              return (
                <button
                  key={p}
                  type="button"
                  lang={fala.lang}
                  dir={direcaoDoTexto(fala.lang)}
                  data-nova={!ja && ehNova?.(p) ? '' : undefined}
                  data-aprendida={ja ? '' : undefined}
                  data-etiqueta={etiqueta}
                  data-forca={etiquetador?.forca(p, fala.lang)}
                  aria-description={etiqueta && !etiquetaSilenciosa(etiqueta) ? rotuloDaEtiqueta(etiqueta) : undefined}
                  onClick={() => aoTocarPalavra(p)}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

/**
 * A FOLHA DA PALAVRA DO DESENHO NOVO — `abrirPalavra()` de `telas.js:223-255` (item D16): voltar à
 * frase, a palavra, a pronúncia escrita, a tradução, três ações e o que o caderno respondeu.
 *
 * "Guardar" ficha a palavra de verdade (o mesmo fichamento de `FolhaDaPalavra`); quando entra, o
 * botão vira "Guardada" e sai a faísca.
 */
function CorpoDaPalavra({
  palavra,
  frase,
  lang,
  realce,
  jaGuardada = false,
  aoConsultar,
  aoOuvir,
  aoSalvar,
  aoVoltar,
  aoPraticar,
  semPratica = false,
  novaAba = false,
  falaId,
}: {
  palavra: string;
  /** A fala desta captura de onde ela veio: com ela, dá para grifar e anotar. */
  falaId?: string;
  frase: string;
  lang: string;
  realce?: RealceDaPalavra;
  jaGuardada?: boolean;
  aoConsultar: Consultar;
  aoOuvir: (texto: string, lang: string, lenta: boolean) => void;
  aoSalvar: Salvar;
  aoVoltar?: () => void;
  aoPraticar?: () => void;
  semPratica?: boolean;
  /** Os links do histórico abrem em nova aba (a captura não pode sair da tela). */
  novaAba?: boolean;
}) {
  const comFiguras = useFlag(FLAG_VISUAL_SINAL);
  const [glosa, setGlosa] = useState<string | null>(null);
  const [verbete, setVerbete] = useState<DictionaryResult | null>(null);
  const [status, setStatus] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [guardada, setGuardada] = useState(jaGuardada);
  const [praticando, setPraticando] = useState(false);
  const marcar = useMarcar(falaId ? { falaId, palavra } : null);
  const botao = useRef<HTMLButtonElement>(null);
  const acabouDeGuardar = useRef(false);

  /* O destaque do assistente que já traz o sentido (expressão, termo): ele é a glosa — a expressão não é a soma das
     palavras, e o dicionário diria outra coisa. */
  const sentidoPronto = realce?.sentido;
  useEffect(() => {
    let vivo = true;
    setGlosa(sentidoPronto ?? null);
    setStatus('');
    if (sentidoPronto) {
      void lookup(palavra, lang).then(
        (r) => vivo && setVerbete(r),
        () => undefined,
      );
      return () => {
        vivo = false;
      };
    }
    const desistir = setTimeout(() => vivo && setGlosa((g) => g ?? ''), PACIENCIA_MS);
    aoConsultar(palavra, frase, lang).then(
      (r) => vivo && setGlosa(r.traducao || ''),
      () => vivo && setGlosa(''),
    );
    void lookup(palavra, lang).then(
      (r) => vivo && setVerbete(r),
      () => undefined,
    );
    return () => {
      vivo = false;
      clearTimeout(desistir);
    };
  }, [palavra, frase, lang, aoConsultar, sentidoPronto]);

  /* `telas.js:248-253`: depois que o botão já mostra "Guardada" (o ícone novo é o que gira). */
  useLayoutEffect(() => {
    if (!guardada || !acabouDeGuardar.current || !botao.current) return;
    acabouDeGuardar.current = false;
    comemorarGuardada(botao.current);
  }, [guardada]);

  const ipa = verbete?.status === 'found' ? verbete.entry.ipa : '';

  const guardar = async () => {
    if (salvando || guardada) return;
    setSalvando(true);
    try {
      const resposta = await aoSalvar({ palavra, frase, lang, traducao: glosa || undefined });
      /* O fichamento responde com uma frase; só comemora o que ENTROU no caderno. A que ele recusou
         (repetida, sem tradução) mostra o motivo dele, sem faísca. */
      if (ENTROU.test(resposta)) {
        acabouDeGuardar.current = true;
        setGuardada(true);
        setStatus(t('No seu caderno. Ela volta nos jogos e na revisão.'));
      } else setStatus(resposta);
    } catch {
      setStatus(t('Não deu para salvar agora.'));
    }
    setSalvando(false);
  };

  return (
    <>
      {aoVoltar && (
        <button type="button" className="folha-voltar q-chip" data-px="voltar" onClick={aoVoltar}>
          <ArrowLeft aria-hidden /> {t('Voltar à frase')}
        </button>
      )}
      {comFiguras && <FiguraDaPalavra palavra={palavra} lang={lang} frase={frase} />}
      <p className="folha-pal" lang={lang} dir={direcaoDoTexto(lang)}>
        {palavra}
      </p>
      {realce && (
        <p className="folha-realce" data-marca={realce.tipo}>
          {realce.rotulo}
        </p>
      )}
      {ipa && <p className="folha-ipa">{ipa}</p>}
      <p className="folha-glosa">
        {glosa === null ? t('Consultando…') : glosa || t('Sem tradução para esta palavra.')}
      </p>
      <div className="folha-grade">
        <button type="button" className="folha-acao" onClick={() => aoOuvir(palavra, lang, false)}>
          <Volume2 aria-hidden /> {t('Ouvir')}
        </button>
        <button type="button" className="folha-acao" onClick={() => aoOuvir(palavra, lang, true)}>
          <Gauge aria-hidden /> {t('Ouvir devagar')}
        </button>
        {!semPratica && (
          <button
            type="button"
            className="folha-acao"
            aria-pressed={praticando}
            onClick={() => {
              if (!praticando) aoPraticar?.();
              setPraticando((v) => !v);
            }}
          >
            <Mic aria-hidden /> {t('Falar eu')}
          </button>
        )}
        <button
          ref={botao}
          type="button"
          className="folha-acao pri"
          data-px="guardar"
          data-sfx={guardada ? undefined : 'none'}
          onClick={() => void guardar()}
        >
          {guardada ? (
            <>
              <Check key="ok" aria-hidden /> {t('Guardada')}
            </>
          ) : (
            <>
              <Plus key="mais" aria-hidden /> {t('Guardar')}
            </>
          )}
        </button>
        {marcar.botoes}
      </div>
      {marcar.nota}
      <p className="folha-status" role="status">
        {status}
      </p>
      {praticando && (
        <Suspense fallback={null}>
          <SombraDaFala texto={palavra} idioma={lang} aoOuvirOriginal={() => aoOuvir(palavra, lang, false)} />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <HistoricoDaPalavra palavra={palavra} lang={lang} novaAba={novaAba} />
      </Suspense>
    </>
  );
}

/** O destaque do assistente ao vivo de onde a palavra veio (Fase C3): o tipo, o rótulo e, na expressão/termo, o sentido. */
export interface RealceDaPalavra {
  tipo: MarcaNaLinha['tipo'];
  rotulo: string;
  sentido?: string;
}

/** O que a folha da frase recebe do assistente ao vivo (Fase C3). Ausente = nada do assistente. */
export interface AssistenteNaFolha {
  /** As marcas da frase (expressões, termos, palavras acima do nível). */
  destaques?: ReadonlyArray<MarcaNaLinha>;
  correcao?: CorrecaoDaFala;
  aoTocarDestaque?: (m: MarcaNaLinha) => void;
  /** "Como respondo?" para esta frase; ausente = o recurso não existe nesta conta (ou a frase é sua). */
  aoComoRespondo?: () => void;
}

/** A palavra aberta, no que a folha precisa. */
export interface PalavraNaFolha {
  palavra: string;
  frase: string;
  lang: string;
  /** Veio de um destaque do assistente (Fase C3). */
  realce?: RealceDaPalavra;
}

/**
 * AS DUAS FOLHAS DO DESENHO NOVO NUM LUGAR SÓ. No protótipo, ir da frase para a palavra (e voltar) tira a
 * folha antiga na hora e a nova sobe de baixo (`folhaDeBaixo()` de `telas.js:173-188`). Aqui é o mesmo
 * lugar que troca de conteúdo: dois fariam o antigo sair devagar por baixo do novo.
 *
 * O LUGAR É O PAINEL DA FRASE (`PainelDaFrase`, 24/10/2026): sem modal, ao lado da legenda no computador e
 * folha baixa no celular, com a legenda tocável. A folha MODAL de antes fica para onde o painel não cabe:
 * o Quest e as camadas que já são modais (o Intérprete, o foco cheio) pedem `modal`; o celular deitado
 * (baixo demais para a folha) cai nela sozinho.
 */
export default function FolhasDoPrototipo({
  fala,
  palavra,
  aoOuvir,
  audioReal,
  semPratica = false,
  ehNova,
  guardada,
  aoPraticar,
  aoTocarPalavra,
  aoVoltar,
  aoConsultar,
  aoSalvar,
  aoFechar,
  nuance,
  modal = false,
  assistente,
  etiquetador,
  novaAba = false,
  marcavel = false,
}: {
  /** As falas são desta captura: dá para grifar, anotar e guardar a frase (`lib/captura/marcasDaSessao.ts`). */
  marcavel?: boolean;
  /** A fala tocada; ausente quando a palavra não veio de uma frase. */
  fala: FalaTocada | null;
  /** A palavra aberta por cima da frase. */
  palavra: PalavraNaFolha | null;
  aoOuvir: (texto: string, lang: string, lenta: boolean) => void;
  audioReal?: (lenta: boolean) => void;
  semPratica?: boolean;
  ehNova?: (palavra: string) => boolean;
  guardada?: (palavra: string) => boolean;
  aoPraticar?: () => void;
  aoTocarPalavra: (palavra: string) => void;
  /** Volta da palavra para a frase. Ausente = a palavra não veio de uma frase. */
  aoVoltar?: () => void;
  aoConsultar: Consultar;
  aoSalvar: Salvar;
  aoFechar: () => void;
  nuance?: NuanceNaFolhaDaFrase;
  /** A folha modal de antes: o Quest e quem já está numa camada modal (o Intérprete, o foco cheio). */
  modal?: boolean;
  /** O assistente ao vivo na folha da frase: os destaques, a correção e o "Como respondo?" (Fase C3). */
  assistente?: AssistenteNaFolha;
  /** As ETIQUETAS DE PALAVRAS nas palavras da frase. */
  etiquetador?: Etiquetador | null;
  /** O histórico da palavra abre a sessão em nova aba (na captura). */
  novaAba?: boolean;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const doPainel = useRef<HTMLElement>(null);
  const modo = useModoDoPainel();
  const qual = palavra ? `palavra:${palavra.palavra}` : 'frase';
  const anterior = useRef(qual);
  useLayoutEffect(() => {
    if (anterior.current === qual) return;
    anterior.current = qual;
    if (dialogo.current) entrarFolha(dialogo.current);
    const painel = doPainel.current;
    if (!painel) return;
    /* No painel, só o conteúdo entra: ele não sai do lugar. */
    entrarConteudoDaFolha(painel);
    /* O botão em foco (a palavra, o "Voltar") saiu com o conteúdo antigo: o foco não cai no <body>. Vai para
       o "Voltar à frase" da palavra ou, de volta na frase, para o painel. */
    const ativo = document.activeElement;
    if (!ativo || ativo === document.body || painel.contains(ativo))
      (painel.querySelector<HTMLElement>('.folha-voltar') ?? painel).focus({ preventScroll: true });
  }, [qual]);

  if (!palavra && !fala) return null;
  const classe = palavra ? 'folha-da-palavra' : 'folha-da-frase';
  const conteudo = palavra ? (
    <CorpoDaPalavra
      key={palavra.palavra}
      palavra={palavra.palavra}
      frase={palavra.frase}
      lang={palavra.lang}
      realce={palavra.realce}
      jaGuardada={!!guardada?.(palavra.palavra)}
      aoConsultar={aoConsultar}
      aoOuvir={aoOuvir}
      aoSalvar={aoSalvar}
      aoVoltar={aoVoltar}
      aoPraticar={aoPraticar}
      semPratica={semPratica}
      novaAba={novaAba}
      falaId={marcavel ? fala?.id : undefined}
    />
  ) : (
    fala && (
      <CorpoDaFrase
        /* Outra frase no mesmo painel: a prática e a explicação da anterior não ficam. */
        key={fala.id}
        fala={fala}
        aoOuvir={aoOuvir}
        audioReal={audioReal}
        semPratica={semPratica}
        aoTocarPalavra={aoTocarPalavra}
        ehNova={ehNova}
        guardada={guardada}
        aoPraticar={aoPraticar}
        nuance={nuance}
        assistente={assistente}
        etiquetador={etiquetador}
        marcavel={marcavel}
        aoSalvar={aoSalvar}
        aoConsultar={aoConsultar}
      />
    )
  );
  if (!modal && modo !== 'nao-cabe')
    return (
      <PainelDaFrase
        rotulo={palavra ? t('Palavra: {palavra}', { palavra: palavra.palavra }) : t('Frase escolhida')}
        anuncio={
          palavra
            ? t('Palavra: {palavra}', { palavra: palavra.palavra })
            : t('Frase escolhida: {frase}', { frase: fala?.texto ?? '' })
        }
        modo={modo}
        chave={`${fala?.id ?? ''}|${qual}`}
        aoFechar={aoFechar}
        refDoPainel={doPainel}
        classe={classe}
      >
        {conteudo}
      </PainelDaFrase>
    );
  return (
    <FolhaDeBaixo
      titulo={palavra ? t('Palavra: {palavra}', { palavra: palavra.palavra }) : t('Ações')}
      aoFechar={aoFechar}
      classe={classe}
      refDaFolha={dialogo}
      doPrototipo
    >
      {conteudo}
    </FolhaDeBaixo>
  );
}

import React, { type ComponentProps, type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { baseLang } from '../../../core/texto/idioma';
import { type PalavraDaCaptura, usePalavrasDaCaptura } from '../../../hooks/usePalavrasDaCaptura';
import { glosaLocal } from '../../../lib/dicionarioLocal';
import { perfilDoDispositivo } from '../../../lib/dispositivo/perfil';
import { numero, t, tp } from '../../../lib/i18n';
import { celular } from '../../../lib/polimento/captura';
import { pedirAvisoDeNuvem } from '../../../lib/sinal/avisoDeNuvem';
import { cabeNoPalco, nivelDoSom } from '../../../lib/sinal/cenas';
import { guia } from '../../../lib/sinal/guia';
import { gravarPalavrasAVista, lerPalavrasAVista } from '../../../lib/sinal/painelDoVivo';
import { useDesenhoDaPalavra } from '../../../lib/sinal/palavras';
import { FORMA_MS, useObjetoDaFala } from '../../../lib/sinal/useObjetoDaFala';
import { useNuvemPorAutorizar } from '../../AvisoDeNuvemSemConsentimento';
import CenaSinal from '../../sinal/CenaSinal';
import { DialogoBase } from '../../ui/Dialogo';
import type CapturaDoPrototipo from '../captura/celular/CapturaDoPrototipo';
import { useNiveisDaCaptura } from '../captura/niveis/useNiveisDaCaptura';
import { Mais } from './GravacaoAbertaSinal';
import { Item, Numeros, Painel, Seg, TelaSinal } from './pecas';

/** Legendar ou Conversar: a mesma barra nas duas telas do Ao vivo. */
export const SeletorDoAoVivo = ({ em, aoTrocar }: { em: 'capture' | 'interprete'; aoTrocar: () => void }) => (
  <Seg<'capture' | 'interprete'>
    rotulo={t('Modo')}
    valor={em}
    opcoes={[
      { id: 'capture', rotulo: <span data-testid="modo-legendar">{t('Legendar')}</span> },
      { id: 'interprete', rotulo: <span data-testid="modo-conversar">{t('Conversar')}</span> },
    ]}
    aoTrocar={(id) => id !== em && aoTrocar()}
  />
);

/** As barrinhas do volume, movidas direto no estilo: 20 vezes por segundo não passam pelo React. */
function Volume() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const relogio = window.setInterval(() => {
      const v = nivelDoSom();
      ref.current?.querySelectorAll('i').forEach((b, i) => {
        b.style.transform = `scaleY(${Math.min(1, 0.12 + v * (1.1 - Math.abs(i - 1.5) * 0.22) * (0.7 + Math.random() * 0.5))})`;
      });
    }, 90);
    return () => window.clearInterval(relogio);
  }, []);
  return (
    <span ref={ref} className="st-vu" aria-hidden>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

interface Acoes {
  /** As falas como a legenda as tem. */
  falas: Parameters<typeof usePalavrasDaCaptura>[0];
  /** O idioma do que se ouve e o da pessoa. */
  idioma: string;
  nativo: string;
  guardada: (palavra: string, lang: string) => boolean;
  aoGuardar: (p: PalavraDaCaptura) => void;
  aoOuvirPalavra: (p: PalavraDaCaptura) => void;
}

type Props = Omit<ComponentProps<typeof CapturaDoPrototipo>, 'noQuest'> &
  Acoes & {
    /** O som do computador entra nesta captura? */
    comSomDoComputador: boolean;
    aoConversar: () => void;
    /** A gravação que esta captura continua (aberta por "Retomar a captura"). */
    retomando?: { titulo: string; aoSair: () => void };
    /** "Ideias de resposta" para a última fala da outra pessoa. Ausente = sem o assistente nesta conta. */
    aoIdeias?: () => void;
  };

/**
 * O AO VIVO NO DESENHO DO SINAL (flag `visual_sinal`; protótipo "Frasy Sinal"). Pronto: o fone, uma frase e um botão.
 * Legendando: à esquerda, a palavra que vale guardar, em partículas, e as que acabaram de ser ditas; à direita, a fala de agora
 * grande, com a tradução; no pé, os controles. Os mesmos dados e as mesmas funções de `CapturaDoPrototipo`
 * (`LiveCapture.tsx` é quem captura); o que o protótipo não mostrava mora em "Ajustes".
 */
export default function AoVivoSinal({
  gravando,
  temFalas,
  abrindo,
  tempo,
  par,
  parCurto,
  modelo,
  micLigado,
  micAbrindo,
  aoAlternarMic,
  podeIniciar,
  aoIniciar,
  aoParar,
  aoAbrirIdiomas,
  aoAbrirModelo,
  aoAbrirAjustes,
  aoAbrirAjuda,
  aoFlutuante,
  flutuante,
  letra,
  legenda,
  avisos,
  niveis,
  pausa,
  intencao,
  legendarAgora,
  avatar,
  preparo,
  falas,
  idioma,
  nativo,
  guardada,
  aoGuardar,
  aoOuvirPalavra,
  comSomDoComputador,
  aoConversar,
  aoIdeias,
  retomando,
}: Props) {
  const [letraGigante, setLetraGigante] = useState(false);
  /* Recolhido, o painel das palavras sai da árvore (e o palco com ele): a legenda ganha a tela e o aparelho descansa. */
  const [palavrasAVista, setPalavrasAVista] = useState(lerPalavrasAVista);
  const alternarPalavras = (v: boolean) => {
    setPalavrasAVista(v);
    gravarPalavrasAVista(v);
  };
  const pronta = !gravando && !temFalas;
  const pausada = gravando && !!pausa?.pausada;
  const nivel = useNiveisDaCaptura(niveis, {
    gravando,
    noQuest: false,
    modelo,
    aoAbrirModelo,
    enxuta: true,
    pausada,
    par,
    aoAbrirAjuda,
  });
  const { palavras, sabe } = usePalavrasDaCaptura(falas, idioma, nativo, !pronta);
  const antecipa = {
    onFocus: intencao?.entrou,
    onPointerEnter: intencao?.entrou,
    onBlur: intencao?.saiu,
    onPointerLeave: intencao?.saiu,
  };
  const temSom = perfilDoDispositivo().capturaDoSistema;
  const nuvemPorAutorizar = useNuvemPorAutorizar();

  const ajustes = (
    <Painel rotulo={t('Ajustes')} classe="st-lk" nome="ajustes-do-ao-vivo">
      <Item aoClicar={aoAbrirIdiomas} detalhe={parCurto}>
        {t('Idiomas')}
      </Item>
      <Item aoClicar={aoAbrirModelo} detalhe={modelo}>
        {t('Quem transcreve')}
      </Item>
      <Item aoClicar={aoAbrirAjustes}>{t('Som, microfone e legenda')}</Item>
      {nuvemPorAutorizar && (
        <Item aoClicar={pedirAvisoDeNuvem} detalhe={t('Desligada')}>
          {t('IA de nuvem')}
        </Item>
      )}
      {!pronta && (
        <>
          <Item desligado={letra.noMaximo} aoClicar={letra.maior}>
            {t('Aumentar a letra')}
          </Item>
          <Item desligado={letra.noMinimo} aoClicar={letra.menor}>
            {t('Diminuir a letra')}
          </Item>
        </>
      )}
      <Item aoClicar={aoAbrirAjuda}>{t('Como funciona')}</Item>
    </Painel>
  );

  return (
    <TelaSinal
      nome="vivo"
      data-testid="captura-do-prototipo"
      data-estado={pronta ? 'pronta' : gravando ? 'gravando' : 'parada'}
      data-foco={letraGigante && !pronta ? '' : undefined}
      barra={
        <>
          <SeletorDoAoVivo em="capture" aoTrocar={aoConversar} />
          <button type="button" className="st-lk" onClick={aoAbrirIdiomas}>
            {par}
          </button>
          {!pronta && (
            <>
              <span className="st-est" data-quieto={!gravando || pausada ? '' : undefined} role="status">
                <i aria-hidden />
                <b>{!gravando ? t('Parado') : pausada ? t('Pausado') : t('Ouvindo')}</b>
              </span>
              <time className="st-sm">{tempo}</time>
            </>
          )}
          <span className="e st-onde">{nivel.chipDeEstado}</span>
          {avatar?.botao}
          {ajustes}
          {!pronta && !palavrasAVista && (
            <button type="button" className="st-lk" onClick={() => alternarPalavras(true)}>
              {t('Mostrar palavras')}
            </button>
          )}
          {!pronta && (
            <button
              type="button"
              className="st-lk"
              aria-pressed={letraGigante}
              onClick={() => setLetraGigante((v) => !v)}
            >
              {t('Letra gigante')}
            </button>
          )}
        </>
      }
    >
      <div className="st-avisos-do-vivo">
        {retomando && (
          <p>
            {t('Continuando a gravação “{titulo}”.', { titulo: retomando.titulo })}{' '}
            <button type="button" className="st-lk" onClick={retomando.aoSair}>
              {t('Começar outra')}
            </button>
          </p>
        )}
        {/* Safari e Firefox: gravando sem o som do computador, a tela só dizia "Ouvindo" e o vídeo nunca virava legenda. */}
        {gravando && !temSom && !celular() && !temFalas && (
          <p data-testid="so-pelo-microfone">
            <b>{t('Ouvindo só pelo microfone.')}</b>{' '}
            {t(
              'Este navegador não deixa o Frasy pegar o som do computador. Para legendar um vídeo ou uma chamada, abra o Frasy no Chrome ou no Edge.',
            )}
          </p>
        )}
        {avisos}
        {avatar?.dica}
        {avatar?.presenca}
      </div>
      {pronta ? (
        <>
          <CenaSinal className="st-cena-cheia" sutil cena={{ tipo: 'objeto', nome: 'fone' }} />
          <div className="st-pe-centro">
            <h1>{preparo ? preparo.titulo : t('Pronto para legendar')}</h1>
            <p data-testid="miolo-da-captura">
              {preparo
                ? preparo.texto
                : celular()
                  ? t('Deixe o celular perto do som e toque em Começar. A legenda aparece nos dois idiomas.')
                  : temSom
                    ? t(
                        'Dê play no vídeo, na aula ou na chamada e toque em Começar. O som do computador entra sozinho.',
                      )
                    : t(
                        'Este navegador não captura o som do computador. Use o microfone perto do alto-falante, ou abra o Frasy no Chrome ou no Edge.',
                      )}
            </p>
            {nivel.nota}
            <button
              type="button"
              className="st-b g"
              data-testid="iniciar-captura"
              data-px="iniciar"
              disabled={!podeIniciar || abrindo}
              onClick={legendarAgora && !micLigado ? legendarAgora : aoIniciar}
              {...guia('vivo-comecar', t('Dê play em algo e toque aqui'), { espera: 9 })}
              {...antecipa}
            >
              {abrindo ? t('Abrindo o som…') : temSom || celular() ? t('Começar') : t('Começar pelo microfone')}
            </button>
            {temSom && (
              <button
                type="button"
                className="st-lk"
                role="switch"
                aria-checked={micLigado}
                disabled={micAbrindo}
                onClick={() => aoAlternarMic(!micLigado)}
              >
                {micLigado ? t('Só o som do computador, sem o meu microfone') : t('Ouvir também o meu microfone')}
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="st-vivo-corpo" data-so-legenda={palavrasAVista ? undefined : ''}>
          {palavrasAVista && (
            <PalavraDaVez
              fala={gravando && !pausada ? falas.at(-1) : undefined}
              idioma={idioma}
              nativo={nativo}
              palavras={palavras}
              sabe={sabe}
              guardada={guardada}
              aoGuardar={aoGuardar}
              aoOuvir={aoOuvirPalavra}
              aoRecolher={() => alternarPalavras(false)}
            />
          )}
          <div className="st-lad">{legenda}</div>
        </div>
      )}
      {!pronta && (
        <div className="st-cl" role="toolbar" aria-label={t('Controles da captura')}>
          {gravando && pausa && (
            <button type="button" className="st-b" onClick={pausa.aoAlternar}>
              {pausada ? <Toca /> : <Pausa />}
              {pausada ? t('Continuar') : t('Pausar')}
            </button>
          )}
          {gravando ? (
            <button
              type="button"
              className={pausa ? 'st-b o' : 'st-b'}
              data-testid="encerrar-captura"
              data-px="encerrar"
              data-sfx="none"
              onClick={aoParar}
            >
              {t('Encerrar')}
            </button>
          ) : (
            <button
              type="button"
              className="st-b"
              data-testid="iniciar-captura"
              disabled={!podeIniciar || abrindo}
              onClick={aoIniciar}
              {...antecipa}
            >
              {t('Continuar a captura')}
            </button>
          )}
          <div className="st-fon">
            {comSomDoComputador && (
              <span data-ligado={gravando && !pausada ? '' : undefined}>
                {t('Som do computador')}
                {gravando && !pausada && <Volume />}
              </span>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={micLigado}
              data-ligado={micLigado ? '' : undefined}
              disabled={micAbrindo}
              onClick={() => aoAlternarMic(!micLigado)}
            >
              {micLigado ? t('Meu microfone') : t('Meu microfone desligado')}
              {micLigado && gravando && !pausada && !comSomDoComputador && <Volume />}
            </button>
          </div>
          {aoIdeias && (
            <button type="button" className="st-lk" onClick={aoIdeias}>
              {t('Ideias de resposta')}
            </button>
          )}
          {aoFlutuante && (
            <button
              type="button"
              className="st-lk"
              data-px="flutuante"
              aria-pressed={flutuante?.aberta}
              title={flutuante?.dica}
              onClick={aoFlutuante}
            >
              {t('Legenda flutuante')}
            </button>
          )}
        </div>
      )}
      {nivel.folhas}
    </TelaSinal>
  );
}

const Pausa = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" />
  </svg>
);
const Toca = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M8 5.2v13.6L19 12z" />
  </svg>
);

/** A tradução do aparelho para a palavra que virou objeto (`''` enquanto não chega ou sem dicionário). */
function useGlosa(palavra: string | undefined, lang: string, nativo: string): string {
  const [glosa, setGlosa] = useState<{ de: string; texto: string } | null>(null);
  useEffect(() => {
    if (!palavra || baseLang(lang) === baseLang(nativo)) return;
    let vivo = true;
    void glosaLocal(palavra, lang, nativo)
      .then((a) => vivo && setGlosa({ de: palavra, texto: a?.glosa ?? '' }))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [palavra, lang, nativo]);
  return glosa && glosa.de === palavra ? glosa.texto : '';
}

/**
 * A palavra em vista, com o desenho dela, e as que acabaram de ser ditas. Enquanto alguém fala, as partículas viram cada
 * objeto dito (o cartão acompanha) e voltam a ser onda entre um e outro.
 */
function PalavraDaVez({
  fala,
  idioma,
  nativo,
  palavras,
  sabe,
  guardada,
  aoGuardar,
  aoOuvir,
  aoRecolher,
}: {
  /** A última fala da legenda, pronta ou ainda saindo. */
  fala: Acoes['falas'][number] | undefined;
  idioma: string;
  nativo: string;
  palavras: readonly PalavraDaCaptura[];
  sabe: boolean;
  guardada: Acoes['guardada'];
  aoGuardar: Acoes['aoGuardar'];
  aoOuvir: Acoes['aoOuvirPalavra'];
  aoRecolher: () => void;
}) {
  const [escolhida, setEscolhida] = useState<string | null>(null);
  /* a mais nova toma o palco; a que a pessoa tocou fica até sair da lista */
  const tocada = palavras.find((x) => x.chave === escolhida);
  const [mao, setMao] = useState(false);
  const dito = useObjetoDaFala(fala ? { id: fala.id, texto: fala.originalText, lang: fala.lang || idioma } : null, {
    segurar: mao,
  });
  const traducaoDoDito = useGlosa(dito?.palavra, dito?.lang ?? idioma, nativo);
  const p: PalavraDaCaptura | undefined =
    tocada ??
    (dito
      ? {
          palavra: dito.palavra.toLocaleLowerCase(baseLang(dito.lang)),
          chave: dito.nome,
          traducao: traducaoDoDito,
          frase: fala?.originalText ?? '',
          lang: dito.lang,
        }
      : palavras[0]);
  const daLista = useDesenhoDaPalavra(p?.palavra, p?.lang ?? 'en', p?.frase);
  /* Quem está falando agora é a onda: o desenho da palavra que vale guardar fica para quando a fala para. */
  const desenho = !tocada && dito ? dito.nome : daLista;
  const ja = p && guardada(p.palavra, p.lang);
  /* a que está em destaque não se repete na lista de baixo */
  const outras = palavras.filter((x) => x.chave !== p?.chave && x.palavra !== p?.palavra);
  return (
    <aside
      className="st-pal1"
      aria-label={t('Palavras desta captura')}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setMao(true)}
      onPointerLeave={() => setMao(false)}
      onFocus={() => setMao(true)}
      onBlur={() => setMao(false)}
    >
      <button
        type="button"
        className="st-recolhe"
        aria-label={t('Esconder as palavras')}
        title={t('Esconder as palavras')}
        onClick={aoRecolher}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M12.5 6.5 7 12l5.5 5.5M18 6.5 12.5 12l5.5 5.5" />
        </svg>
      </button>
      <CenaSinal
        className="st-vs"
        sutil
        nivel={nivelDoSom}
        ms={dito ? FORMA_MS : undefined}
        cena={
          p && desenho
            ? { tipo: 'desenho', nome: desenho }
            : p && desenho === null && cabeNoPalco(p.palavra)
              ? { tipo: 'texto', texto: p.palavra }
              : { tipo: 'som' }
        }
      />
      {p && (
        <div className="st-pcd">
          <b lang={p.lang}>{p.palavra}</b>
          <span>{p.traducao}</span>
          <div>
            <button type="button" className="st-b o p" disabled={ja || !p.traducao} onClick={() => aoGuardar(p)}>
              {ja ? t('Guardada') : t('Guardar')}
            </button>
            <button type="button" className="st-lk" onClick={() => aoOuvir(p)}>
              {t('Ouvir')}
            </button>
          </div>
        </div>
      )}
      {outras.length > 0 && (
        <div className="st-pnv">
          <h3>{sabe ? t('Palavras novas') : t('Palavras que acabaram de sair')}</h3>
          <ListaDePalavras
            palavras={outras.slice(0, 3)}
            guardada={guardada}
            aoGuardar={aoGuardar}
            aoEscolher={(x) => setEscolhida(x.chave)}
          />
        </div>
      )}
    </aside>
  );
}

function ListaDePalavras({
  palavras,
  guardada,
  aoGuardar,
  aoEscolher,
}: {
  palavras: readonly PalavraDaCaptura[];
  guardada: Acoes['guardada'];
  aoGuardar: Acoes['aoGuardar'];
  aoEscolher?: (p: PalavraDaCaptura) => void;
}) {
  return (
    <ul className="st-pw">
      {palavras.map((x) => (
        <li key={x.chave}>
          <button type="button" className="st-pg" onClick={() => aoEscolher?.(x)}>
            <b lang={x.lang}>{x.palavra}</b>
            <span>{x.traducao}</span>
          </button>
          {guardada(x.palavra, x.lang) ? (
            <em>{t('Guardada')}</em>
          ) : (
            <button
              type="button"
              className="st-ad"
              aria-label={t('Guardar: {palavra}', { palavra: x.palavra })}
              onClick={() => aoGuardar(x)}
            >
              <Mais />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * ENCERRAR: um nome e um botão. A capa não se escolhe aqui: no desenho do Sinal cada gravação ganha a figura dela
 * (`desenhoDaGravacao`), e trocar a imagem continua em "Editar", na biblioteca.
 */
export function EncerrarSinal({
  nFalas,
  tempo,
  retomada,
  conversa,
  titulo,
  aoTrocarTitulo,
  aoContinuar,
  aoSalvar,
  aoDescartar,
}: {
  /** Veio do Conversar, e não do Legendar. */
  conversa: boolean;
  nFalas: number;
  tempo: string;
  retomada: boolean;
  titulo: string;
  aoTrocarTitulo: (v: string) => void;
  /** Continuar gravando (também é o que o Esc faz). */
  aoContinuar: () => void;
  aoSalvar: () => void;
  aoDescartar: () => void;
}) {
  const [descartando, setDescartando] = useState(false);
  const id = useId();
  if (descartando)
    return (
      <DialogoBase key="descartar" classe="st-dlg" rotuloId={id} aoFechar={() => setDescartando(false)}>
        <h2 id={id}>{conversa ? t('Descartar esta conversa?') : t('Descartar esta captura?')}</h2>
        <p>
          {tp(nFalas, 'A fala que você tem aqui some.', 'As {n} falas somem.', { n: numero(nFalas) })}{' '}
          {t('Não dá para desfazer.')}
        </p>
        <div className="st-dlg-pe">
          <button type="button" className="st-b" data-autofocus onClick={() => setDescartando(false)}>
            {t('Voltar')}
          </button>
          <button type="button" className="st-b o" onClick={aoDescartar}>
            {t('Descartar')}
          </button>
        </div>
      </DialogoBase>
    );
  return (
    <DialogoBase key="encerrar" classe="st-dlg" rotuloId={id} aoFechar={aoContinuar}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          aoSalvar();
        }}
      >
        <h2 id={id}>{conversa ? t('Guardar esta conversa?') : t('Guardar esta captura?')}</h2>
        <p>
          {tp(nFalas, '{n} fala', '{n} falas', { n: numero(nFalas) })}, {tempo}.{' '}
          {retomada && t('Ela continua na mesma gravação da biblioteca.')}
        </p>
        <label>
          {t('Nome da gravação')}
          <input
            type="text"
            value={titulo}
            maxLength={80}
            placeholder={t('Um nome para achar depois')}
            onChange={(e) => aoTrocarTitulo(e.target.value)}
          />
        </label>
        <div className="st-dlg-pe">
          <button type="submit" className="st-b" data-autofocus data-testid="guardar-captura">
            {t('Guardar')}
          </button>
          <button type="button" className="st-b o" onClick={aoContinuar}>
            {t('Continuar gravando')}
          </button>
          <button type="button" className="st-lk e" onClick={() => setDescartando(true)}>
            {t('Descartar')}
          </button>
        </div>
      </form>
    </DialogoBase>
  );
}

/** A CAPTURA GUARDADA: os números dela, o que apareceu e o próximo passo. */
export function FimDaCapturaSinal({
  tempo,
  quantasFalas,
  falas,
  idioma,
  nativo,
  guardada,
  aoGuardar,
  aoRevisar,
  aoJogar,
  aoAbrir,
  aoNova,
}: Pick<Acoes, 'falas' | 'idioma' | 'nativo' | 'guardada' | 'aoGuardar'> & {
  tempo: string;
  quantasFalas: number;
  aoRevisar: () => void;
  aoJogar: () => void;
  aoAbrir: () => void;
  aoNova: () => void;
}): ReactNode {
  const { palavras } = usePalavrasDaCaptura(falas, idioma, nativo, true);
  const guardadas = palavras.filter((p) => guardada(p.palavra, p.lang)).length;
  return (
    <TelaSinal nome="vivo-fim" data-testid="fim-da-captura">
      <div className="st-res">
        <div className="st-re">
          <CenaSinal className="st-cena-cheia" cena={{ tipo: 'objeto', nome: 'fone', momento: 'emDia' }} />
          <h1>{t('Captura guardada na biblioteca.')}</h1>
          <Numeros
            itens={[
              [tempo, t('de áudio')],
              [numero(quantasFalas), tp(quantasFalas, 'fala', 'falas')],
              [numero(guardadas), tp(guardadas, 'palavra guardada', 'palavras guardadas')],
            ]}
          />
          <div className="st-acoes">
            {guardadas > 0 ? (
              <>
                <button type="button" className="st-b" onClick={aoRevisar}>
                  {t('Revisar agora')}
                </button>
                <button type="button" className="st-b o" onClick={aoJogar}>
                  {t('Jogar com elas')}
                </button>
                <button type="button" className="st-lk" onClick={aoAbrir}>
                  {t('Abrir a gravação')}
                </button>
              </>
            ) : (
              <button type="button" className="st-b" onClick={aoAbrir}>
                {t('Abrir a gravação')}
              </button>
            )}
            <button type="button" className="st-lk" onClick={aoNova}>
              {t('Nova captura')}
            </button>
          </div>
        </div>
        {palavras.length > 0 && (
          <aside>
            <h2>{t('O que apareceu')}</h2>
            <ListaDePalavras palavras={palavras} guardada={guardada} aoGuardar={aoGuardar} />
          </aside>
        )}
      </div>
    </TelaSinal>
  );
}

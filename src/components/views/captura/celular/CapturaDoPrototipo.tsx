import '../../../../styles/capturaNoCelular.css';
import '../../../../styles/polimentoCaptura.css';

import {
  AudioLines,
  ChevronDown,
  CircleQuestionMark,
  Cpu,
  Languages,
  Mic,
  PictureInPicture2,
  SlidersHorizontal,
} from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { perfilDoDispositivo } from '../../../../lib/dispositivo/perfil';
import { t } from '../../../../lib/i18n';
import { telasEnxutas } from '../../../../lib/polimento/base';
import { afundarBotao, celular, entrarPronta, sairMiolo } from '../../../../lib/polimento/captura';
import { entraSuave } from '../../../../lib/polimento/enxuto';
import { entrarNivel } from '../../../../lib/polimento/niveis';
import { BotaoDePausa } from '../enxuta/pecas';
import { type NiveisDaCaptura, useNiveisDaCaptura } from '../niveis/useNiveisDaCaptura';

/**
 * CAPTURAR NO DESENHO NOVO — a tela do protótipo de polimento, em todo aparelho (`direto.js:25-62`,
 * `telas.js:78-91`; itens D6–D10 de `fidelidade/casca-e-telas.md`).
 *
 * Abre PRONTA, não gravando: o topo (idiomas, modelo, microfone, ajustes, ajuda), o miolo que diz o
 * que fazer e a faixa de baixo com "Iniciar captura". O microfone só liga no toque em Iniciar. Ao
 * gravar, a mesma tela: o miolo sai, a legenda ocupa o meio e o botão vira "Encerrar".
 *
 * Só apresentação: o estado e os efeitos continuam em `LiveCapture` (o mesmo `iniciarCaptura`, o
 * mesmo `handleStopRecording`); a legenda e os avisos chegam prontos.
 *
 * O NÍVEL DE SERVIÇO (protótipo `anuncios-no-gratis`, `planos4.js:251-298`): com `niveis`, a tela ganha
 * a fileira `.pl-linha` logo abaixo do topo (seletor, marca, medidor), a marca no topo e a nota no
 * miolo. As peças e o dado real moram em `../niveis/`.
 *
 * A TELA ENXUTA (protótipo `telas-enxutas`, `enxuto.js:39-158`; no computador e no celular, não no
 * headset): em cima, UMA fileira — o idioma, o chip de estado (junta o chip do modelo, a marca e o
 * seletor, e abre a folha "Como isto funciona"), o microfone e os ajustes. Embaixo, o tempo, Iniciar e
 * as Legendas flutuantes; A− e A+ só quando há texto na tela; o atalho de idioma repetido sai. Gravando,
 * entra o Pausar ao lado do Encerrar. A ajuda passa para a folha e para o cabeçalho do painel de ajustes.
 */
export default function CapturaDoPrototipo({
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
  noQuest = false,
  intencao,
  legendarAgora,
  onda,
  avatar,
  preparo,
}: {
  gravando: boolean;
  /** Já há falas na tela (mesmo parada). */
  temFalas: boolean;
  /** O navegador ainda está abrindo o microfone ou o som do aparelho. */
  abrindo: boolean;
  tempo: string;
  /** O par por extenso ("Detectar → Português"). */
  par: string;
  /** O par em siglas ("EN → PT"). */
  parCurto: string;
  /** O que transcreve ("Modelo local · 589 MB"). */
  modelo: string;
  micLigado: boolean;
  micAbrindo: boolean;
  aoAlternarMic: (ligado: boolean) => void;
  podeIniciar: boolean;
  aoIniciar: () => void;
  aoParar: () => void;
  aoAbrirIdiomas: () => void;
  aoAbrirModelo: () => void;
  aoAbrirAjustes: () => void;
  aoAbrirAjuda: () => void;
  /** Abre ou fecha as legendas flutuantes. Ausente = sem o botão (onde não há janela flutuante). */
  aoFlutuante?: () => void;
  /** A legenda flutuante está aberta, e o que o botão diz antes de tentar (qual janela este navegador dá). */
  flutuante?: { aberta: boolean; dica: string; fica?: boolean };
  letra: { menor: () => void; maior: () => void; noMinimo: boolean; noMaximo: boolean };
  /** A legenda ao vivo (`HistoricoDoPrototipo`), usada enquanto grava. */
  legenda: ReactNode;
  avisos?: ReactNode;
  /** O nível de serviço (seletor, marca, medidor e folhas). Ausente = a tela de antes, sem a fileira. */
  niveis?: NiveisDaCaptura;
  /**
   * Pausar e retomar a captura (o gravador e a detecção de fala param, as fontes continuam abertas).
   * Só na tela enxuta; ausente = sem o botão.
   */
  pausa?: { pausada: boolean; aoAlternar: () => void };
  /** No Quest a captura fica como está: só o seletor e a marca. */
  noQuest?: boolean;
  /** Antecipação do "Iniciar" (foco/ponteiro); ausente = sem handlers novos. */
  intencao?: { entrou: () => void; saiu: () => void };
  /** "Legendar agora" (quem já legendou o som do computador): só o som do computador, com o que já foi escolhido. */
  legendarAgora?: () => void;
  /** A onda de partículas que segue o som que entra (flag `visual_sinal`). Ausente = a tela de antes. */
  onda?: ReactNode;
  /** O avatar do modo legendar (flag `avatar_3d`): botão, faixa de presença e dica. Ausente = a tela de antes. */
  avatar?: { botao: ReactNode; presenca: ReactNode; dica: ReactNode };
  /**
   * O reconhecimento ainda baixa depois do aceite (`esperaDoPreparo.ts`): o miolo diz isso e quando a legenda
   * começa, no lugar de "Pronto para legendar" (carga-rapida-no-celular, 4.1). Ausente/`null` = o miolo de sempre.
   */
  preparo?: { titulo: string; texto: string } | null;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const principal = useRef<HTMLButtonElement>(null);
  const miolo = useRef<HTMLDivElement>(null);
  /* `enxuta()` de `enxuto.js:27`. Sem os níveis não há chip de estado, e a tela fica como era. */
  const enxuta = telasEnxutas() && !noQuest && !!niveis;
  const pausada = enxuta && gravando && !!pausa?.pausada;
  const nivel = useNiveisDaCaptura(niveis, {
    gravando,
    noQuest,
    modelo,
    aoAbrirModelo,
    enxuta,
    pausada,
    /* `enxuto.js:58`: por extenso e em minúsculas no computador ("inglês → português"), em siglas no
       celular. Só a inicial de cada lado baixa: "Português (BR)" continua com a sigla do país. */
    par: celular()
      ? parCurto
      : par.replace(/(^|→ )(\p{Lu})/gu, (_, antes: string, l: string) => antes + l.toLocaleLowerCase()),
    aoAbrirAjuda,
  });
  /* Pronta é a tela de quem ainda não tem nada: parada, com falas na tela (uma captura retomada, um
     salvar que ficou para depois), a legenda continua à vista. */
  const semNada = !gravando && !temFalas;
  /* A tela pronta fica mais um instante quando a gravação começa: o tempo de o miolo sair
     (`iniciarVivo()` de `direto.js:54-61`). */
  const [pronta, setPronta] = useState(semNada);
  useLayoutEffect(() => {
    if (semNada === pronta) return;
    if (semNada) {
      setPronta(true);
      return;
    }
    let vivo = true;
    const comecou = () => {
      if (vivo) setPronta(false);
    };
    const relogio = window.setTimeout(comecou, 400); /* a legenda nunca fica esperando uma animação presa */
    void sairMiolo(miolo.current).then(comecou);
    return () => {
      vivo = false;
      window.clearTimeout(relogio);
    };
  }, [semNada, pronta]);

  /* `prepararVivo()` de `direto.js:43-46`: a cada vez que a tela pronta aparece. */
  useLayoutEffect(() => {
    if (!pronta || !raiz.current) return;
    entrarPronta(raiz.current);
    entrarNivel(raiz.current); /* `planos4.js:297` */
    entraSuave([raiz.current.querySelector('.ex-estado')], 180); /* `enxuto.js:96` */
  }, [pronta]);

  /* `comecarVivo` de `enxuto.js:106`: o Pausar e a letra entram quando a gravação começa. */
  useLayoutEffect(() => {
    if (!enxuta || !gravando || pronta || !raiz.current) return;
    entraSuave([...raiz.current.querySelectorAll('.q-faixa .ex-pausar, .q-faixa .q-espaco ~ .q-ctl')], 80);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na virada para a legenda
  }, [gravando, pronta]);

  /* `direto.js:15-20`: já na captura pronta, tocar de novo em Capturar na navegação começa a gravar. */
  const iniciar = useRef(aoIniciar);
  iniciar.current = aoIniciar;
  useEffect(() => {
    if (!semNada || !podeIniciar || abrindo) return;
    /* O toque que TROUXE a pessoa para cá não conta: só o seguinte, já com a tela pronta à vista. */
    const desde = performance.now();
    const aoClicar = (e: MouseEvent) => {
      const item = (e.target as Element | null)?.closest?.('.q-trilho .q-item:not(.q-mais-botao)');
      if (!item || item.getAttribute('aria-current') !== 'page' || !raiz.current?.isConnected) return;
      if (e.timeStamp <= desde) return;
      comecar();
    };
    document.addEventListener('click', aoClicar);
    return () => document.removeEventListener('click', aoClicar);
  }, [semNada, podeIniciar, abrindo]);

  /** `iniciarVivo()` de `direto.js:48-62`: o botão responde na hora; o miolo sai quando a gravação começa. */
  function comecar() {
    afundarBotao(principal.current);
    iniciar.current();
  }

  return (
    <div
      ref={raiz}
      className={`cel cel-gravando quest-vivo px-vivo${pronta ? ' px-pronto' : ''}${!pronta && !gravando ? ' px-parada' : ''}${pausada ? ' ex-pausado' : ''}`}
      data-testid="captura-do-prototipo"
    >
      <div className="px-vivo-topo">
        <button
          type="button"
          className="q-chip"
          data-px-vivo={enxuta ? 'capturar:Detectar' : undefined}
          onClick={aoAbrirIdiomas}
        >
          <Languages aria-hidden /> {par} <ChevronDown aria-hidden />
        </button>
        {enxuta ? (
          /* `enxugarCapturar()` de `enxuto.js:80`: o chip de estado, logo depois do idioma. O chip do
             modelo e a marca saem da fileira (`enxuto.css:9-10`): os dois estão na folha que ele abre. */
          nivel.chipDeEstado
        ) : (
          <>
            {/* `planos4.js:266-268`: o chip "Modelo local" só diz a verdade com o modelo local em uso. */}
            <button type="button" className="q-chip px-so-largo" hidden={nivel.modeloOculto} onClick={aoAbrirModelo}>
              <Cpu aria-hidden /> {modelo}
            </button>
            {nivel.marcaDoTopo}
          </>
        )}
        <span className="q-espaco" />
        <button
          type="button"
          className="q-ctl"
          role="switch"
          aria-checked={micLigado}
          aria-label={micLigado ? t('Microfone ativo') : t('Microfone mudo')}
          disabled={micAbrindo}
          onClick={() => aoAlternarMic(!micLigado)}
        >
          <Mic aria-hidden />
        </button>
        {avatar?.botao}
        <button type="button" className="q-ctl" aria-label={t('Ajustes da captura')} onClick={aoAbrirAjustes}>
          <SlidersHorizontal aria-hidden />
        </button>
        {/* `enxuto.css:10`: na tela enxuta a ajuda está na folha do estado e no painel de ajustes. */}
        {!enxuta && (
          <button type="button" className="q-ctl" aria-label={t('Ajuda')} onClick={aoAbrirAjuda}>
            <CircleQuestionMark aria-hidden />
          </button>
        )}
      </div>
      {nivel.linha}
      {onda}
      {/* Avisos e conversa numa área só: com vários avisos num celular baixo ela rola, e o cartão de preparo
          nunca cruza a fala (a conversa tem altura mínima). */}
      <div className="cel-rola">
        {avisos}
        {avatar?.dica}
        {avatar?.presenca}
        <div className="cel-conversa">
          {pronta ? (
            <div className="q-leg">
              <div className="q-historico" aria-live="polite">
                <div className="px-pronto-miolo" ref={miolo}>
                  <span className="q-ic">
                    <Mic aria-hidden />
                  </span>
                  <h2>{preparo ? preparo.titulo : t('Pronto para legendar')}</h2>
                  <p data-testid="miolo-da-captura">
                    {preparo
                      ? preparo.texto
                      : celular()
                        ? t('Toque em Iniciar e deixe o celular perto do som. A legenda nos dois idiomas aparece aqui.')
                        : !perfilDoDispositivo().capturaDoSistema
                          ? t(
                              'Este navegador não captura o som do computador. Use o microfone perto do alto-falante ou abra o Frasy no Chrome ou no Edge. A legenda bilíngue aparece aqui.',
                            )
                          : t(
                              'O som do computador entra sozinho. Dê play no vídeo, aula ou chamada e clique em Iniciar. A legenda bilíngue aparece aqui e nas Legendas flutuantes.',
                            )}
                  </p>
                  {legendarAgora && !preparo && (
                    <button
                      type="button"
                      className="q-chip"
                      data-testid="legendar-agora"
                      onClick={legendarAgora}
                      onFocus={intencao?.entrou}
                      onPointerEnter={intencao?.entrou}
                      onBlur={intencao?.saiu}
                      onPointerLeave={intencao?.saiu}
                    >
                      <AudioLines aria-hidden /> {t('Legendar agora')}
                    </button>
                  )}
                  {nivel.nota}
                </div>
              </div>
            </div>
          ) : (
            legenda
          )}
        </div>
      </div>
      <div className="q-faixa" role="toolbar" aria-label={t('Controles da captura')}>
        <span className="q-tempo">
          <span className="cel-ponto" />
          <span className="tn">{tempo}</span>
        </span>
        {!gravando ? (
          <button
            ref={principal}
            type="button"
            className="q-ctl pri"
            data-px="iniciar"
            data-testid="iniciar-captura"
            disabled={!podeIniciar || abrindo}
            onClick={comecar}
            onFocus={intencao?.entrou}
            onPointerEnter={intencao?.entrou}
            onBlur={intencao?.saiu}
            onPointerLeave={intencao?.saiu}
          >
            <Mic aria-hidden /> {t('Iniciar captura')}
          </button>
        ) : (
          <button
            ref={principal}
            type="button"
            className="q-ctl pri"
            data-px="encerrar"
            data-sfx="none"
            data-testid="encerrar-captura"
            onClick={aoParar}
          >
            <i className="q-quadrado" /> {t('Encerrar')}
          </button>
        )}
        {/* `enxugarCapturar()` de `enxuto.js:82`: o Pausar, logo depois do Encerrar, só enquanto grava. */}
        {enxuta && gravando && pausa && <BotaoDePausa pausada={pausa.pausada} aoAlternar={pausa.aoAlternar} />}
        {aoFlutuante && (
          <button
            type="button"
            /* Com a legenda v2 o botão fica também na tela estreita (`q-fica`): lá a legenda vive dentro do app. */
            className={flutuante?.fica ? 'q-ctl q-fica' : 'q-ctl'}
            data-px="flutuante"
            aria-pressed={flutuante?.aberta}
            title={flutuante?.dica}
            onClick={aoFlutuante}
          >
            <PictureInPicture2 aria-hidden />{' '}
            {flutuante?.fica ? (
              <span className="q-flutuante-t">{t('Legendas flutuantes')}</span>
            ) : (
              t('Legendas flutuantes')
            )}
          </button>
        )}
        <span className="q-espaco" />
        {/* `enxuto.css:13`: na tela enxuta a letra só aparece quando há texto para aumentar. */}
        {(!enxuta || !pronta) && (
          <>
            <button
              type="button"
              className="q-ctl q-letra-menor"
              aria-label={t('Diminuir a letra')}
              disabled={letra.noMinimo}
              onClick={letra.menor}
            >
              A−
            </button>
            <button
              type="button"
              className="q-ctl q-fica"
              aria-label={t('Aumentar a letra')}
              disabled={letra.noMaximo}
              onClick={letra.maior}
            >
              A+
            </button>
          </>
        )}
        {/* `enxuto.css:12`: o atalho repetia o chip de idioma de cima, que abre o mesmo painel. */}
        {!enxuta && (
          <button type="button" className="q-ctl" aria-label={t('Idiomas da sessão')} onClick={aoAbrirIdiomas}>
            {parCurto}
          </button>
        )}
      </div>
      {nivel.folhas}
    </div>
  );
}

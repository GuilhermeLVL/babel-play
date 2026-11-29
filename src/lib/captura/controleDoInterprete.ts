/**
 * O CONTROLE DO MODO INTÉRPRETE (E3 da Fase E) — a cola entre a máquina de estados (`interprete.ts`),
 * a fila de fala (`lib/voz/filaDeFala.ts`) e o microfone da captura. A tela
 * (`captura/interprete/ModoInterprete.tsx`) só desenha o `estado()` e chama os métodos; a captura
 * (`LiveCapture`) repassa a ele o fim de cada fala e a tradução de cada final.
 *
 * FORA DO JS INICIAL: só a tela do intérprete o importa, e ela chega por `import()`.
 *
 * O QUE ELE RESOLVE, que a máquina pura não sabe:
 *   - O TOQUE destrava a voz da nuvem (no iPhone, o áudio precisa de um gesto — `destravarVoz`);
 *   - A ORDEM: a tradução pode chegar ANTES do fim da fala (o cache responde na hora). Ela fica
 *     guardada e é entregue à máquina logo depois do `fimDaFala`;
 *   - O IDIOMA DA VOZ é o de QUEM OUVE (o outro lado), em BCP-47 — a tradução de `pt` para `en`
 *     é lida com uma voz `en-US`;
 *   - O FIM DA VOZ é a fila vazia (nada falando nem esperando);
 *   - O TEMPO ATÉ A VOZ (`tts_inicio`, meta do E6) vai a `registrarTempo`, com o nome do motor que
 *     leu — a voz da nuvem pode recuar para a do aparelho no meio da conversa;
 *   - O MICROFONE QUE NÃO ABRE (permissão, ocupado) devolve a conversa a "parado".
 */
import { capMetrics, type EtapasDaFala } from '../../gateway/capture/captureMetrics';
import { type SpeakOptions, type TtsEngine } from '../tts';
import { criarFilaDeFala, type ItemDeFala } from '../voz/filaDeFala';
import { type EtapaDoInterprete, tempoAteAVoz } from '../voz/tempoAteAVoz';
import {
  criarInterprete,
  direcaoDoLado,
  type EfeitoDoInterprete,
  type EstadoDoInterprete,
  idiomasDaConversa,
  type IdiomasDoInterprete,
  SILENCIO_DO_TURNO_MS,
} from './interprete';
import {
  decidirLadoDaFala,
  type DecisaoDoLado,
  ESTADO_DO_AUTOMATICO,
  type EstadoDoAutomatico,
  type PistasDoIdioma,
} from './interpreteAutomatico';
import type { DirecaoDaFala, FimDaFala, LadoDoInterprete } from './tiposDaFala';
import type { TraducaoFinal } from './traducaoDaFala';

export interface EstadoDoControle extends EstadoDoInterprete {
  /** A tradução sendo lida agora (a metade de quem OUVE mostra "Repetir" e "Parar voz"). */
  falando: ItemDeFala | null;
  /**
   * O idioma que o automático ouviu da outra pessoa fora do combinado (ISO-639-1): o detectado, no
   * "Detectar", ou o terceiro idioma. `null` = o combinado, ou ainda nenhum. Zera quando a escuta recomeça.
   */
  detectado: string | null;
  /** Quantas traduções esperam atrás da que está em voz (só a fila; a soletração do avatar pula quando atrasa). */
  naFila?: number;
  /**
   * A fala esperando a CONFERÊNCIA da transcrição antes de a tradução ser lida (conversa-de-verdade, 5.4): o id dela,
   * ou `null`. A metade de quem falou mostra o que o app entendeu, com "Ler a tradução", "Corrigir" e "Descartar".
   */
  conferindo?: string | null;
}

export interface OpcoesDoControle {
  idiomas: () => IdiomasDoInterprete;
  /** O microfone da captura (`abrirMicrofoneNoLado`/`fecharMicrofoneDoLado` de `fontesDeAudio.ts`). */
  microfone: { abrir: () => Promise<void> | void; fechar: () => void };
  /** O motor da voz, lido a cada fala (a do aparelho, ou a da nuvem no Premium). */
  motor: () => TtsEngine;
  /** O nome de quem leu a última fala, para a métrica (`voz-da-nuvem`/`voz-do-aparelho`). */
  nomeDoMotor: () => string;
  /** Chamado DENTRO do toque (iPhone: `destravarVozDaNuvem`). */
  destravarVoz?: () => void;
  /** A métrica `tts_inicio`. Padrão: `tempoAteAVoz.registrar`. */
  registrarTempo?: (ms: number, motor: string) => void;
  /** O medidor por etapa (VAD, STT, tradução, voz). Padrão: `tempoAteAVoz.etapa`. */
  registrarEtapa?: (segId: string, etapa: EtapaDoInterprete, ms: number, motor: string, audioMs?: number) => void;
  /** O STT e a tradução já medidos da fala (padrão: `capMetrics.etapasDaFala`). */
  etapasDaFala?: (segId: string) => EtapasDaFala | undefined;
  /** O relógio (ms) — o mesmo da fila, para o `criadoEm`. */
  agora?: () => number;
  opcoesDeFala?: Pick<SpeakOptions, 'rate' | 'pitch' | 'voiceName'>;
  aoMudar?: (estado: EstadoDoControle) => void;
  aoFalharMicrofone?: (erro: unknown) => void;
  /**
   * CONFERIR ANTES DE LER (conversa-de-verdade, 5.4): esta fala (pelo idioma dela, ISO-639-1) é lida só depois de a
   * pessoa confirmar a transcrição? No celular com o modelo que errou o português na medição, sim; nos outros, não.
   * `motorDaFala` é o que a transcreveu (`FimDaFala.motor`): a do navegador não passou pelo modelo.
   */
  conferirAntesDeLer?: (idiomaDaFala: string, motorDaFala?: string) => boolean;
  /**
   * A VOZ POR FALANTE (`interprete_voz_por_falante`; openspec `interprete-vozes-por-falante`): a voz pronta da nuvem que lê
   * a tradução desta fala, pelo LADO de quem falou e pelo idioma da leitura; `undefined` = a voz de sempre. Lido a cada fala.
   * Ausente (flag desligada), nada muda.
   */
  vozDoFalante?: (lado: LadoDoInterprete, idiomaDaLeitura: string) => string | undefined;
  /**
   * A estimativa de tom do falante (só uma dica; o PCM não sai desta chamada): `precisa` diz se o lado ainda espera
   * medição, e `medir` recebe o áudio da fala. Ausente (flag desligada), o PCM nem é entregue.
   */
  medidorDeFalante?: {
    precisa: (lado: LadoDoInterprete) => boolean;
    medir: (lado: LadoDoInterprete, pcm: Float32Array, taxa: number) => void;
  };
}

export interface ControleDoInterprete {
  tocar(lado: LadoDoInterprete): void;
  /** MODO AUTOMÁTICO: "Ouvir a conversa". O microfone abre sem lado e reabre depois de cada tradução lida. */
  ouvir(): void;
  /** MODO AUTOMÁTICO: para de ouvir (o microfone fecha e não reabre). */
  parar(): void;
  /** O automático está ouvindo a conversa (o pipeline mede o idioma em vez de usar a dica do lado). */
  automatico(): boolean;
  /**
   * MODO AUTOMÁTICO: o final de uma fala chegou com o idioma medido — de que lado ela veio e para
   * qual idioma traduzir (`interpreteAutomatico.ts`). O controle guarda a resposta: é ela que diz em
   * que voz a tradução é lida e em que metade a fala aparece.
   */
  ladoDaFala(segId: string, pistas: PistasDoIdioma): DecisaoDoLado;
  /** O microfone ouviu o fim de uma fala (`aoFimDaFala` do pipeline e das fontes). */
  aoFimDaFala(fim: FimDaFala): void;
  /** A tradução de um final chegou (`aoTraduzirFinal` da tradução da fala). */
  aoTraduzirFinal(final: TraducaoFinal): void;
  repetir(): void;
  pararVoz(): void;
  /**
   * TOQUE NO TEXTO (Intérprete v3): lê uma palavra ou frase que a pessoa tocou, no idioma DELA. Corta a
   * voz em curso e lê o trecho pela mesma fila (o guarda de eco vale), sem mexer na fase da conversa.
   * Com o microfone aberto devolve `'ouvindo'` e não lê nada: seria o eco do próprio app entrando na fala.
   */
  ouvirTrecho(texto: string, lang: string, opcoes?: { lento?: boolean }): 'lendo' | 'ouvindo' | 'ignorado';
  trocarLados(): void;
  /** O lado ainda espera a estimativa de tom (a pipeline só entrega o PCM de quem precisa)? */
  precisaMedirFalante(lado: LadoDoInterprete): boolean;
  /** O PCM de uma fala deste lado: o medidor estima o tom e o descarta (nada é guardado). */
  medirFalante(lado: LadoDoInterprete, pcm: Float32Array, taxa: number): void;
  /** Para tudo e desliga: nada mais é lido. */
  sair(): void;
  /** A direção do microfone agora (`direcaoDoMicrofone` do pipeline e das fontes). */
  direcao(): DirecaoDaFala | null;
  /** Os dois idiomas da conversa em BCP-47 (`idiomasDaConversa` das fontes: o motor serve aos dois). */
  idiomasDaConversa(): string[];
  /**
   * O microfone falhou DEPOIS do toque (o reconhecedor recusou o idioma, o áudio não abriu): quem ouvia
   * volta a "parado", e a pessoa pode tocar de novo. A falha dentro do toque já faz isto sozinha.
   */
  microfoneFalhou(): void;
  estado(): EstadoDoControle;
  /** A transcrição conferida está certa: a tradução é lida agora. */
  confirmarLeitura(segId: string): void;
  /** A pessoa vai corrigir a transcrição: a tradução nova (da correção) é lida quando chegar. */
  corrigirAntesDeLer(segId: string): void;
  /** A transcrição estava errada: nada é lido. */
  descartarLeitura(segId: string): void;
}

/** O que a captura (`LiveCapture`) repassa ao intérprete aberto: a direção e os avisos do pipeline. */
export type PonteDoInterprete = Pick<
  ControleDoInterprete,
  'direcao' | 'aoFimDaFala' | 'aoTraduzirFinal' | 'idiomasDaConversa' | 'microfoneFalhou' | 'automatico' | 'ladoDaFala'
> &
  Partial<Pick<ControleDoInterprete, 'precisaMedirFalante' | 'medirFalante'>>;

/** O modo lento do toque: a mesma velocidade da captura (`ouvirNaLegenda`). */
export const VELOCIDADE_LENTA = 0.7;

/**
 * A espera do VAD para fechar a fala: o silêncio fixo do Silero (`REDENCAO_MS`, `systemAudio.ts`). É o valor
 * NOMINAL, não uma medição por fala — o VAD de hoje não informa o instante real do último som. Quando o fim
 * de fala inteligente informar, o medidor recebe o valor medido no lugar deste (mesma etapa `vad`).
 */
const ESPERA_NOMINAL_DO_VAD_MS = 800;
/** Quantos avisos de tradução chegados ANTES do fim da fala o controle guarda (o resto é de falas que não terminaram). */
const TETO_DE_TRADUCOES_GUARDADAS = 32;

const relogioPadrao = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const outroLado = (lado: LadoDoInterprete): LadoDoInterprete => (lado === 'meu' ? 'outro' : 'meu');

export function criarControleDoInterprete(o: OpcoesDoControle): ControleDoInterprete {
  const agora = o.agora ?? relogioPadrao;
  const registrarTempo = o.registrarTempo ?? ((ms: number, motor: string) => tempoAteAVoz.registrar(ms, motor));
  const registrarEtapa =
    o.registrarEtapa ??
    ((segId: string, etapa: EtapaDoInterprete, ms: number, motor: string, audioMs?: number) =>
      tempoAteAVoz.etapa(segId, etapa, ms, motor, audioMs));
  const etapasDaFala = o.etapasDaFala ?? ((segId: string) => capMetrics.etapasDaFala(segId));
  /** Quando a tradução de cada fala entrou na fila de voz: dali até o `onStart` é a etapa `tts`. */
  const enfileiradoEm = new Map<string, number>();

  /** Por fala: quando ela terminou e de que lado veio (`null` no automático, até o idioma ser medido). */
  const fins = new Map<string, { em: number; lado: LadoDoInterprete | null; motor?: string }>();
  /** AUTOMÁTICO: o que o idioma medido decidiu, por fala, e o estado da conversa (quem falou por último). */
  const decisoes = new Map<string, DecisaoDoLado>();
  let conversa: EstadoDoAutomatico = ESTADO_DO_AUTOMATICO;
  /** Traduções que chegaram antes do fim da fala (ou à espera de serem lidas). */
  const traducoes = new Map<string, TraducaoFinal>();
  let desligado = false;
  let falando: ItemDeFala | null = null;
  let naFila = 0;
  /** Cortar a voz para ler um trecho tocado não é "fim da voz": o automático não reabre o microfone. */
  let cortandoParaTrecho = false;
  let trechos = 0;
  /**
   * O microfone do turno está aberto (entre o `abrirMicrofone` e o `fecharMicrofone`). A tradução NUNCA é lida com
   * ele aberto: a voz falaria por cima de quem ainda fala, e o eco entraria na fala (conversa-de-verdade, 2.2).
   */
  let micAberto = false;
  /** A leitura que espera a conferência da transcrição (o item pronto para a fila). */
  let conferindo: ItemDeFala | null = null;
  /** Falas corrigidas na conferência: a tradução da correção é lida quando chegar. */
  const lerQuandoTraduzir = new Set<string>();

  const estado = (): EstadoDoControle => ({
    ...maquina.estado(),
    falando,
    detectado: conversa.estrangeiro,
    naFila,
    conferindo: conferindo?.id ?? null,
  });
  const avisar = () => {
    if (!desligado) o.aoMudar?.(estado());
  };
  /** Um evento depois do que está em curso (a fila avisa DENTRO de um efeito da máquina). */
  const depois = (f: () => void) => queueMicrotask(() => !desligado && f());

  const fila = criarFilaDeFala({
    motor: o.motor,
    agora,
    ...(o.opcoesDeFala ? { opcoesDeFala: o.opcoesDeFala } : {}),
    aoIniciar: (item, espera) => {
      const motor = o.nomeDoMotor();
      registrarTempo(espera, motor);
      const em = enfileiradoEm.get(item.id);
      enfileiradoEm.delete(item.id);
      if (em !== undefined) registrarEtapa(item.id, 'tts', Math.max(0, agora() - em), motor);
    },
    aoDescartar: (item) => void enfileiradoEm.delete(item.id),
    aoMudar: (f) => {
      falando = f.falando;
      naFila = f.espera.length;
      if (!f.falando && f.espera.length === 0 && !cortandoParaTrecho) maquina.enviar({ tipo: 'fimDaVoz' });
      avisar();
    },
  });

  const falar = (segId: string) => {
    const t = traducoes.get(segId);
    traducoes.delete(segId);
    const fim = fins.get(segId);
    /* No automático, o lado e a voz vêm do idioma medido (um terceiro idioma é lido na voz dele). */
    const decisao = decisoes.get(segId);
    decisoes.delete(segId);
    const lado = decisao?.lado ?? fim?.lado ?? maquina.estado().lado ?? 'meu';
    const lang = decisao?.fala ?? direcaoDoLado(outroLado(lado), o.idiomas(), maquina.estado().trocados).fala;
    /* CONFERIR ANTES DE LER: a tradução fica na espera do "Ler a tradução"; o turno acaba aqui (a vez volta). */
    if (t?.traducao && !micAberto && o.conferirAntesDeLer?.(t.de, fim?.motor)) {
      conferindo = { id: segId, texto: t.traducao, lang, lado }; // sem `criadoEm`: a idade conta da confirmação
      avisar();
      depois(() => maquina.enviar({ tipo: 'fimDaVoz' }));
      return;
    }
    /* O instante de entrada vem ANTES de enfileirar: a voz pode começar dentro da própria chamada. */
    if (t?.traducao) enfileiradoEm.set(segId, agora());
    const vozDoFalante = t?.traducao ? o.vozDoFalante?.(lado, lang) : undefined;
    const entrou =
      !!t?.traducao &&
      !micAberto &&
      fila.enfileirar({
        id: segId,
        texto: t.traducao,
        lang,
        lado,
        ...(fim ? { criadoEm: fim.em } : {}),
        ...(vozDoFalante ? { voz: vozDoFalante } : {}),
      });
    if (!entrou) enfileiradoEm.delete(segId);
    if (entrou) {
      /* O MEDIDOR POR ETAPA: STT e tradução já medidos pela captura, o VAD nominal e, daqui, o início
         da voz. Só números e nomes de motor. */
      const e = etapasDaFala(segId);
      registrarEtapa(
        segId,
        'vad',
        maquina.estado().automatico ? ESPERA_NOMINAL_DO_VAD_MS : SILENCIO_DO_TURNO_MS,
        'vad-fixo',
      );
      if (e?.stt) registrarEtapa(segId, 'stt', e.stt.ms, e.stt.motor, e.stt.audioMs);
      if (e?.mt) registrarEtapa(segId, 'mt', e.mt.ms, e.mt.motor);
    }
    if (!entrou && !fila.ocupada()) depois(() => maquina.enviar({ tipo: 'fimDaVoz' }));
  };

  const executar = (e: EfeitoDoInterprete) => {
    switch (e.tipo) {
      case 'abrirMicrofone': {
        micAberto = true;
        const lado = e.direcao?.lado ?? null;
        const falhou = (erro: unknown) => {
          if (desligado) return;
          o.aoFalharMicrofone?.(erro);
          const agoraEstado = maquina.estado();
          if (agoraEstado.fase !== 'ouvindo') return;
          /* No automático, sem microfone não há o que ouvir: desliga (reabrir sozinho seria um laço). */
          if (agoraEstado.automatico) maquina.enviar({ tipo: 'parar' });
          /* O mesmo lado de novo é o "terminei" da máquina: volta a parado e fecha o que abriu. */ else if (
            lado &&
            agoraEstado.lado === lado
          )
            maquina.enviar({ tipo: 'tocar', lado });
        };
        /* Na hora, DENTRO do toque: a Web Speech e o `getUserMedia` do iPhone pedem o gesto. */
        try {
          void Promise.resolve(o.microfone.abrir()).catch(falhou);
        } catch (erro) {
          depois(() => falhou(erro));
        }
        return;
      }
      case 'fecharMicrofone':
        micAberto = false;
        o.microfone.fechar();
        return;
      case 'interromperVoz':
        fila.interromper();
        return;
      case 'falar':
        falar(e.segId);
        return;
      case 'repetirVoz':
        if (!fila.repetir()) depois(() => maquina.enviar({ tipo: 'fimDaVoz' }));
        return;
      case 'pararVoz':
        fila.parar();
        return;
    }
  };

  const maquina = criarInterprete({ idiomas: o.idiomas, executar, aoMudar: avisar });

  const aoTraduzirFinal = (final: TraducaoFinal) => {
    if (desligado || !final.falada) return;
    /* A tradução da CORREÇÃO feita na conferência: a pessoa já conferiu, e ela é lida (com o microfone fechado). */
    if (lerQuandoTraduzir.has(final.segId) && final.resultado === 'traduzida' && final.traducao.trim()) {
      lerQuandoTraduzir.delete(final.segId);
      if (micAberto) return;
      const lado = fins.get(final.segId)?.lado ?? maquina.estado().lado ?? 'meu';
      const lang = direcaoDoLado(outroLado(lado), o.idiomas(), maquina.estado().trocados).fala;
      fila.enfileirar({ id: final.segId, texto: final.traducao, lang, lado });
      return;
    }
    const pendente = maquina.estado().pendentes.includes(final.segId);
    if (final.resultado === 'traduzida' && final.traducao.trim()) {
      traducoes.set(final.segId, final);
      if (pendente) maquina.enviar({ tipo: 'traduziu', segId: final.segId });
      return;
    }
    /* SEM TRADUÇÃO antes do fim da fala (o mesmo idioma dos dois lados — a prática da conversa — responde na hora, antes
       de o VAD fechar): fica guardada, como a traduzida, e o `aoFimDaFala` a entrega. Sem isto a conversa ficava presa
       em "Traduzindo…" esperando um aviso que já tinha passado. */
    if (!pendente) {
      traducoes.set(final.segId, final);
      /* Com teto: um aviso cuja fala nunca terminou (interrompida, microfone fechado) não fica para sempre. */
      while (traducoes.size > TETO_DE_TRADUCOES_GUARDADAS) traducoes.delete(traducoes.keys().next().value as string);
      return;
    }
    traducoes.delete(final.segId);
    maquina.enviar({ tipo: 'semTraducao', segId: final.segId });
  };

  /** Uma fala que não vai mais ser lida: o que estava guardado para ela sai. */
  const esquecerFala = (segId: string) => {
    fins.delete(segId);
    decisoes.delete(segId);
    traducoes.delete(segId);
  };

  const destravar = () => {
    try {
      o.destravarVoz?.();
    } catch {
      /* sem destravar: a voz do aparelho é a reserva */
    }
  };

  return {
    tocar(lado) {
      if (desligado) return;
      /* Falar de novo deixa a conferência para trás: a fala fica na tela, sem leitura. */
      if (conferindo) {
        conferindo = null;
        avisar();
      }
      destravar();
      maquina.enviar({ tipo: 'tocar', lado });
    },
    ouvir() {
      if (desligado) return;
      destravar();
      /* Recomeçar a escuta esquece quem falou por último. No "Detectar", o idioma já descoberto fica:
         esquecê-lo deixaria a primeira resposta do dono sem tradução a cada Parar → Ouvir. */
      conversa = o.idiomas().outro
        ? ESTADO_DO_AUTOMATICO
        : { ...ESTADO_DO_AUTOMATICO, estrangeiro: conversa.estrangeiro };
      maquina.enviar({ tipo: 'ouvir' });
    },
    parar() {
      if (desligado) return;
      maquina.enviar({ tipo: 'parar' });
      /* A conversa parou: os avisos guardados para falas que ainda não terminaram não valem mais. */
      traducoes.clear();
    },
    automatico: () => maquina.estado().automatico,
    ladoDaFala(segId, pistas) {
      const m = maquina.estado();
      const idiomas = o.idiomas();
      /* Com os lados trocados, a metade de baixo fala o idioma do outro. No "Detectar" (o do outro vazio)
         trocar os idiomas apagaria o MEU: a regra decide com os idiomas como são, e o lado é que troca. */
      const detectar = !idiomas.outro;
      const decidida = decidirLadoDaFala(
        pistas,
        m.trocados && !detectar ? { meu: idiomas.outro, outro: idiomas.meu } : idiomas,
        conversa,
      );
      const virada = m.trocados && detectar ? { ...decidida, lado: outroLado(decidida.lado) } : decidida;
      /* PRATICANDO (`falaDoMeu`), a pessoa fala o idioma da outra: o idioma medido não separa as duas, e todo lado do
         automático é palpite (a tela põe a prática no toque; isto é a rede de segurança). */
      const decisao = idiomas.falaDoMeu ? { ...virada, palpite: true } : virada;
      const mudou = decisao.estado.estrangeiro !== conversa.estrangeiro;
      conversa = decisao.estado;
      if (mudou) avisar();
      decisoes.set(segId, decisao);
      const fim = fins.get(segId);
      if (fim) fim.lado = decisao.lado;
      return decisao;
    },
    aoFimDaFala(fim) {
      if (desligado || fim.source !== 'mic') return;
      /* A fala acabou SEM TEXTO (`FimDaFala.semTexto`): nenhuma tradução vem. É o mesmo "sem tradução"
         de sempre — o toque volta a "parado", o automático reabre o microfone. */
      if (fim.semTexto) {
        esquecerFala(fim.segId);
        if (maquina.estado().pendentes.includes(fim.segId)) maquina.enviar({ tipo: 'semTraducao', segId: fim.segId });
        return;
      }
      /* UM TRECHO DE OUTRO TURNO (a fala guardada durante o download, transcrita depois): ela aparece na tela, mas
         não fecha o microfone de quem fala agora nem é lida por cima dele (conversa-de-verdade, 1.2). */
      if (fim.turno !== undefined && fim.turno !== maquina.estado().turno) {
        esquecerFala(fim.segId);
        return;
      }
      const lado = fim.lado ?? maquina.estado().lado;
      /* Sem lado só no automático: o idioma medido o dirá (`ladoDaFala`), antes de a tradução chegar. Fora dele,
         a fala não será lida: o que estava guardado para ela sai junto. */
      if (!lado && !maquina.estado().automatico) {
        esquecerFala(fim.segId);
        return;
      }
      if (!fins.has(fim.segId))
        fins.set(fim.segId, { em: agora(), lado: lado ?? null, ...(fim.motor ? { motor: fim.motor } : {}) });
      maquina.enviar({ tipo: 'fimDaFala', segId: fim.segId, ...(fim.lado ? { lado: fim.lado } : {}) });
      /* A tradução já tinha chegado (cache): entrega agora, na ordem que a máquina espera. */
      const chegou = traducoes.get(fim.segId);
      if (chegou) aoTraduzirFinal(chegou);
    },
    aoTraduzirFinal,
    precisaMedirFalante: (lado) => !desligado && o.medidorDeFalante?.precisa(lado) === true,
    medirFalante(lado, pcm, taxa) {
      if (desligado || !o.medidorDeFalante?.precisa(lado)) return;
      try {
        o.medidorDeFalante.medir(lado, pcm, taxa);
      } catch {
        /* a dica de tom nunca derruba a conversa: sem estimativa, a voz de sempre lê */
      }
    },
    repetir: () => void (desligado || maquina.enviar({ tipo: 'repetir' })),
    pararVoz: () => void (desligado || maquina.enviar({ tipo: 'pararVoz' })),
    ouvirTrecho(texto, lang, opcoes = {}) {
      if (desligado || !texto.trim()) return 'ignorado';
      if (maquina.estado().fase === 'ouvindo') return 'ouvindo';
      destravar();
      cortandoParaTrecho = true;
      try {
        fila.parar();
      } finally {
        cortandoParaTrecho = false;
      }
      fila.enfileirar({
        id: `trecho-${++trechos}`,
        texto,
        lang,
        manual: true,
        ...(opcoes.lento ? { velocidade: VELOCIDADE_LENTA } : {}),
      });
      return 'lendo';
    },
    trocarLados() {
      if (desligado) return;
      maquina.enviar({ tipo: 'trocarLados' });
      traducoes.clear();
    },
    sair() {
      if (desligado) return;
      maquina.enviar({ tipo: 'sair' });
      desligado = true;
      fila.destruir();
      fins.clear();
      enfileiradoEm.clear();
      decisoes.clear();
      traducoes.clear();
      falando = null;
    },
    direcao: () => maquina.direcao(),
    idiomasDaConversa: () => idiomasDaConversa(o.idiomas()),
    microfoneFalhou() {
      if (desligado) return;
      const agoraEstado = maquina.estado();
      if (agoraEstado.fase !== 'ouvindo') return;
      /* No automático, a escuta desliga (reabrir sozinho bateria na mesma falha, em laço). */
      if (agoraEstado.automatico) maquina.enviar({ tipo: 'parar' });
      /* O mesmo lado de novo é o "terminei" da máquina: volta a parado e fecha o que abriu. */ else if (
        agoraEstado.lado
      )
        maquina.enviar({ tipo: 'tocar', lado: agoraEstado.lado });
    },
    estado,
    confirmarLeitura(segId) {
      if (desligado || conferindo?.id !== segId || micAberto) return;
      const item = conferindo;
      conferindo = null;
      fila.enfileirar(item);
      avisar();
    },
    corrigirAntesDeLer(segId) {
      if (desligado || conferindo?.id !== segId) return;
      conferindo = null;
      lerQuandoTraduzir.add(segId);
      avisar();
    },
    descartarLeitura(segId) {
      if (desligado || conferindo?.id !== segId) return;
      conferindo = null;
      avisar();
    },
  };
}

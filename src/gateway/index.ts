/**
 * Fábrica do AI Gateway (navegador): constrói o run-loop do núcleo a partir de um
 * Perfil e resolve cada binding para um adapter concreto. Expõe uma API de
 * conveniência (`gateway.mt.translate`, `gateway.llm.chat/chatStream`) que roteia
 * pela cadeia de bindings com fallback + breaker + consentimento + orçamento.
 *
 * Adicionar um provider = registrar um caso em `resolveMt`/`resolveLlm`. Nenhuma
 * tela muda — é o mandato provider-agnóstico do produto.
 */
import type { CapabilityBinding, ChatMessage, ChatResult, Profile } from '@core';
import { AiGateway, BreakerRegistry, BudgetLedger, MotorAindaCarregando, NoRouteError } from '@core';
import { avaliarTraducaoLocal } from '@core/harness/portasDeQualidade';
import { bindingExigeConsentimento } from '@core/harness/registroDeMotores';

import { falaParaTraduzir } from '../core/legendas/outrosJeitos';
import { pivoEntreDiretos } from '../core/traducao/viaIngles';
import { getEntitlements } from '../lib/entitlements';
import { detectLanguage } from '../lib/langDetect';
import { alivioAceito } from '../lib/nuvemDeAlivio/estado';
import { nuvemDoQuestAtiva } from '../lib/nuvemDoQuest';
import { creditosAbremATraducao } from '../lib/nuvemPorCreditos';
import { explicarRejeicao, precisaConferir, validarTraducao } from '../lib/validaTraducao';
import { BergamotLocal, BergamotNoPerfil, TradutorLocalComBergamot } from './adapters/bergamotLocal';
import { ChromeTranslatorMt, codigoDoTradutor, type EstadoDoTradutorNativo } from './adapters/chromeTranslator';
import { GroqWhisperStt } from './adapters/groqWhisper';
import { MyMemoryMt } from './adapters/mymemory';
import { OpenAiCompatibleLlm } from './adapters/openaiCompatible';
import { OpusMtLocal } from './adapters/opusMtLocal';
import { ADAPTADOR_DO_PARAKEET, ehParakeet, parakeetAceita } from './adapters/parakeetModelo';
import { ServerLlmMt } from './adapters/serverLlmMt';
import { WebSpeechStt } from './adapters/webSpeech';
import { WhisperLocalStt } from './adapters/whisperLocal';
import type {
  AvisoDeDegradacaoDoStt,
  LlmOptions,
  LlmProvider,
  MtOptions,
  MtResult,
  SttCallbacks,
  SttFinal,
  SttProvider,
  SttSession,
  TranslationProvider,
} from './capabilities';
import { capMetrics } from './capture/captureMetrics';
import { marcar } from './marcasDeDesempenho';
import { type TradutorDaPreTraducao, tradutorLocalDaPreTraducao } from './preTraducaoLocal';
import { WHISPER_MODELS } from './sttRouter';

const LOCAL_RE = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])/i;
const isLocalUrl = (u?: string): boolean => !!u && LOCAL_RE.test(u);

/** Um binding é "nuvem" (exige consentimento + orçamento) se referencia credencial. */
const isCloud = (b: CapabilityBinding): boolean => !!b.credentialId;

/**
 * O binding manda o dado do usuário para fora do aparelho? Então exige o CONSENTIMENTO de nuvem
 * (Ajustes → Privacidade). Antes só o BYOK era perguntado (Fase 2 do lançamento); depois, uma lista
 * à mão aqui — que esqueceu a Web Speech, cujo modo nuvem manda o áudio do microfone ao Google até
 * no perfil "Privado/Local" (auditoria de eficiência 2026-09-28, §3). Agora a decisão é DERIVADA do
 * registro de motores (`enviaDadosA`), e adaptador sem registro falha fechado (pede).
 */
const exigeConsentimento = (b: CapabilityBinding): boolean => bindingExigeConsentimento(b);

/** O binding traduz sem mandar o texto a ninguém (Chrome Translator nativo, opus-mt no aparelho)? */
const ehLocal = (b: CapabilityBinding): boolean => !isCloud(b) && !exigeConsentimento(b);

/** Motores de MT que traduzem no aparelho — os que a porta de qualidade do final avalia. */
const MOTORES_LOCAIS_DE_MT = new Set(['chrome-translator', 'opus-mt-local', 'bergamot-local', 'versormt-local']);

/** `engine` da resposta VAZIA de um parcial sem tradutor local pronto — nada foi traduzido. */
export const PARCIAL_SEM_MOTOR_LOCAL = 'parcial-sem-motor-local';

// Adapters de MT com estado (worker do opus-mt) precisam ser SINGLETON entre chamadas.
const mtSingletons = new Map<string, TranslationProvider>();

/**
 * O TRADUTOR LOCAL: Bergamot no pt→en (bancada Etapa 5) e no X→en dos pares do CDN (com a flag), opus-mt no resto e de
 * reserva — ver `adapters/bergamotLocal.ts`. UM só por sessão: o binding `opus-mt-local` e o `bergamot-local` o dividem.
 * O `engine` da resposta diz qual dos dois traduziu.
 */
const tradutorLocalCompartilhado = (): TradutorLocalComBergamot => {
  const existente = mtSingletons.get('opus-mt-local');
  if (existente) return existente as TradutorLocalComBergamot;
  const novo = new TradutorLocalComBergamot(new BergamotLocal(), new OpusMtLocal());
  mtSingletons.set('opus-mt-local', novo);
  return novo;
};

function resolveMt(b: CapabilityBinding): TranslationProvider {
  const cached = mtSingletons.get(b.adapterId);
  if (cached) return cached;
  let adapter: TranslationProvider;
  switch (b.adapterId) {
    case 'chrome-translator':
      adapter = new ChromeTranslatorMt();
      break;
    case 'opus-mt-local':
      adapter = tradutorLocalCompartilhado();
      break;
    case 'bergamot-local':
      /* O MESMO composto e o MESMO opus-mt de reserva, vistos pelo binding do Bergamot (`BergamotNoPerfil`): não carrega
         um segundo opus-mt. Com a flag `traducao_local_por_direcao` desligada só atende o pt→en embutido. */
      adapter = new BergamotNoPerfil(tradutorLocalCompartilhado());
      break;
    case 'mymemory':
      adapter = new MyMemoryMt();
      break;
    case 'server-llm-mt':
      adapter = new ServerLlmMt();
      break;
    default:
      throw new Error(`adapter de tradução desconhecido: ${b.adapterId}`);
  }
  mtSingletons.set(b.adapterId, adapter);
  return adapter;
}

function resolveLlm(b: CapabilityBinding): LlmProvider {
  switch (b.adapterId) {
    case 'openai-compatible': {
      const cloud = isCloud(b);
      return new OpenAiCompatibleLlm({
        id: b.adapterId,
        label: cloud ? 'Nuvem (proxy)' : isLocalUrl(b.baseUrl) ? 'Local (Ollama/LM Studio)' : 'OpenAI-compatible',
        runtime: cloud ? 'proxy' : 'browser',
        cost: cloud ? 'byo-cloud' : isLocalUrl(b.baseUrl) ? 'local' : 'free',
        // Nuvem → proxy do server (injeta segredo). Local/direto → baseUrl do binding.
        baseUrl: cloud ? '/api/ai/llm' : (b.baseUrl ?? ''),
        model: b.model ?? '',
        credentialId: b.credentialId,
      });
    }
    default:
      throw new Error(`adapter de LLM desconhecido: ${b.adapterId}`);
  }
}

// Adapters de STT com estado (worker do Whisper, modelo carregado) precisam ser SINGLETON
// entre chamadas — senão cada enunciado abriria um novo worker e rebaixaria o modelo de novo.
const sttSingletons = new Map<string, SttProvider>();

function resolveStt(b: CapabilityBinding): SttProvider {
  const key = `${b.adapterId}|${b.baseUrl ?? ''}|${b.model ?? ''}|${b.credentialId ?? ''}`;
  const cached = sttSingletons.get(key);
  if (cached) return cached;
  let adapter: SttProvider;
  switch (b.adapterId) {
    case 'web-speech':
      adapter = new WebSpeechStt();
      break;
    case 'whisper-local':
      adapter = new WhisperLocalStt();
      break;
    case 'groq-whisper':
      adapter = new GroqWhisperStt({ model: b.model ?? 'whisper-large-v3-turbo', credentialId: b.credentialId });
      break;
    default:
      throw new Error(`adapter de STT desconhecido: ${b.adapterId}`);
  }
  sttSingletons.set(key, adapter);
  return adapter;
}

/**
 * PARAKEET (o "preciso no aparelho" de pt/es no computador, atrás da chave `babel.stt.parakeet`).
 *
 * Não está em perfil nenhum: quando a ROTA o escolhe (`setRoute` com o id dele), o gateway o põe na
 * cadeia logo ANTES do `whisper-local`, que fica de reserva com o Whisper base — se o Parakeet não
 * carregar (rede, integridade, memória) ou recusar um trecho (idioma fora de pt/es), a fala vai ao
 * Whisper em vez de se perder. O adaptador entra por `import()`: sem a chave ligada, nem ele nem o
 * worker (e o onnxruntime-web direto) são baixados. Singleton entre gateways, como `sttSingletons`:
 * o worker segura ~2 GB.
 */
type SttDoParakeet = SttProvider & { liberar(): void };
const parakeet: { ativo: boolean; adaptador: SttDoParakeet | null; carga: Promise<SttDoParakeet> | null } = {
  ativo: false,
  adaptador: null,
  carga: null,
};
const BINDING_DO_PARAKEET: CapabilityBinding = { adapterId: ADAPTADOR_DO_PARAKEET };

function obterParakeet(): Promise<SttDoParakeet> {
  parakeet.carga ??= import('./adapters/parakeetLocal').then(
    (m) => (parakeet.adaptador = new m.ParakeetLocalStt()),
    (e: unknown) => {
      parakeet.carga = null; // o pedaço não chegou (rede, deploy novo): a próxima chamada tenta de novo
      throw e;
    },
  );
  return parakeet.carga;
}

/** A reserva do Parakeet (`reservaParakeet`): a geração cancela a ligação em curso; `ligada` diz se ela está de pé. */
const reservaDoParakeet = { geracao: 0, ligada: false, whisperLiberado: false };
/** De quanto em quanto tempo a reserva confere se o Whisper terminou as falas em voo. */
const ESPERA_DO_WHISPER_OCIOSO_MS = 50;

/** Liga ou desliga o Parakeet na cadeia. Desligado, o worker dele é encerrado (devolve a memória). */
function usarParakeet(ativo: boolean): void {
  parakeet.ativo = ativo;
  if (!ativo) parakeet.adaptador?.liberar();
}

export interface GatewayDeps {
  profile: Profile;
  /** Consentimento de nuvem da sessão (bindings de nuvem são pulados se `false`). */
  cloudConsent?: () => boolean;
}

export function buildGateway({ profile, cloudConsent }: GatewayDeps) {
  const breakers = new BreakerRegistry();
  const ledger = new BudgetLedger(profile.budget);
  const core = new AiGateway(profile, breakers, ledger, cloudConsent ?? (() => true));
  const consentiu = (): boolean => cloudConsent?.() !== false;
  /**
   * O TRADUTOR LOCAL ATENDE O PAR, NESTA ORDEM DA CASCATA? O pivô entre pt/es/fr/it/de (CEL-01) é o último recurso: com a
   * nuvem consentida ele sai da conta (nem aquece, nem traduz), e a nuvem/o tradutor da web atendem como antes. Sem o
   * consentimento (o visitante protegido no celular) é a única rota, e atende.
   */
  const localAtende = (b: CapabilityBinding, a: TranslationProvider, src: string | null, tgt: string): boolean =>
    a.supports(src, tgt) &&
    !(
      b.adapterId === 'opus-mt-local' &&
      !!src &&
      pivoEntreDiretos(src, tgt) &&
      !tradutorLocalCompartilhado().opus.multilingue(src, tgt) && // o multilíngue é direto: não é pivô
      consentiu()
    );
  // Rota ativa do sttRouter (nuvem-primeiro?) — mutável via stt.setRoute sem recriar o gateway.
  const sttPreferCloudRef = { value: false };

  /* TRADUTOR NATIVO preparado no clique (`mt.prepararNativo`): a promessa de cada par, para o
     `warmup`/`preload` do opus-mt esperarem por ela e pularem o download quando o nativo serve. */
  const preparacoesNativas = new Map<string, Promise<EstadoDoTradutorNativo>>();
  const chaveDoPar = (src: string, tgt: string): string => `${codigoDoTradutor(src)}|${codigoDoTradutor(tgt)}`;
  const tradutorNativo = (): ChromeTranslatorMt | null => {
    const b = (core.getProfile().bindings.mt ?? []).find((x) => x.adapterId === 'chrome-translator');
    if (!b) return null;
    try {
      const a = resolveMt(b);
      return a instanceof ChromeTranslatorMt ? a : null;
    } catch {
      return null;
    }
  };
  const nativoPronto = (src: string, tgt: string): boolean => !!tradutorNativo()?.pronto(src, tgt);
  /** O tradutor nativo do par já foi CRIADO (o parcial só usa um que existe; ver `ChromeTranslatorMt.criado`). */
  const nativoCriado = (src: string | null, tgt: string): boolean => !!src && !!tradutorNativo()?.criado(src, tgt);

  /* SEM O CLIQUE, O NATIVO É PERGUNTADO ANTES (plano "Grátis sem travar", A9a). O pré-aquecimento da
     tela aberta (`preaquecerModelos`) não tem `prepararNativo` para esperar, e o opus-mt (113 MB na
     memória, o worker ocupando a CPU) aquecia mesmo no Chrome que já traduz o par no aparelho. A
     pergunta (`atendeSemBaixar`) não cria nada e vale UMA vez por par na sessão; a preparação do
     clique, quando existe, continua sendo a resposta. */
  const perguntasSemClique = new Map<string, Promise<boolean>>();
  /**
   * O que o opus-mt espera antes de aquecer o par: a preparação do clique, ou a pergunta sem clique.
   * `null` = não há o que esperar (sem a Translator API) — quem chama aquece na hora, como antes.
   */
  const nativoAtende = (src: string, tgt: string): Promise<boolean> | null => {
    const key = chaveDoPar(src, tgt);
    const prep = preparacoesNativas.get(key);
    if (prep) return prep.then(() => nativoPronto(src, tgt));
    if (nativoPronto(src, tgt)) return Promise.resolve(true);
    const nativo = tradutorNativo();
    if (!nativo || !ChromeTranslatorMt.isPresent()) return null;
    let pergunta = perguntasSemClique.get(key);
    if (!pergunta) {
      pergunta = nativo.atendeSemBaixar(src, tgt);
      perguntasSemClique.set(key, pergunta);
    }
    return pergunta;
  };

  /* O MOTOR LOCAL FICOU PRONTO: o disjuntor dele fecha na hora (uma falha antiga não pode segurar o
     modelo que acabou de carregar por 30 s — Quest emulado, 2026-09-28) e quem pediu aviso (a
     captura, para retraduzir o que ficou sem tradução) é chamado DEPOIS disso. Um ouvinte por
     adaptador por gateway, pendurado na primeira vez que o adaptador é resolvido aqui. */
  const prontidao = new Set<() => void>();
  /** Quem quer saber que um tradutor local NÃO carregou (a captura: a tradução pendente não virá dele). */
  const falhasDeCarga = new Set<() => void>();
  const vigiados = new Set<string>();
  const resolverMt = (b: CapabilityBinding): TranslationProvider => {
    const a = resolveMt(b);
    /* O binding do Bergamot só fecha o disjuntor dele: a retradução e o aviso de falha vêm do composto (`opus-mt-local`),
       que já vigia o mesmo Bergamot — avisar daqui de novo refaria cada tradução pendente duas vezes. */
    if (b.adapterId === 'bergamot-local' && a.aoFicarPronto && !vigiados.has(b.adapterId)) {
      vigiados.add(b.adapterId);
      a.aoFicarPronto(() => breakers.reiniciar(b.adapterId));
      return a;
    }
    if (a.aoFicarPronto && !vigiados.has(b.adapterId)) {
      vigiados.add(b.adapterId);
      a.aoFicarPronto(() => {
        breakers.reiniciar(b.adapterId);
        for (const fn of prontidao) fn();
      });
      /* O opus-mt não carregou. Com o tradutor do NAVEGADOR presente, não é o fim: quem esperava tenta
         de novo por ele (os ouvintes do "pronto"); sem ele, a tradução no aparelho acabou aqui. */
      a.aoFalharCarga?.(() => {
        for (const fn of ChromeTranslatorMt.isPresent() ? prontidao : falhasDeCarga) fn();
      });
    }
    return a;
  };

  /** O preload do 1º tradutor LOCAL com `preload` (opus-mt), com o vigia de estagnação. */
  const preloadLocal = (
    src: string,
    tgt: string,
    onProgress?: (p: number, label?: string, bytes?: { loaded: number; total: number }) => void,
  ): Promise<void> => {
    for (const b of core.getProfile().bindings.mt ?? []) {
      try {
        const a = resolverMt(b);
        if (a.preload && localAtende(b, a, src, tgt)) {
          return new Promise<void>((resolve) => {
            let done = false;
            // Failsafe POR ESTAGNAÇÃO, não por prazo fixo. O prazo de 30 s resolvia a promise
            // no meio de um download legítimo — medido, 113 MB a 0,44 MB/s levam ~257 s (A-P1-8).
            let ultimoSinal = Date.now();
            a.preload!(src, tgt, (p, label, bytes) => {
              ultimoSinal = Date.now();
              onProgress?.(p, label, bytes);
              if (p >= 1 && !done) {
                done = true;
                resolve();
              }
            });
            const vigia = setInterval(() => {
              if (done) {
                clearInterval(vigia);
                return;
              }
              if (Date.now() - ultimoSinal < 30000) return; // baixando, só devagar
              clearInterval(vigia);
              done = true;
              resolve(); // MT é best-effort: o gateway cai p/ o próximo adapter
            }, 5000);
          });
        }
      } catch {
        /* próximo binding */
      }
    }
    return Promise.resolve();
  };

  return {
    core,
    ledger,
    setProfile: (p: Profile): void => core.setProfile(p),

    mt: {
      translate: (text: string, src: string | null, tgt: string, opts?: MtOptions): Promise<MtResult> =>
        (async () => {
          /* FALA DO MICROFONE VAI AO LLM PRIMEIRO. Na cadeia o `server-llm-mt` é o terceiro: só
           corria se o opus-mt falhasse — ou seja, com o opus-mt funcionando, o motor que traduz
           SENTIDO nunca era chamado, e "a gente tava de boa" chegava à tela ao pé da letra. Para a
           fala (registro informal, gíria, contexto), o LLM vai primeiro quando existe na cadeia e
           está disponível; se recusar (402/501, disjuntor aberto), a cascata normal segue. */
          /* ÁUDIO DO SISTEMA TAMBÉM (Fase 2 do lançamento): para quem paga pela nuvem, `nuvemPrimeiro`
           leva a legenda do vídeo ao LLM do servidor antes do opus-mt — com o prompt de texto fiel,
           porque `falada` continua falso. Falhou (cota, orçamento, 5xx), segue a cascata local. */
          /* PARCIAL NUNCA VAI À NUVEM (auditoria de eficiência da IA, 2026-09-28, achado 1). A cada
           ~1,1 s o parcial do Whisper pedia tradução com `falada`, e este ramo mandava cada
           refinamento ao LLM pago — várias chamadas por frase, a cota do usuário drenada por textos
           que o refinamento seguinte joga fora. O parcial só usa tradutor LOCAL; o final é quem vai
           ao servidor. */
          const parcial = opts?.parcial === true;
          /* MODO LEVE do Ao vivo (economia-de-uso 2.6): a tradução pedida pelo toque é SÓ no aparelho, sem custo e sem rota de nuvem. */
          const soAparelho = opts?.soAparelho === true;
          /** O Tradutor IA do servidor, se estiver na cadeia, fechado e consentido; `null` = não serviu. */
          let tentouNuvem = false;
          const tentarNuvem = async (): Promise<MtResult | null> => {
            const b = (core.getProfile().bindings.mt ?? []).find((x) => x.adapterId === 'server-llm-mt');
            if (!b || breakers.get(b.adapterId).isOpen || !consentiu()) return null;
            tentouNuvem = true;
            try {
              const a = resolverMt(b);
              if (!a.supports(src, tgt)) return null;
              const r = await breakers.get(b.adapterId).run(() => a.translate(text, src, tgt, opts));
              const veredicto = validarTraducao(r.text, tgt, src, null, text);
              if (veredicto.ok && r.text) return r;
              capMetrics.fallback('mt:server-llm-mt'); // respondeu, mas a resposta não servia
            } catch {
              /* cai para a cascata normal — e a telemetria conta a queda */
              capMetrics.fallback('mt:server-llm-mt');
            }
            return null;
          };
          /* …e na nuvem do site (aparelho fraco, `nuvemDoQuest.ts`): o tradutor local é a etapa mais
             lenta ali, e a tradução já veio junto com a transcrição. */
          /* SEM IDA QUE JÁ SE SABE RECUSADA: a fala do microfone só vai primeiro ao LLM do servidor para
             quem ele atende — o plano com `managedCloudLlm`, o Grátis que aceitou a nuvem de alívio ou o que paga com créditos (o
             adaptador manda o cabeçalho e o servidor confere a franquia). Para o resto do Grátis o
             servidor responde 402 a cada minuto (a pausa da nuvem dura 60 s) e a fala esperava essa ida
             e volta antes de começar a cadeia local. O servidor continua sendo a autoridade: aqui só se
             poupa a pergunta cuja resposta o próprio servidor já deu em `/api/me/entitlements`. */
          const servidorAtendeAFala = (): boolean =>
            getEntitlements().managedCloudLlm || alivioAceito() || creditosAbremATraducao();
          if (
            !parcial &&
            !soAparelho &&
            ((opts?.falada && servidorAtendeAFala() && !opts?.semNuvemPrimeiro) ||
              opts?.nuvemPrimeiro ||
              nuvemDoQuestAtiva())
          ) {
            const r = await tentarNuvem();
            if (r) return r;
          }
          const cascata = core.run(
            'mt',
            async (b) => {
              const adapter = resolverMt(b);
              if (!localAtende(b, adapter, src, tgt)) {
                /* O pacote do navegador BAIXANDO tira o par da cascata, mas ele vai voltar: é "só falta
                   carregar" (a fala fica pendente), não "não há motor". */
                if (src && adapter.carregando?.(src, tgt))
                  throw new MotorAindaCarregando(adapter.id, `${adapter.id} ainda carregando ${src}→${tgt}`);
                throw new Error(`${adapter.id} não suporta ${src}→${tgt}`);
              }
              /* FALA NO TRADUTOR COMUM: sem hesitação e sem gíria, senão "é então tipo a gente…" sai sem sentido. O modelo de linguagem do
                 servidor entende a fala como ela é e recebe o texto cru. */
              const dito = opts?.falada && src && b.adapterId !== 'server-llm-mt' ? falaParaTraduzir(text, src) : text;
              const r = await adapter.translate(dito, src, tgt, opts);

              /* A RESPOSTA VEIO NO IDIOMA QUE PEDIMOS?
               Ninguém perguntava isso, e o resultado chegou à tela de um usuário: um vídeo em
               espanhol, tradução pedida para português, e o que apareceu foi TCHECO, uma
               tradução correta do espanhol, no idioma errado. Nenhum erro, nenhum disjuntor,
               texto direto para a interface.

               A conferência mora AQUI e não no chamador, de propósito: lançar faz o adaptador
               contar como falha, abre o disjuntor dele e deixa a cascata tentar o próximo. Um
               tradutor que responde no idioma errado é um tradutor com defeito, e o gateway já
               sabe lidar com defeito. */
              /* SÓ DETECTA QUANDO A DETECÇÃO PODE MUDAR O VEREDICTO. `validarTraducao` aprova de
               saída o que é curto demais ou sem alvo, mas a detecção já tinha sido paga para
               chegar até lá. Numa legenda ao vivo a maioria das falas é curta, então era uma
               detecção desperdiçada por tradução, dentro do caminho que o usuário está esperando. */
              // A detecção pode falhar (offline, texto curto); `null` significa "não sei", e a
              // validação aceita — nunca derrubamos tradução por falta de informação.
              const saida = precisaConferir(r.text, tgt) ? await detectLanguage(r.text).catch(() => null) : null;
              const veredicto = validarTraducao(r.text, tgt, src, saida, text);
              if (!veredicto.ok) throw new Error(explicarRejeicao(veredicto, adapter.id));
              return r;
            },
            // Parcial: fora qualquer binding que mande o texto a terceiro (servidor, MyMemory, BYOK).
            /* NATIVO NO PARCIAL: só o tradutor que JÁ EXISTE (criado no clique, pacote no disco) —
               rápido e de graça. Sem instância, o parcial não é quem cria (sem ativação do usuário,
               e a criação no meio da legenda): o binding é pulado sem contar falha no disjuntor. */
            {
              isCloud,
              exigeConsentimento,
              aceita: parcial
                ? (b) => ehLocal(b) && (b.adapterId !== 'chrome-translator' || nativoCriado(src, tgt))
                : soAparelho
                  ? ehLocal
                  : undefined,
            },
          );
          if (!parcial) {
            const r = await cascata;
            /* PORTA DE QUALIDADE DO FINAL (harness §5): a tradução LOCAL parece ruim (vazia, tamanho
             fora de [0,5; 2], cópia do original)? Para quem tem direito à nuvem (`escalarSeRuim`, o
             chamador decide pelo plano) e consentiu, ESTE trecho sobe ao Tradutor IA — e só ele.
             Não repete a nuvem que acabou de falhar neste mesmo pedido (`tentouNuvem`). */
            if (soAparelho || !opts?.escalarSeRuim || tentouNuvem || !MOTORES_LOCAIS_DE_MT.has(r.engine)) return r;
            if (avaliarTraducaoLocal({ origem: text, traducao: r.text }).veredicto !== 'subir') return r;
            const nuvem = await tentarNuvem();
            if (!nuvem) return r;
            capMetrics.escalada('mt');
            return nuvem;
          }
          /* Nenhum tradutor local pronto (sem Chrome Translator, opus-mt ainda não carregado): o
           parcial fica SEM tradução — não é erro, o balão segue em "…" até o final traduzir. Lançar
           aqui viraria o texto original entre parênteses e o aviso de "tradução indisponível" a cada
           refinamento. Cancelamento (o final atropelou o parcial) continua subindo como antes. */
          return cascata.catch((e: unknown): MtResult => {
            if (!(e instanceof NoRouteError)) throw e;
            return { text: '', engine: PARCIAL_SEM_MOTOR_LOCAL };
          });
        })().then(async (r) => {
          /* SÓ EM DESENVOLVIMENTO: o motor que atendeu é um que o `routeMt` permitiria? (parcial
             nunca na nuvem; nada sai sem consentimento — `conferenciaDaRotaMt.ts`). Em produção o
             ramo some no build, e o `import()` com ele. ESPERA o `import()` (antes era `void`): a promessa solta
             sobrevivia ao fim do teste e o vitest acusava erro de teardown ("closing rpc while fetch was pending")
             quando o carregamento do módulo caía depois do último teste (CI com cobertura, máquina sob carga). */
          if (import.meta.env?.DEV) {
            const consentimento = consentiu();
            try {
              const { violacaoDaRotaMt } = await import('./conferenciaDaRotaMt');
              const v = violacaoDaRotaMt({
                texto: text,
                origem: src ?? '',
                destino: tgt,
                parcial: opts?.parcial === true,
                consentimento,
                falada: opts?.falada === true,
                motor: r.engine,
              });
              if (v) console.error('[harness]', v);
            } catch {
              /* a conferência é só diagnóstico de dev: nunca derruba a tradução */
            }
          }
          return r;
        }),

      /**
       * DIAGNÓSTICO: roda cada motor da cadeia isoladamente e diz o que cada um respondeu — com o
       * estado do disjuntor. Existe porque "não traduz" na máquina do usuário não tinha como ser
       * observado (2026-08-26). Exposto em `window.__babelMt.diagnosticar(texto, de, para)`.
       */
      diagnosticar: async (text: string, src: string, tgt: string): Promise<Array<Record<string, unknown>>> => {
        const linhas: Array<Record<string, unknown>> = [];
        for (const b of core.getProfile().bindings.mt ?? []) {
          const t0 = Date.now();
          try {
            const a = resolverMt(b);
            const breaker = breakers.get(b.adapterId);
            const suporta = a.supports(src, tgt);
            if (!suporta) {
              linhas.push({ id: b.adapterId, suporta, disjuntorAberto: breaker.isOpen });
              continue;
            }
            const r = await a.translate(text, src, tgt);
            const veredicto = validarTraducao(r.text, tgt, src, null, text);
            linhas.push({
              id: b.adapterId,
              suporta,
              disjuntorAberto: breaker.isOpen,
              texto: r.text,
              aproximada: r.approximate === true,
              veredicto,
              ms: Date.now() - t0,
            });
          } catch (e) {
            linhas.push({ id: b.adapterId, erro: String((e as Error)?.message ?? e), ms: Date.now() - t0 });
          }
        }
        return linhas;
      },

      /**
       * Avisa quando um tradutor LOCAL fica pronto (depois de fechar o disjuntor dele). A captura usa
       * para retraduzir as falas que ficaram sem tradução enquanto o modelo carregava.
       */
      aoFicarPronto: (fn: () => void): (() => void) => {
        prontidao.add(fn);
        // Pendura o vigia nos adaptadores locais já agora: o 1º `ready` pode vir de um aquecimento.
        for (const b of core.getProfile().bindings.mt ?? []) {
          try {
            resolverMt(b);
          } catch {
            /* próximo binding */
          }
        }
        return () => {
          prontidao.delete(fn);
        };
      },

      /** Avisa quando um tradutor LOCAL não carrega neste aparelho (WASM, memória): não vai ficar pronto. */
      aoFalharCarga: (fn: () => void): (() => void) => {
        falhasDeCarga.add(fn);
        for (const b of core.getProfile().bindings.mt ?? []) {
          try {
            resolverMt(b);
          } catch {
            /* próximo binding */
          }
        }
        return () => {
          falhasDeCarga.delete(fn);
        };
      },

      /** Libera os tradutores locais (encerra os workers do opus-mt). Ver `stt.liberarModelo`. */
      liberarModelos: (): void => {
        for (const b of core.getProfile().bindings.mt ?? []) {
          try {
            const a = resolverMt(b) as { liberar?: () => void };
            if (typeof a.liberar === 'function') a.liberar();
          } catch {
            /* próximo binding */
          }
        }
      },

      /**
       * PREPARA O TRADUTOR NATIVO (Translator API) no CLIQUE em "Iniciar" — ver
       * `ChromeTranslatorMt.preparar`. A promessa de cada par fica guardada: `warmup`/`preload`
       * esperam por ela e pulam o opus-mt (113 MB) quando o nativo respondeu `available`.
       */
      /* `onProgress`/`aoFalhar` recebem o PAR (`en|pt`): a tela junta os pares que baixam numa
         barra só ("Tradutor do navegador"). Só falam quando há download (ver `preparar`). */
      prepararNativo: (
        pairs: Array<[string, string]>,
        onProgress?: (p: number, par: string) => void,
        aoFalhar?: (par: string) => void,
      ): Promise<void> => {
        const nativo = tradutorNativo();
        if (!nativo) return Promise.resolve();
        return Promise.all(
          pairs.map(([src, tgt]) => {
            const key = chaveDoPar(src, tgt);
            let prep = preparacoesNativas.get(key);
            if (!prep) {
              prep = nativo
                .preparar(src, tgt, onProgress && ((p) => onProgress(p, key)), aoFalhar && (() => aoFalhar(key)))
                .catch(() => null);
              preparacoesNativas.set(key, prep);
            }
            return prep;
          }),
        ).then(() => undefined);
      },

      /** Aquece os adapters de MT locais (ex.: opus-mt) para as direções esperadas, em background. */
      warmup: (pairs: Array<[string, string]>): void => {
        for (const [src, tgt] of pairs) {
          // Tradutor nativo que atende o par: o opus-mt não baixa (nem ocupa memória) à toa.
          const aquecer = (atende: boolean): void => {
            if (atende || nativoPronto(src, tgt)) return;
            for (const b of core.getProfile().bindings.mt ?? []) {
              try {
                const a = resolverMt(b);
                if (a.preload && localAtende(b, a, src, tgt)) a.preload(src, tgt);
              } catch {
                /* próximo binding */
              }
            }
          };
          const resposta = nativoAtende(src, tgt);
          if (resposta) void resposta.then(aquecer, () => aquecer(false));
          else aquecer(false);
        }
      },

      /**
       * Pré-carrega o MT local de UMA direção reportando progresso (0..1) — para a UI de
       * preparação (onboarding/captura) mostrar a barra do TRADUTOR ao lado da do Whisper.
       * Resolve quando o modelo fica pronto (ou rejeita se nenhum adapter local cobre o par).
       */
      preload: (
        src: string,
        tgt: string,
        onProgress?: (p: number, label?: string, bytes?: { loaded: number; total: number }) => void,
      ): Promise<void> => {
        // O nativo responde ANTES: com o par no disco, o opus-mt nem abre o worker (ver `nativoAtende`).
        const resposta = nativoAtende(src, tgt);
        if (!resposta) return preloadLocal(src, tgt, onProgress);
        return resposta.then(
          (atende) => (atende ? undefined : preloadLocal(src, tgt, onProgress)),
          () => preloadLocal(src, tgt, onProgress),
        );
      },
    },

    llm: {
      chat: (system: string, messages: ChatMessage[], opts?: LlmOptions): Promise<ChatResult> =>
        core.run('llm', (b) => resolveLlm(b).chat(system, messages, opts), { isCloud, exigeConsentimento }),

      chatStream: (
        system: string,
        messages: ChatMessage[],
        onDelta: (delta: string) => void,
        opts?: LlmOptions,
      ): Promise<ChatResult> =>
        core.run('llm', (b) => resolveLlm(b).chatStream(system, messages, onDelta, opts), {
          isCloud,
          exigeConsentimento,
        }),
    },

    stt: {
      /* Ao vivo também respeita o consentimento: a Web Speech (modo nuvem) manda o áudio ao Google.
         O modo LOCAL dela (`processLocally`) é escolhido pela captura (`motorDoMicrofone.ts`), que
         instancia o adaptador direto — este caminho genérico não sabe o modo e falha fechado. */
      isAvailable(): boolean {
        return (core.getProfile().bindings.stt ?? []).some((b) => {
          if (exigeConsentimento(b) && !consentiu()) return false;
          try {
            const a = resolveStt(b);
            return a.supportsLiveMic && a.isAvailable();
          } catch {
            return false;
          }
        });
      },
      startLive(lang: string, cb: SttCallbacks): SttSession {
        for (const b of core.getProfile().bindings.stt ?? []) {
          if (exigeConsentimento(b) && !consentiu()) continue;
          try {
            const adapter = resolveStt(b);
            if (adapter.supportsLiveMic && adapter.isAvailable() && adapter.startLive) {
              return adapter.startLive(lang, cb);
            }
          } catch {
            /* tenta o próximo binding */
          }
        }
        throw new Error('nenhum adapter de STT ao vivo disponível neste perfil/navegador');
      },

      /** Há algum adapter capaz de transcrever áudio já capturado (sistema/aba)? */
      hasBlobStt(): boolean {
        return (core.getProfile().bindings.stt ?? []).some((b) => {
          try {
            const a = resolveStt(b);
            return a.supportsBlob && a.isAvailable();
          } catch {
            return false;
          }
        });
      },

      /** Pré-carrega o modelo do 1º STT de blob disponível (ex.: Whisper WebGPU), com progresso. */
      preloadModel(
        onProgress?: (p: number, label?: string, bytes?: { loaded: number; total: number }) => void,
        opts?: { aoDegradar?: (aviso: AvisoDeDegradacaoDoStt) => void },
      ): Promise<void> {
        const carregar = (): Promise<void> => {
          const doPerfil = (): Promise<void> => {
            for (const b of core.getProfile().bindings.stt ?? []) {
              try {
                const a = resolveStt(b);
                if (a.supportsBlob && a.isAvailable() && a.preload) return a.preload(onProgress, opts);
              } catch {
                /* próximo binding */
              }
            }
            return Promise.resolve();
          };
          if (!parakeet.ativo) return doPerfil();
          /* A rota escolheu o Parakeet: é ele que carrega. Se não carregar (rede, integridade, o WASM
             ou a memória), a preparação NÃO falha: o Parakeet sai da cadeia até a próxima rota e o
             Whisper de reserva carrega no lugar, com a mesma barra. */
          return obterParakeet()
            .then((a) => {
              if (!a.isAvailable() || !a.preload) throw new Error('Parakeet indisponível neste aparelho');
              return a.preload(onProgress, opts);
            })
            .catch((e: unknown) => {
              // Trocado de rota no meio da carga (o worker foi encerrado de propósito): nada a reportar.
              if (!parakeet.ativo) return doPerfil();
              console.warn('[stt] Parakeet não carregou; seguindo com o Whisper local:', String(e));
              capMetrics.fallback(`stt:${ADAPTADOR_DO_PARAKEET}`);
              usarParakeet(false);
              onProgress?.(0, 'Trocando para o modelo de reserva (Whisper)…');
              return doPerfil();
            });
        };
        /* A carga do STT na linha do tempo (`marcasDeDesempenho.ts`): a bancada a compara com a do tradutor. */
        marcar('stt:carga:inicio');
        return carregar().then(
          () => marcar('stt:carga:fim', { ok: true }),
          (e: unknown) => {
            marcar('stt:carga:fim', { ok: false });
            throw e;
          },
        );
      },

      /**
       * Transcreve um enunciado PCM (do VAD) — despacho DIRETO no 1º adapter de blob
       * disponível (hoje o Whisper local), SEM passar pela cadeia genérica. Motivo: a cadeia
       * tentava o `web-speech` primeiro (que não faz PCM) a cada trecho, abrindo o circuit
       * breaker e REORDENANDO os finais concorrentes. O despacho direto é sequencial e sem
       * ruído — crítico para a latência em áudio contínuo. Consentimento de nuvem respeitado.
       */
      /**
       * ROTEADOR DE QUALIDADE (sttRouter): quando a rota manda "nuvem primeiro" (conteúdo
       * não-EN com Groq disponível), reordenamos os bindings para o groq-whisper vir antes
       * do local — a qualidade multilíngue do large-v3-turbo é muito superior ao tiny.
       * O local continua na cadeia como reserva. Perfil Privado/Local nunca liga isto.
       */
      setRoute(route: { preferCloud: boolean; localModel?: string; dtype?: string; device?: 'wasm' | 'webgpu' }): void {
        sttPreferCloudRef.value = route.preferCloud;
        if (route.localModel) {
          // Rota nova (nova preparação): a reserva do Parakeet da rota anterior acaba aqui.
          reservaDoParakeet.geracao++;
          reservaDoParakeet.ligada = false;
          reservaDoParakeet.whisperLiberado = false;
          /* PARAKEET: entra na cadeia antes do Whisper local, que fica de RESERVA com o base (o
             multilíngue que cabe em qualquer computador), sem dtype nem backend forçados. Nada do
             Whisper é carregado aqui: só se o Parakeet falhar. Qualquer outro modelo o tira da cadeia. */
          const comParakeet = ehParakeet(route.localModel);
          usarParakeet(comParakeet);
          const modelo = comParakeet ? WHISPER_MODELS.base : route.localModel;
          const opcoes = comParakeet
            ? {}
            : route.dtype || route.device
              ? { dtype: route.dtype, device: route.device }
              : undefined;
          for (const b of core.getProfile().bindings.stt ?? []) {
            try {
              const a = resolveStt(b);
              if (a.supportsBlob && typeof (a as any).setModel === 'function') (a as any).setModel(modelo, opcoes);
            } catch {
              /* próximo binding */
            }
          }
        }
      },

      /** O Parakeet está na cadeia agora? (Sai sozinho se não carregar, ou se o regulador descer a um Whisper.) */
      parakeetAtivo(): boolean {
        return parakeet.ativo;
      },

      /**
       * O PARAKEET DE RESERVA da nuvem (Fase B, item 5; rodadas de correção 1 e 2).
       *
       * LIGAR acontece DENTRO do aviso de pausa, antes de a nuvem lançar: a cadeia de `transcribePcm` já
       * montada leva a fala da pausa ao Whisper, e há falas em voo nele (a captura dupla). Então o Whisper
       * segue QUENTE atendendo; o Parakeet carrega em segundo plano; quando ele fica pronto, entra na
       * cadeia (as falas NOVAS vão a ele); e só quando o Whisper está ocioso (fila vazia) ele é liberado —
       * uma vez, sem nunca recarregar enquanto o Parakeet atende. O Parakeet (~2 GB), o Whisper e o
       * tradutor juntos não cabem (`memoriaDosModelos.ts`), por isso o Whisper sai. O modelo do Whisper
       * NÃO é tocado (o regulador pode tê-lo descido). Se o Parakeet não carregar, nada mudou.
       *
       * DESLIGAR: o Parakeet sai (o worker é encerrado) e o Whisper recarrega, com o modelo que tinha —
       * só se a reserva estava ligada (um ouvinte atrasado depois da saída da captura não recarrega nada).
       * `liberarModelo` (sair da captura) cancela uma ligação em curso.
       */
      async reservaParakeet(ativa: boolean): Promise<void> {
        const whispers = (): SttProvider[] =>
          (core.getProfile().bindings.stt ?? []).flatMap((b) => {
            if (b.adapterId !== 'whisper-local') return [];
            try {
              return [resolveStt(b)];
            } catch {
              return [];
            }
          });
        const geracao = ++reservaDoParakeet.geracao;
        const vale = () => geracao === reservaDoParakeet.geracao;
        if (!ativa) {
          if (!reservaDoParakeet.ligada) return;
          reservaDoParakeet.ligada = false;
          reservaDoParakeet.whisperLiberado = false;
          usarParakeet(false);
          for (const a of whispers()) if (a.isAvailable() && a.preload) await a.preload().catch(() => undefined);
          return;
        }
        reservaDoParakeet.ligada = true;
        try {
          const a = await obterParakeet();
          if (!a.isAvailable() || !a.preload) throw new Error('Parakeet indisponível neste aparelho');
          await a.preload();
        } catch (e) {
          if (!vale()) return;
          reservaDoParakeet.ligada = false;
          console.warn('[stt] Parakeet de reserva não carregou; o Whisper segue de reserva:', String(e));
          capMetrics.fallback(`stt:${ADAPTADOR_DO_PARAKEET}`);
          parakeet.adaptador?.liberar();
          return;
        }
        if (!vale()) {
          if (!parakeet.ativo) parakeet.adaptador?.liberar();
          return;
        }
        usarParakeet(true); // as falas NOVAS vão ao Parakeet; o Whisper termina as que tem
        const ocioso = () => whispers().every((a) => ((a as { queueDepth?: number }).queueDepth ?? 0) === 0);
        while (!ocioso()) {
          await new Promise((r) => setTimeout(r, ESPERA_DO_WHISPER_OCIOSO_MS));
          if (!vale() || !parakeet.ativo) return;
        }
        if (!vale() || !parakeet.ativo) return;
        for (const a of whispers()) (a as { liberar?: () => void }).liberar?.();
        reservaDoParakeet.whisperLiberado = true;
      },

      /**
       * O REGULADOR trocou o modelo local (um degrau abaixo ou de volta — `reguladorDaCaptura.ts`).
       * Sem `opcoes`, só o modelo: a rota (nuvem primeiro?) e o dtype ficam como o roteador deixou.
       * Com `opcoes`, o degrau diz o dtype/backend dele (o tiny só em hybrid na GPU; `trocar-backend`).
       */
      trocarModeloLocal(modelo: string, opcoes?: { dtype?: string; device?: 'wasm' | 'webgpu' }): void {
        // O regulador desceu para um Whisper (o Parakeet sai da cadeia) ou voltou ao Parakeet.
        usarParakeet(ehParakeet(modelo));
        if (ehParakeet(modelo)) return; // o Whisper de reserva fica como está
        for (const b of core.getProfile().bindings.stt ?? []) {
          try {
            const a = resolveStt(b) as SttProvider & {
              setModel?: (m: string, o?: { dtype?: string; device?: 'wasm' | 'webgpu' }) => void;
            };
            if (a.supportsBlob && typeof a.setModel === 'function') a.setModel(modelo, opcoes);
          } catch {
            /* próximo binding */
          }
        }
      },

      /**
       * Libera o modelo local de STT (encerra o worker; a próxima transcrição recarrega do cache).
       * A captura chama ao sair, em aparelho com pouca memória (`perfilDoDispositivo().poucaMemoria`).
       */
      liberarModelo(): void {
        // Sair da captura cancela a reserva do Parakeet (em curso ou ligada): nada recarrega depois.
        reservaDoParakeet.geracao++;
        if (reservaDoParakeet.ligada) parakeet.ativo = false; // a reserva sai da cadeia (a rota local fica)
        reservaDoParakeet.ligada = false;
        reservaDoParakeet.whisperLiberado = false;
        parakeet.adaptador?.liberar();
        for (const b of core.getProfile().bindings.stt ?? []) {
          try {
            const a = resolveStt(b) as { liberar?: () => void };
            if (typeof a.liberar === 'function') a.liberar();
          } catch {
            /* próximo binding */
          }
        }
      },

      /**
       * O decode FINAL vai, neste momento, para a NUVEM? (rota "nuvem primeiro", consentimento
       * dado e um binding `groq-whisper` no perfil.) A captura usa isto para escolher o teto de fala
       * contínua: 12 s na nuvem (cobrança mínima de 10 s por pedido), 6 s no local. É lido a cada
       * quadro do VAD, então retirar o consentimento no meio da sessão volta ao corte curto na hora.
       */
      finalNaNuvem(): boolean {
        return (
          sttPreferCloudRef.value &&
          consentiu() &&
          /* EM PAUSA (recusou, caiu, cota do dia) ela não transcreve nada: quem atende é o aparelho, e valem as regras dele. Sem isto a
             legenda seguia no passo da nuvem (falas de até 12 s, sem o final especulativo) com o modelo local fazendo o trabalho. */
          (core.getProfile().bindings.stt ?? []).some((b) => {
            if (b.adapterId !== 'groq-whisper') return false;
            try {
              return resolveStt(b).isAvailable();
            } catch {
              return false;
            }
          })
        );
      },

      /**
       * PORTA DE QUALIDADE DO STT (harness §5): o final LOCAL pareceu ruim, e ESTE trecho sobe à
       * transcrição de nuvem — só ele, só com consentimento e um `groq-whisper` no perfil. Quem decide
       * se a pessoa tem direito (plano) é o chamador. `null` = não havia nuvem ou ela falhou (fica o local).
       */
      async transcribePcmNaNuvem(
        pcm: Float32Array,
        sampleRate: number,
        opts?: { languageHint?: string; prompt?: string },
      ): Promise<SttFinal | null> {
        if (!consentiu()) return null;
        for (const b of core.getProfile().bindings.stt ?? []) {
          if (b.adapterId !== 'groq-whisper') continue;
          try {
            const a = resolveStt(b);
            if (!a.supportsBlob || !a.transcribePcm || !a.isAvailable()) continue;
            const r = await a.transcribePcm(pcm, sampleRate, opts);
            return { ...r, engine: r.engine ?? b.adapterId };
          } catch {
            capMetrics.fallback('stt:groq-whisper');
          }
        }
        return null;
      },

      async transcribePcm(
        pcm: Float32Array,
        sampleRate: number,
        opts?: {
          languageHint?: string;
          signal?: AbortSignal;
          onUpdate?: (text: string) => void;
          prompt?: string;
          traduzirPara?: string;
          conferirIdioma?: boolean;
        },
      ): Promise<SttFinal> {
        let lastErr: Error | null = null;
        let bindings = [...(core.getProfile().bindings.stt ?? [])];
        if (sttPreferCloudRef.value) {
          // Nuvem (groq-whisper) primeiro; o resto mantém a ordem relativa (reserva local).
          bindings = [
            ...bindings.filter((b) => b.adapterId === 'groq-whisper'),
            ...bindings.filter((b) => b.adapterId !== 'groq-whisper'),
          ];
        }
        /** Tenta um motor; `null` = pulado ou falhou (o próximo assume). Cancelamento sobe. */
        const tentar = async (b: CapabilityBinding): Promise<SttFinal | null> => {
          let a: SttProvider;
          try {
            a = b === BINDING_DO_PARAKEET ? await obterParakeet() : resolveStt(b);
          } catch {
            return null;
          }
          if (!a.supportsBlob || !a.transcribePcm || !a.isAvailable()) return null;
          if (exigeConsentimento(b) && !consentiu()) return null;
          try {
            // AWAIT: se este adapter (ex.: Groq sem chave/erro de rede) REJEITAR, cai para o
            // próximo binding (ex.: Whisper local) em vez de propagar a falha.
            const r = await a.transcribePcm(pcm, sampleRate, opts);
            return { ...r, engine: r.engine ?? b.adapterId };
          } catch (e) {
            // Cancelado por quem pediu (final especulativo cuja fala continuou): não é falha, e o
            // próximo motor da cadeia (a nuvem, que cobra) não deve refazer o trabalho.
            if ((e as Error)?.name === 'AbortError') throw e;
            lastErr = e instanceof Error ? e : new Error(String(e));
            // Telemetria: este motor caiu e o próximo da cadeia (se houver) assume.
            capMetrics.fallback(`stt:${b.adapterId}`);
            return null;
          }
        };
        /* PARAKEET na frente do Whisper local (e atrás da nuvem, se a rota a pôs primeiro). Só com um
           `whisper-local` no perfil: perfil sem transcrição no aparelho não ganha uma por aqui. Decidido
           NA HORA de chegar ao Whisper, não na montagem: uma fala que estava na nuvem quando o Parakeet
           de reserva entrou (e o Whisper foi liberado) cai no Parakeet, e não no Whisper liberado, que
           recarregaria o worker (três modelos juntos). Se o Parakeet também falhar nessa fala, o Whisper
           é o ÚLTIMO recurso (perder a fala é pior que o pico de memória): ele recarrega e volta a contar
           como quente — uma próxima liberação segue a regra da fila vazia (`reservaParakeet`). */
        let parakeetTentado = false;
        for (const b of bindings) {
          if (b.adapterId === 'whisper-local') {
            if (parakeet.ativo && !parakeetTentado) {
              parakeetTentado = true;
              const r = await tentar(BINDING_DO_PARAKEET);
              if (r) return r;
            }
            // Chegou aqui: o Parakeet falhou (ou não estava). O Whisper atende e, se estava liberado, recarrega.
            reservaDoParakeet.whisperLiberado = false;
          }
          const r = await tentar(b);
          if (r) return r;
        }
        throw lastErr ?? new Error('nenhum STT de blob disponível neste perfil');
      },

      /**
       * Transcreve um PARCIAL (best-effort): usa o 1º adapter LOCAL com `transcribeIfIdle`
       * (hoje o Whisper local), que resolve `null` se estiver ocupado — o parcial é
       * DESCARTADO em vez de enfileirar. Despacho direto, sem breaker/consentimento.
       */
      transcribePartial(
        pcm: Float32Array,
        sampleRate: number,
        opts?: {
          languageHint?: string;
          /** O texto do decode em curso (`parciais_vivos`): vai ao Whisper/Moonshine e ao Parakeet. */
          onUpdate?: (text: string) => void;
          /** O Parakeet também faz parcial (`parciais_parakeet` + `parciais_vivos`), só onde já é o motor. */
          parakeet?: boolean;
        },
      ): Promise<SttFinal | null> {
        /* PARCIAL DO PARAKEET: só com o adaptador JÁ carregado e ativo (sem download novo) e num idioma que ele
           atende (pt/es com dica). Ocupado ou sem dica → `null`/Whisper, como antes. */
        if (
          opts?.parakeet &&
          parakeet.ativo &&
          parakeet.adaptador?.transcribeIfIdle &&
          parakeetAceita(opts.languageHint)
        ) {
          return parakeet.adaptador.transcribeIfIdle(pcm, sampleRate, { languageHint: opts.languageHint });
        }
        for (const b of core.getProfile().bindings.stt ?? []) {
          try {
            const a = resolveStt(b);
            if (a.supportsBlob && a.isAvailable() && a.transcribeIfIdle) {
              return a.transcribeIfIdle(pcm, sampleRate, opts);
            }
          } catch {
            /* próximo binding */
          }
        }
        return Promise.resolve(null);
      },

      /** Profundidade da fila de decode do 1º STT de blob (para métrica de saturação). */
      pendingCount(): number {
        if (parakeet.ativo && parakeet.adaptador) return parakeet.adaptador.queueDepth ?? 0;
        for (const b of core.getProfile().bindings.stt ?? []) {
          try {
            const a = resolveStt(b);
            if (a.supportsBlob && typeof a.queueDepth === 'number') return a.queueDepth;
          } catch {
            /* próximo binding */
          }
        }
        return 0;
      },
    },
  };
}

/**
 * O tradutor LOCAL da pré-tradução de legendas (openspec `pre-traducao-de-legendas`): o mesmo composto da captura (um só
 * por sessão, sem baixar um segundo modelo), visto pelo adaptador que só aceita motor local e nunca chega à nuvem.
 */
export function tradutorLocalDaPreTraducaoDeLegendas(de: string, para: string): TradutorDaPreTraducao {
  return tradutorLocalDaPreTraducao(tradutorLocalCompartilhado(), de, para);
}

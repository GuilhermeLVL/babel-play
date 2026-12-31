import { ChamadaCancelada, ehCancelamento, ehMotorCarregando, MotorAindaCarregando } from '@core';

import type { MtOptions, MtResult, TranslationProvider } from '../capabilities';
import { iniciarFasesDeCarga, marcar } from '../marcasDeDesempenho';
import { gravarManifesto, MENSAGEM_DO_MANIFESTO } from '../modelManifest';
import {
  bergamotOferecido,
  idDoBergamot,
  lembrarFalhaDoBergamot,
  type ParDoBergamot,
  parDoBergamot,
  parDoId,
  parDoPivo,
  planoDaPagina,
} from './bergamotModelo';
import type { MensagemDoWorker, MensagemParaOWorker, MotivoDaFalha } from './bergamotWorker';
import type { OpusMtLocal } from './opusMtLocal';

type AoProgresso = (p: number, label?: string, bytes?: { loaded: number; total: number }) => void;

/**
 * O progresso de um par que passa pelo inglês, com duas pernas carregando ao mesmo tempo: a barra mostra a média, e o
 * "pronto" (1) só sai quando AS DUAS chegam a 1. Uma perna pronta não solta quem espera o par (`gateway.mt.preload`).
 */
function progressoDeDuasPernas(fn: AoProgresso): [AoProgresso, AoProgresso] {
  const feito = [0, 0];
  const perna =
    (i: 0 | 1): AoProgresso =>
    (p, label, bytes) => {
      feito[i] = p;
      if (feito[0] >= 1 && feito[1] >= 1) fn(1, label, bytes);
      else fn(Math.min((feito[0] + feito[1]) / 2, 0.99), label, bytes);
    };
  return [perna(0), perna(1)];
}

/**
 * Tradução LOCAL pt→en com o BERGAMOT (o motor do Firefox Translations, WASM num Web Worker) —
 * o mesmo contrato do `OpusMtLocal`: carga em segundo plano com barra, `MotorAindaCarregando`
 * enquanto não fica pronto (um PULO, não uma falha do disjuntor), parcial que nunca dispara
 * download, `aoFicarPronto`/`aoFalharCarga` e `liberar()` que devolve o heap ao sistema.
 *
 * Só atende o que `bergamotOferecido` diz (pt→en, modelo no build, navegador capaz, sem falha
 * lembrada). Qualquer falha tira o Bergamot desta sessão (`falhou`) — e o `TradutorLocalComBergamot`
 * logo abaixo cai no opus-mt sem a pessoa perceber. Falha do MOTOR (WASM que não abre, modelo que
 * não monta) fica lembrada no aparelho para a próxima captura não baixar 26 MB e falhar de novo.
 */
export class BergamotLocal implements TranslationProvider {
  readonly id = 'bergamot-local';
  readonly runtime = 'browser' as const;
  readonly cost = 'free' as const;
  readonly label = 'Bergamot local (on-device)';

  /** UM worker por par: o motor guarda um modelo só (o heap do WASM, ~550 MB, vai junto com ele). */
  private workers = new Map<ParDoBergamot, Worker>();
  private pendentes = new Map<
    string,
    { par: ParDoBergamot; resolve: (t: string[]) => void; reject: (e: Error) => void }
  >();
  private prontos = new Set<ParDoBergamot>();
  private emCarga = new Set<ParDoBergamot>();
  /** As fases da carga de cada modelo em andamento (`frasy:modelo:*`): o worker avisa cada uma com `fase`. */
  private fases = new Map<string, ReturnType<typeof iniciarFasesDeCarga>>();
  /** Pares que falharam NESTA sessão (qualquer motivo): daqui em diante vão ao opus-mt. */
  private falhouNoPar = new Set<ParDoBergamot>();
  /** O MOTOR falhou nesta sessão (WASM que não abre): vale para todos os pares. */
  private falhou = false;
  private onProgress: AoProgresso | null = null;
  private prontidao = new Set<(modelo: string) => void>();
  private falhasDeCarga = new Set<(modelo: string, motivo: MotivoDaFalha) => void>();

  supports(src: string | null, tgt: string): boolean {
    const par = parDoBergamot(src, tgt);
    return !this.falhou && !!par && !this.falhouNoPar.has(par) && bergamotOferecido(src, tgt);
  }

  aoFicarPronto(fn: (modelo: string) => void): () => void {
    this.prontidao.add(fn);
    return () => this.prontidao.delete(fn);
  }

  aoFalharCarga(fn: (modelo: string, motivo: MotivoDaFalha) => void): () => void {
    this.falhasDeCarga.add(fn);
    return () => this.falhasDeCarga.delete(fn);
  }

  /**
   * Solta o modelo e encerra o worker: o heap do WASM só volta ao sistema com o `terminate()` (o
   * `descartar` antes é cortesia — o `delete()` do embind roda se o worker ainda escutar). A próxima
   * tradução recria o worker e recarrega do Cache Storage, sem rede.
   */
  liberar(): void {
    /* CANCELAMENTO, não falha: a tradução que estava em voo quando a captura soltou os modelos não
       interessa mais — e uma falha faria o composto cair no opus-mt, que começaria a baixar 113 MB
       justo quando a memória está sendo devolvida. */
    for (const par of [...this.workers.keys()]) this.encerrar(par, new ChamadaCancelada('tradutor local liberado'));
  }

  /** Encerra o worker de UM par e rejeita o que ele tinha em voo. */
  private encerrar(par: ParDoBergamot, motivo: Error): void {
    const w = this.workers.get(par);
    this.workers.delete(par);
    try {
      w?.postMessage({ type: 'descartar' } satisfies MensagemParaOWorker);
      w?.terminate();
    } catch {
      /* já morto */
    }
    this.prontos.delete(par);
    this.emCarga.delete(par);
    for (const [id, p] of this.pendentes) {
      if (p.par !== par) continue;
      p.reject(motivo);
      this.pendentes.delete(id);
    }
  }

  /** A carga não deu: o Bergamot sai desta sessão, e quem espera é avisado (o composto cai no opus-mt). */
  private falhar(modelo: string, motivo: MotivoDaFalha, mensagem: string): void {
    const par = parDoId(modelo) ?? 'pt-en';
    this.fases.delete(modelo);
    this.falhouNoPar.add(par);
    // Só o MOTOR (WASM que não abre) tira todos os pares; um modelo que não monta ou não baixa tira só o seu.
    if (motivo === 'motor') {
      this.falhou = true;
      lembrarFalhaDoBergamot(mensagem);
    }
    console.warn(`[bergamot] ${modelo} indisponível (${motivo}): ${mensagem} — o opus-mt assume o par`);
    this.encerrar(par, new Error(`Bergamot indisponível (${motivo})`));
    for (const fn of this.falhasDeCarga) {
      try {
        fn(modelo, motivo);
      } catch {
        /* ouvinte com defeito não impede o resto */
      }
    }
  }

  private ensureWorker(par: ParDoBergamot): Worker {
    const existente = this.workers.get(par);
    if (existente) return existente;
    const w = new Worker(new URL('./bergamotWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (ev: MessageEvent) => {
      const m = ev.data as MensagemDoWorker | { type: typeof MENSAGEM_DO_MANIFESTO; manifesto: never };
      // O Worker não tem localStorage: o manifesto do download é gravado aqui, na janela.
      if (m.type === MENSAGEM_DO_MANIFESTO) {
        gravarManifesto(m.manifesto);
        return;
      }
      switch (m.type) {
        case 'progress':
          /* O download chega a 100% ANTES de o WASM montar o modelo e aquecer — e o `preload` do
             gateway resolve no primeiro `p >= 1` (a captura acharia o tradutor pronto e as falas
             dariam "sem rota"; achado na prova real no Chromium). Só o `ready` diz 1. */
          this.onProgress?.(
            Math.min(m.progress, 0.99),
            m.label,
            m.total > 0 ? { loaded: m.loaded, total: m.total } : undefined,
          );
          return;
        case 'fase':
          this.fases.get(m.model)?.para(m.fase);
          return;
        case 'ready': {
          marcar('mt:pronto', { modelo: m.model });
          this.fases.get(m.model)?.fim();
          this.fases.delete(m.model);
          const par = parDoId(m.model);
          if (par) {
            this.prontos.add(par);
            this.emCarga.delete(par);
          }
          // Antes do progresso: o disjuntor fecha ANTES de a captura pedir as retraduções.
          for (const fn of this.prontidao) {
            try {
              fn(m.model);
            } catch {
              /* ouvinte com defeito não impede o resto */
            }
          }
          this.onProgress?.(1, 'Tradutor pronto');
          return;
        }
        case 'loadError':
          this.falhar(m.model, m.motivo, m.message);
          return;
        case 'descartado':
          return;
        default: {
          const p = this.pendentes.get(m.id);
          if (!p) return;
          this.pendentes.delete(m.id);
          if (m.type === 'result') p.resolve(m.textos);
          else if (m.type === 'cancelado')
            p.reject(new ChamadaCancelada('tradução de parcial substituída pela do final'));
          else {
            /* Erro do MOTOR numa frase: o WASM pode ter abortado (o heap não é confiável depois
               disso). O Bergamot sai da sessão e esta frase já vai ao opus-mt (o composto). */
            p.reject(new Error(m.message || 'Bergamot: erro na tradução'));
            this.falhar(idDoBergamot(p.par), 'motor', m.message || 'erro na tradução');
          }
        }
      }
    };
    w.onerror = (ev: ErrorEvent) => {
      // O script do worker não abriu (deploy incompleto, rede): não é "este navegador não roda".
      this.falhar(idDoBergamot(par), 'rede', ev.message || 'worker quebrou');
    };
    this.workers.set(par, w);
    return w;
  }

  private pedirCarga(par: ParDoBergamot): void {
    if (this.prontos.has(par) || this.emCarga.has(par)) return;
    this.emCarga.add(par);
    marcar('mt:carga:inicio', { modelo: idDoBergamot(par) });
    this.fases.set(idDoBergamot(par), iniciarFasesDeCarga(idDoBergamot(par)));
    this.ensureWorker(par).postMessage({ type: 'carregar', plano: planoDaPagina(par) } satisfies MensagemParaOWorker);
  }

  preload(src: string, tgt: string, onProgress?: AoProgresso): void {
    if (onProgress) this.onProgress = onProgress;
    const par = parDoBergamot(src, tgt);
    if (!par || !this.supports(src, tgt)) return;
    if (this.prontos.has(par)) {
      onProgress?.(1, 'Tradutor pronto');
      return;
    }
    this.pedirCarga(par);
  }

  async translate(text: string, src: string | null, tgt: string, opts?: MtOptions): Promise<MtResult> {
    const par = parDoBergamot(src, tgt);
    if (!par) throw new Error(`Bergamot não cobre ${src}->${tgt}`);
    if (!this.supports(src, tgt)) throw new Error('Bergamot indisponível neste aparelho (fallback)');
    /* PARCIAL NÃO BAIXA MODELO — a mesma regra do opus-mt: o texto que o próximo refinamento joga
       fora não abre worker nem puxa 26 MB. */
    if (opts?.parcial && !this.prontos.has(par))
      throw new MotorAindaCarregando(this.id, 'Bergamot não carregado: parcial fica sem tradução local');
    if (!this.prontos.has(par)) {
      this.pedirCarga(par);
      throw new MotorAindaCarregando(this.id, 'Bergamot ainda carregando');
    }
    const id = Math.random().toString(36).slice(2);
    const worker = this.ensureWorker(par);
    const [traduzido] = await new Promise<string[]>((resolve, reject) => {
      this.pendentes.set(id, { par, resolve, reject });
      worker.postMessage({
        type: 'traduzir',
        id,
        textos: [text],
        prioridade: opts?.parcial ? 'parcial' : 'final',
      } satisfies MensagemParaOWorker);
    });
    if (!traduzido) throw new Error('Bergamot devolveu vazio');
    return { text: traduzido, detectedSourceLang: src ?? undefined, engine: this.id };
  }
}

/**
 * O TRADUTOR LOCAL do perfil (binding `opus-mt-local`): Bergamot no pt→en e no `X→en` dos idiomas do CDN (e como
 * primeira perna de `X→alvo` pelo inglês), opus-mt no resto — e o opus-mt de RESERVA de tudo isso.
 *
 * POR QUE UM COMPOSTO, e não um binding a mais na cadeia. Com os dois lado a lado na cascata do
 * gateway, o `MotorAindaCarregando` do Bergamot (baixando) passaria a vez ao opus-mt, que dispararia
 * os 113 MB dele no mesmo instante — o download que o Bergamot existe para evitar. E o `warmup`, o
 * `preload` e o "tradutor local não carregou" do gateway contam com UM motor local por par. Aqui a
 * escolha é por par e a queda é interna: quem está fora (gateway, captura, perfis salvos) continua
 * vendo o `opus-mt-local` de sempre.
 *
 *   - pt→en com o Bergamot oferecido → Bergamot. Carregando: pula (o opus-mt NÃO baixa junto).
 *   - a carga do Bergamot falhou (sem modelo, WASM, integridade) → a carga do opus-mt começa na
 *     hora, com a mesma barra; a pessoa vê "baixando" continuar, não um erro;
 *   - erro numa tradução → esta frase já vai ao opus-mt (que pula se ainda não carregou: a fala
 *     fica "a caminho" e é retraduzida no `aoFicarPronto` dele);
 *   - en→pt e o resto → opus-mt, como antes (o Bergamot escreve português europeu).
 */
export class TradutorLocalComBergamot implements TranslationProvider {
  readonly id = 'opus-mt-local';
  readonly runtime = 'browser' as const;
  readonly cost = 'free' as const;
  readonly label = 'tradutor local (Bergamot no pt→en, opus-mt no resto)';

  /** A barra de cada par, para a reserva continuar a mesma quando o Bergamot cai. */
  private progressoDoPar = new Map<ParDoBergamot, AoProgresso | undefined>();
  /** O alvo pedido junto com cada par (o pivô `X→en→alvo` pede a reserva do opus-mt para o alvo, não para o inglês). */
  private alvoDoPar = new Map<ParDoBergamot, string>();
  private falhasDeCarga = new Set<(modelo: string) => void>();

  constructor(
    readonly bergamot: BergamotLocal,
    readonly opus: OpusMtLocal,
  ) {
    bergamot.aoFalharCarga((modelo) => this.cairNaReserva(modelo));
    opus.aoFalharCarga((modelo) => this.avisarFalha(modelo));
  }

  private avisarFalha(modelo: string): void {
    for (const fn of this.falhasDeCarga) {
      try {
        fn(modelo);
      } catch {
        /* ouvinte com defeito não impede o resto */
      }
    }
  }

  /** O Bergamot não carregou: o opus-mt do par começa já (e, se nem ele cobre, avisa quem espera). */
  private cairNaReserva(modelo: string): void {
    const par = parDoId(modelo);
    if (!par) return;
    const [src] = par.split('-');
    const tgt = this.alvoDoPar.get(par) ?? 'en';
    if (!this.opus.supports(src, tgt)) {
      this.avisarFalha(modelo);
      return;
    }
    this.opus.preload(src, tgt, this.progressoDoPar.get(par));
  }

  supports(src: string | null, tgt: string): boolean {
    return this.bergamot.supports(src, tgt) || this.opus.supports(src, tgt);
  }

  preload(src: string, tgt: string, onProgress?: AoProgresso): void {
    const par = parDoBergamot(src, tgt);
    if (par && this.bergamot.supports(src, tgt)) {
      this.progressoDoPar.set(par, onProgress);
      this.alvoDoPar.set(par, tgt);
      this.bergamot.preload(src, tgt, onProgress);
      return;
    }
    // X→alvo pelo inglês: a primeira perna é do Bergamot, a segunda (en→alvo) do opus-mt, que já existia.
    const pivo = this.opus.multilingue(src, tgt) ? null : parDoPivo(src, tgt);
    if (pivo && this.bergamot.supports(src, 'en') && this.opus.supports('en', tgt)) {
      const [primeira, segunda] = onProgress ? progressoDeDuasPernas(onProgress) : [undefined, undefined];
      /* A reserva (o Bergamot não carregou) é o pivô INTEIRO do opus-mt, que já junta as duas pernas: ela recebe o
         ouvinte do par, não o da 1ª perna (senão a 2ª nunca chegaria a 1 e a barra pararia em 99%). */
      this.progressoDoPar.set(pivo, onProgress);
      this.alvoDoPar.set(pivo, tgt);
      this.bergamot.preload(src, 'en', primeira);
      if (segunda) this.opus.preload('en', tgt, segunda);
      else this.opus.preload('en', tgt);
      return;
    }
    // Os mesmos argumentos que o gateway passou (sem um `undefined` a mais): o opus-mt é o de sempre.
    if (onProgress) this.opus.preload(src, tgt, onProgress);
    else this.opus.preload(src, tgt);
  }

  async translate(text: string, src: string | null, tgt: string, opts?: MtOptions): Promise<MtResult> {
    if (!this.bergamot.supports(src, tgt)) {
      if (
        src &&
        !this.opus.multilingue(src, tgt) &&
        parDoPivo(src, tgt) &&
        this.bergamot.supports(src, 'en') &&
        this.opus.supports('en', tgt)
      )
        return this.traduzirPeloPivo(text, src, tgt, opts);
      return this.opus.translate(text, src, tgt, opts);
    }
    try {
      return await this.bergamot.translate(text, src, tgt, opts);
    } catch (e) {
      // Carregando ou atropelado pelo final: não é falha, e o opus-mt não pode começar a baixar por isso.
      if (ehMotorCarregando(e) || ehCancelamento(e)) throw e;
      return this.opus.translate(text, src, tgt, opts);
    }
  }

  /**
   * `X → inglês` no Bergamot e `inglês → alvo` no opus-mt. Enquanto a primeira perna carrega, a segunda já vai
   * baixando (um parcial não dispara download). Erro do Bergamot na frase: ela inteira passa ao pivô do opus-mt.
   */
  private async traduzirPeloPivo(text: string, src: string, tgt: string, opts?: MtOptions): Promise<MtResult> {
    let meio: MtResult;
    try {
      meio = await this.bergamot.translate(text, src, 'en', opts);
    } catch (e) {
      if (ehMotorCarregando(e)) {
        if (!opts?.parcial) this.opus.preload('en', tgt);
        throw e;
      }
      if (ehCancelamento(e)) throw e;
      return this.opus.translate(text, src, tgt, opts);
    }
    const fim = await this.opus.translate(meio.text, 'en', tgt, opts);
    return { text: fim.text, detectedSourceLang: src, engine: this.id };
  }

  aoFicarPronto(fn: (modelo: string) => void): () => void {
    const a = this.bergamot.aoFicarPronto(fn);
    const b = this.opus.aoFicarPronto(fn);
    return () => {
      a();
      b();
    };
  }

  /** Só o que NÃO vai ter reserva: a falha do Bergamot já virou a carga do opus-mt. */
  aoFalharCarga(fn: (modelo: string) => void): () => void {
    this.falhasDeCarga.add(fn);
    return () => this.falhasDeCarga.delete(fn);
  }

  liberar(): void {
    this.bergamot.liberar();
    this.opus.liberar();
  }
}

/**
 * O BINDING `bergamot-local` dos perfis (antes do `opus-mt-local`, openspec `traducao-local-por-direcao`, D5): a visão do
 * MESMO `BergamotLocal` e do MESMO composto, com o nome próprio para o disjuntor, a telemetria e o painel. Só atende o
 * que o Bergamot atende direto (`supports` falso fora disso, em especial com a flag desligada: só o pt→en embutido); o
 * pivô e a reserva ficam com o composto, que vem logo depois na cadeia. O `preload` passa pelo composto, que lembra a
 * barra do par para a reserva continuar a mesma quando o Bergamot cair. Não cria um segundo opus-mt.
 */
export class BergamotNoPerfil implements TranslationProvider {
  readonly id = 'bergamot-local';
  readonly runtime = 'browser' as const;
  readonly cost = 'free' as const;
  readonly label = 'Bergamot local (on-device)';

  constructor(private readonly composto: TradutorLocalComBergamot) {}

  supports(src: string | null, tgt: string): boolean {
    return this.composto.bergamot.supports(src, tgt);
  }

  preload(src: string, tgt: string, onProgress?: AoProgresso): void {
    if (onProgress) this.composto.preload(src, tgt, onProgress);
    else this.composto.preload(src, tgt);
  }

  translate(text: string, src: string | null, tgt: string, opts?: MtOptions): Promise<MtResult> {
    return this.composto.bergamot.translate(text, src, tgt, opts);
  }

  /** Só o disjuntor deste binding usa o aviso; quem espera a retradução é avisado pelo composto (sem avisar duas vezes). */
  aoFicarPronto(fn: (modelo: string) => void): () => void {
    return this.composto.bergamot.aoFicarPronto(fn);
  }

  liberar(): void {
    this.composto.liberar();
  }
}

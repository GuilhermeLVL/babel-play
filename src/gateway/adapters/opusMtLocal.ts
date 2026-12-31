import { ChamadaCancelada, MotorAindaCarregando } from '@core';

import { FLAG_TRADUTOR_MULTILINGUE } from '../../core/planos';
import { MODELO_MULTILINGUE, parMultilingue } from '../../core/traducao/multilingue';
import { modeloParaOIngles, passaPeloIngles } from '../../core/traducao/viaIngles';
import { distribuirThreads } from '../../lib/dispositivo/orcamentoDeThreads';
import { perfilDoDispositivo } from '../../lib/dispositivo/perfil';
import { flagLigada } from '../../lib/flagsCache';
import type { MtOptions, MtResult, TranslationProvider } from '../capabilities';
import { iniciarFasesDeCarga, marcar } from '../marcasDeDesempenho';
import { gravarManifesto, MENSAGEM_DO_MANIFESTO } from '../modelManifest';

/**
 * Tradução LOCAL on-device (opus-mt via Transformers.js num Web Worker WASM). Sem rede, sem
 * chave, funciona offline. Cobre PT/ES/FR/IT/… ↔ EN. Roda em WASM para não disputar a GPU
 * com o Whisper.
 *
 * NÃO-BLOQUEANTE: o modelo (~113MB) carrega em BACKGROUND. Enquanto não estiver pronto, cada
 * `translate` falha rápido (o gateway cai para o próximo adapter — Chrome Translator/MyMemory),
 * em vez de segurar a tradução esperando o download. Quando fica pronto, passa a atender.
 *
 * O "falha rápido" é `MotorAindaCarregando`, um PULO: não conta no disjuntor (Quest emulado,
 * 2026-09-28 — contado como falha, abria o disjuntor por 30 s e a primeira tradução real chegava
 * aos 54,6 s com o modelo pronto aos 29,3 s). Quando o modelo fica pronto, `aoFicarPronto` avisa
 * o gateway (fecha o disjuntor) e a captura (retraduz o que ficou sem tradução).
 */
export class OpusMtLocal implements TranslationProvider {
  readonly id = 'opus-mt-local';
  readonly runtime = 'browser' as const;
  readonly cost = 'free' as const;
  readonly label = 'opus-mt local (on-device)';

  private worker: Worker | null = null;
  private pending = new Map<string, { resolve: (t: string) => void; reject: (e: Error) => void }>();
  private ready = new Set<string>(); // modelos carregados e prontos
  private loading = new Set<string>(); // modelos com preload em andamento
  /** As fases da carga de cada modelo em andamento (`frasy:modelo:*`): o worker avisa cada uma com `fase`. */
  private fases = new Map<string, ReturnType<typeof iniciarFasesDeCarga>>();
  private failed = new Set<string>(); // modelos que falharam o carregamento nesta máquina (não re-tenta)
  private onProgress: ((p: number, label?: string, bytes?: { loaded: number; total: number }) => void) | null = null;
  private prontidao = new Set<(modelo: string) => void>();
  private falhasDeCarga = new Set<(modelo: string) => void>();
  /**
   * A parte do tradutor no ORÇAMENTO GLOBAL de threads (`orcamentoDeThreads.ts`): 2 com 8 núcleos ou
   * mais, senão 1. Vai em todo `preload`/`translate`; o worker aplica a primeira (antes da 1ª sessão).
   * Sem isto o worker ficava no padrão do ORT, 4 num desktop de 8 núcleos, somadas às do Whisper.
   */
  private threads = 1;

  /** O último par pedido ao multilíngue: quem a reserva atende se ele não abrir. */
  private parDoMultilingue: [string, string] | null = null;

  private readonly ROMANCE = new Set(['pt', 'es', 'fr', 'it', 'ro', 'ca', 'gl']);
  private readonly DEDICADOS = new Set(['es', 'fr', 'it', 'de']);

  /**
   * O par é do tradutor multilíngue (um modelo só, sem passar pelo inglês)? Depende da flag e de ele ter aberto aqui: se não abriu, o par volta ao
   * opus-mt de sempre, sozinho.
   */
  multilingue(src: string, tgt: string): boolean {
    return parMultilingue(src, tgt) && flagLigada(FLAG_TRADUTOR_MULTILINGUE) && !this.failed.has(MODELO_MULTILINGUE);
  }

  private modelFor(src: string, tgt: string): string | null {
    if (this.multilingue(src, tgt)) return MODELO_MULTILINGUE;
    const s = src.toLowerCase().split('-')[0];
    const t = tgt.toLowerCase().split('-')[0];
    if (s === t) return null;
    // Espelho de `dirConfig` no worker: dedicados para es/fr/it/de, ROMANCE para o resto.
    if (s === 'en' && this.DEDICADOS.has(t)) return `Xenova/opus-mt-en-${t}`;
    if (this.DEDICADOS.has(s) && t === 'en') return `Xenova/opus-mt-${s}-en`;
    if (s === 'en' && t === 'pt') return 'Xenova/opus-mt-en-ROMANCE'; // só pt tem o ID do token (ver worker)
    if (this.ROMANCE.has(s) && t === 'en') return 'Xenova/opus-mt-ROMANCE-en';
    // Idiomas sem modelo direto → inglês (zh, ja, ko, ru…): `core/traducao/viaIngles.ts`.
    if (t === 'en') return modeloParaOIngles(s);
    return null;
  }

  /**
   * PASSA PELO INGLÊS. Não há modelo local de chinês, japonês, coreano, russo… para pt/es/fr/it/de, e o tradutor da
   * web (MyMemory) exige o consentimento de nuvem: sem ele a fala saía transcrita e SEM tradução. O pivô X→en→alvo
   * usa dois modelos (o do idioma e o en→alvo que já existia), como a cascata faz com qualquer par sem modelo direto.
   * Quais idiomas entram, e por quê: `core/traducao/viaIngles.ts`. Desde CEL-01 (17/11/2026) os pares entre idiomas que
   * têm modelo direto até o inglês (es→pt…) também passam por ele: sem nativo e sem nuvem não havia rota nenhuma. A
   * cascata põe este tradutor depois do nativo e da nuvem autorizada, então o pivô só atende quando nada melhor atende.
   */
  private viaIngles(src: string, tgt: string): boolean {
    return (
      !this.multilingue(src, tgt) &&
      passaPeloIngles(src, tgt) &&
      this.modelFor(src, 'en') !== null &&
      this.modelFor('en', tgt) !== null
    );
  }

  /** Os dois modelos de um par que passa pelo inglês (X→en e en→alvo). */
  private pernasViaIngles(src: string, tgt: string): [string, string] {
    return [this.modelFor(src, 'en')!, this.modelFor('en', tgt)!];
  }

  supports(src: string | null, tgt: string): boolean {
    if (!src || !tgt) return false;
    if (this.viaIngles(src, tgt)) return this.pernasViaIngles(src, tgt).every((m) => !this.failed.has(m));
    const model = this.modelFor(src, tgt);
    // Modelo que já falhou o carregamento aqui deixa de ser "suportado" → o gateway o pula
    // e roteia direto para o próximo tradutor (Chrome/Edge Translator), sem re-tentar.
    return model !== null && !this.failed.has(model);
  }

  /** Avisa quando um modelo fica PRONTO. Devolve quem solta o ouvinte. */
  aoFicarPronto(fn: (modelo: string) => void): () => void {
    this.prontidao.add(fn);
    return () => this.prontidao.delete(fn);
  }

  /** Avisa quando um modelo NÃO carrega aqui (vai para `failed`). Devolve quem solta o ouvinte. */
  aoFalharCarga(fn: (modelo: string) => void): () => void {
    this.falhasDeCarga.add(fn);
    return () => this.falhasDeCarga.delete(fn);
  }

  /**
   * Encerra o worker e esquece os modelos carregados: o heap do WASM só volta ao sistema com o
   * `terminate()`. A próxima tradução recria o worker e recarrega do cache. `failed` fica: um modelo
   * que não abre neste navegador continua não abrindo.
   */
  liberar(): void {
    try {
      this.worker?.terminate();
    } catch {
      /* já morto */
    }
    this.worker = null;
    this.ready.clear();
    this.loading.clear();
    this.fases.clear();
    const err = new Error('tradutor local liberado');
    for (const p of this.pending.values()) p.reject(err);
    this.pending.clear();
  }

  private ensureWorker(): void {
    if (this.worker) return;
    const perfil = perfilDoDispositivo();
    this.threads = distribuirThreads({
      nucleos: perfil.sinais.nucleos,
      isolado: perfil.sinais.isolado,
      leve: perfil.leve,
      quest: perfil.tipo === 'quest',
    }).mt;
    this.worker = new Worker(new URL('./mtWorker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (msg: MessageEvent) => {
      const { type, id, text, message, model, progress, label, loaded, total } = msg.data;
      // O Worker não tem localStorage: o manifesto do download é gravado aqui, na janela.
      if (type === MENSAGEM_DO_MANIFESTO) {
        gravarManifesto(msg.data.manifesto);
        return;
      }
      if (type === 'progress') {
        this.onProgress?.(progress, label, typeof total === 'number' && total > 0 ? { loaded, total } : undefined);
        return;
      }
      if (type === 'fase') {
        this.fases.get(model)?.para(msg.data.fase);
        return;
      }
      if (type === 'ready') {
        marcar('mt:pronto', { modelo: model });
        this.fases.get(model)?.fim();
        this.fases.delete(model);
        this.ready.add(model);
        this.loading.delete(model);
        // Antes do progresso: o disjuntor fecha ANTES de a captura pedir as retraduções.
        for (const fn of this.prontidao) {
          try {
            fn(model);
          } catch {
            /* ouvinte com defeito não impede o resto */
          }
        }
        this.onProgress?.(1, 'Tradutor pronto');
        return;
      }
      if (type === 'loadError') {
        // O modelo não carrega neste ambiente (ex.: ORT não cria a sessão ONNX). Marca como
        // falho para PARAR de re-tentar a cada tradução — o gateway usa o próximo adapter.
        this.loading.delete(model);
        this.fases.delete(model);
        this.failed.add(model);
        /* O multilíngue não abriu: o opus-mt do mesmo par assume já, com a mesma barra; ninguém fica sem tradução. */
        const par = model === MODELO_MULTILINGUE ? this.parDoMultilingue : null;
        this.parDoMultilingue = null;
        if (par && this.supports(...par)) {
          this.preload(...par);
          return;
        }
        // Quem esperava a tradução "a caminho" (a captura) precisa saber que ela não vem daqui.
        for (const fn of this.falhasDeCarga) {
          try {
            fn(model);
          } catch {
            /* ouvinte com defeito não impede o resto */
          }
        }
        return;
      }
      if (type === 'descarregado') {
        /* O worker guarda só os DOIS tradutores mais recentes (`lruDePipes.ts`) e descartou este. Sem
           esquecer o "pronto", a próxima tradução iria ao worker e esperaria o download de novo na
           fila; assim ela pede a carga e cai na cascata até o `ready`, como na primeira vez. */
        this.ready.delete(model);
        return;
      }
      const p = this.pending.get(id);
      if (!p) return;
      this.pending.delete(id);
      if (type === 'result') p.resolve(text);
      // Parcial velho que o final atropelou: não é falha do tradutor (não abre o disjuntor, não cai na cascata).
      else if (type === 'cancelado') p.reject(new ChamadaCancelada('tradução de parcial substituída pela do final'));
      else p.reject(new Error(message || 'opus-mt worker error'));
    };
    this.worker.onerror = (ev: ErrorEvent) => {
      const err = new Error(ev.message || 'opus-mt worker crashed');
      for (const p of this.pending.values()) p.reject(err);
      this.pending.clear();
    };
  }

  /**
   * Aquece o modelo desta direção em background (chamado ao iniciar a gravação/onboarding).
   * `onProgress` (opcional) recebe o progresso do download (0..1) para a UI mostrar a barra
   * do tradutor — antes o opus-mt baixava ~113MB SEM barra nenhuma.
   */
  preload(
    src: string,
    tgt: string,
    onProgress?: (p: number, label?: string, bytes?: { loaded: number; total: number }) => void,
  ): void {
    if (this.viaIngles(src, tgt)) {
      /* O "pronto" (1) de UMA perna não é o do par: quem espera (`gateway.mt.preload`, a barra do cartão) só ouve o 1
         com as duas carregadas. Sem isto a espera soltava com o en→alvo ainda baixando. */
      const pernas = this.pernasViaIngles(src, tgt);
      const doPar =
        onProgress &&
        ((p: number, label?: string, bytes?: { loaded: number; total: number }) => {
          if (p >= 1 && !pernas.every((m) => this.ready.has(m))) return;
          onProgress(p, label, bytes);
        });
      this.preload(src, 'en', doPar);
      this.preload('en', tgt, doPar);
      return;
    }
    if (onProgress) this.onProgress = onProgress;
    const model = this.modelFor(src, tgt);
    if (!model || this.failed.has(model)) return;
    this.ensureWorker();
    if (this.ready.has(model)) {
      onProgress?.(1, 'Tradutor pronto');
      return;
    }
    if (this.loading.has(model)) return;
    this.loading.add(model);
    marcar('mt:carga:inicio', { modelo: model });
    this.fases.set(model, iniciarFasesDeCarga(model));
    this.pedirCarga(model, src, tgt);
  }

  private pedirCarga(model: string, src: string, tgt: string): void {
    const multilingue = model === MODELO_MULTILINGUE;
    if (multilingue) this.parDoMultilingue = [src, tgt];
    this.worker!.postMessage({ type: 'preload', src, tgt, threads: this.threads, multilingue });
  }

  async translate(text: string, src: string | null, tgt: string, opts?: MtOptions): Promise<MtResult> {
    if (!src) throw new Error('opus-mt exige idioma de origem');
    if (this.viaIngles(src, tgt)) return this.traduzirViaIngles(text, src, tgt, opts);
    const model = this.modelFor(src, tgt);
    if (!model) throw new Error(`opus-mt não cobre ${src}->${tgt}`);
    if (this.failed.has(model)) throw new Error('opus-mt indisponível neste ambiente (fallback)');
    /* PARCIAL NÃO BAIXA MODELO. Um texto que o próximo refinamento joga fora não justifica abrir o
       worker e puxar ~113 MB (no celular, plano de dados). O parcial só usa o modelo já pronto; o
       final — ou o aquecimento do início da gravação — é quem dispara o download. */
    if (opts?.parcial && !this.ready.has(model))
      throw new MotorAindaCarregando(this.id, 'opus-mt não carregado: parcial fica sem tradução local');
    this.ensureWorker();

    // Ainda não carregou este modelo → dispara preload em background e FALHA RÁPIDO
    // (o gateway usa o próximo adapter). Não segura a tradução esperando o download.
    if (!this.ready.has(model)) {
      if (!this.loading.has(model)) {
        this.loading.add(model);
        marcar('mt:carga:inicio', { modelo: model });
        this.fases.set(model, iniciarFasesDeCarga(model));
        this.pedirCarga(model, src, tgt);
      }
      throw new MotorAindaCarregando(this.id, 'opus-mt ainda carregando (usando fallback)');
    }

    const id = Math.random().toString(36).slice(2);
    /* A fila do worker na linha do tempo (só o final: o parcial é descartável). */
    if (!opts?.parcial) marcar('mt:pedido', { id, modelo: model, fila: this.pending.size });
    /* PRIORIDADE: a tradução de um parcial vai atrás das de final e é interrompida quando um final
       chega (o worker responde `cancelado`) — ver `mtWorker.ts`. */
    const translated = await new Promise<string>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage({
        type: 'translate',
        id,
        text,
        src,
        tgt,
        prioridade: opts?.parcial ? 'parcial' : 'final',
        threads: this.threads,
        multilingue: model === MODELO_MULTILINGUE,
      });
    });
    if (!opts?.parcial) marcar('mt:resposta', { id, modelo: model });
    if (!translated) throw new Error('opus-mt devolveu vazio');
    return {
      text: translated,
      detectedSourceLang: src,
      engine: model === MODELO_MULTILINGUE ? 'versormt-local' : 'opus-mt-local',
    };
  }

  /** X→en e, com o texto em inglês, en→alvo. Sem os DOIS modelos prontos, falha rápido e pede a carga dos dois. */
  private async traduzirViaIngles(text: string, src: string, tgt: string, opts?: MtOptions): Promise<MtResult> {
    const pernas = this.pernasViaIngles(src, tgt);
    if (pernas.some((m) => this.failed.has(m))) throw new Error('opus-mt indisponível neste ambiente (fallback)');
    if (pernas.some((m) => !this.ready.has(m))) {
      // Como no par direto: parcial não baixa modelo; o final dispara a carga das duas pernas e usa a cascata.
      if (opts?.parcial)
        throw new MotorAindaCarregando(this.id, 'opus-mt não carregado: parcial fica sem tradução local');
      this.preload(src, 'en');
      this.preload('en', tgt);
      throw new MotorAindaCarregando(this.id, 'opus-mt (via inglês) ainda carregando (usando fallback)');
    }
    const meio = await this.translate(text, src, 'en', opts);
    const fim = await this.translate(meio.text, 'en', tgt, opts);
    return { text: fim.text, detectedSourceLang: src, engine: 'opus-mt-local' };
  }
}

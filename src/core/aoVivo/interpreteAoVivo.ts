/**
 * O INTÉRPRETE "AO VIVO" — o orquestrador puro das duas sessões (openspec `interprete-ao-vivo`, 2.3, 2.5 e 2.6).
 *
 *   · DUAS SESSÕES, uma por sentido (o destino é um só por sessão), cada uma ligada à sua fonte;
 *   · QUEDA AUTOMÁTICA para a cascata ("Precisão"), UMA vez e com um aviso só: falta de cobertura, erro de rede ou de
 *     crédito do provedor, teto de minutos, ou latência acima do limite em três falas SEGUIDAS. A conversa não fecha;
 *   · MEDIDOR de minutos e de custo da sessão, com o teto sempre visível: ao atingi-lo, cai para "Precisão" em vez de
 *     bloquear. Nunca "ilimitado".
 *
 * Sem rede, sem chave, sem relógio de parede: o tempo vem dos eventos do provedor, então o ensaio é determinístico.
 */
import {
  configsDasSessoes,
  CUSTO_POR_HORA_DE_REFERENCIA_USD,
  type EventoAoVivo,
  type MotivoDaQueda,
  type ProvedorAoVivo,
  type SentidoDaSessao,
  type SessaoAoVivo,
} from './provedorAoVivo';

/** O limite de atraso (End Offset) acima do qual a fala conta como lenta, e quantas seguidas derrubam o nível. */
export const LIMITE_DE_ATRASO_MS = 4000;
export const FALAS_LENTAS_PARA_CAIR = 3;

export interface MedidorAoVivo {
  /** Soma o áudio enviado (ms). */
  somar(ms: number): void;
  minutos(): number;
  custoUsd(): number;
  /** Minutos que ainda cabem no teto (0 quando acabou). */
  minutosRestantes(): number;
  tetoAtingido(): boolean;
}

export function criarMedidorAoVivo(o: {
  /** O teto de minutos da sessão (do plano; a decisão é do dono). */
  tetoMin: number;
  custoPorHoraUsd?: number;
}): MedidorAoVivo {
  let ms = 0;
  const custoHora = o.custoPorHoraUsd ?? CUSTO_POR_HORA_DE_REFERENCIA_USD;
  return {
    somar(n) {
      if (n > 0) ms += n;
    },
    minutos: () => ms / 60_000,
    custoUsd: () => (ms / 3_600_000) * custoHora,
    minutosRestantes: () => Math.max(0, o.tetoMin - ms / 60_000),
    tetoAtingido: () => ms / 60_000 >= o.tetoMin,
  };
}

export type NivelEmUso = 'ao-vivo' | 'cascata';

export interface OpcoesDoAoVivo {
  provedor: ProvedorAoVivo;
  idiomas: { meu: string; outro: string };
  /** A versão fixada do modelo (vai nas duas sessões). */
  modelo: string;
  medidor: MedidorAoVivo;
  /** Cai para a cascata: chamado UMA vez, com o motivo (a tela avisa a pessoa uma vez). */
  aoCair: (motivo: MotivoDaQueda) => void;
  /** A transcrição de entrada e a de saída, por sentido (alimentam o histórico e a exportação). */
  aoTexto?: (t: { sentido: SentidoDaSessao; tipo: 'entrada' | 'saida'; texto: string; final: boolean }) => void;
  limiteDeAtrasoMs?: number;
  falasLentasParaCair?: number;
}

export interface InterpreteAoVivo {
  nivel(): NivelEmUso;
  /** Entrega o áudio de uma fonte à sessão do sentido dela. No-op depois da queda. */
  enviarAudio(sentido: SentidoDaSessao, pcm: Float32Array, taxa: number): void;
  fechar(): void;
}

export function abrirInterpreteAoVivo(o: OpcoesDoAoVivo): InterpreteAoVivo {
  const limite = o.limiteDeAtrasoMs ?? LIMITE_DE_ATRASO_MS;
  const lentasParaCair = o.falasLentasParaCair ?? FALAS_LENTAS_PARA_CAIR;
  let nivel: NivelEmUso = 'ao-vivo';
  const sessoes = new Map<SentidoDaSessao, SessaoAoVivo>();
  const desligar: Array<() => void> = [];
  let lentasSeguidas = 0;

  const fechar = () => {
    for (const d of desligar.splice(0)) d();
    for (const s of sessoes.values()) s.fechar();
    sessoes.clear();
  };
  const cair = (motivo: MotivoDaQueda) => {
    if (nivel === 'cascata') return;
    nivel = 'cascata';
    fechar();
    o.aoCair(motivo);
  };

  const configs = configsDasSessoes(o.idiomas, o.modelo);
  /* SEM COBERTURA em qualquer um dos dois sentidos: nem abre (uma conversa pela metade seria pior que a cascata). */
  if (!configs.every((c) => o.provedor.cobre(c.origem, c.destino))) {
    nivel = 'cascata';
    o.aoCair('cobertura');
    return { nivel: () => nivel, enviarAudio: () => {}, fechar: () => {} };
  }
  if (o.medidor.tetoAtingido()) {
    nivel = 'cascata';
    o.aoCair('teto');
    return { nivel: () => nivel, enviarAudio: () => {}, fechar: () => {} };
  }

  for (const config of configs) {
    const sessao = o.provedor.abrir(config);
    sessoes.set(config.sentido, sessao);
    desligar.push(
      sessao.aoEvento((e: EventoAoVivo) => {
        if (nivel !== 'ao-vivo') return;
        if (e.tipo === 'erro') return cair(e.motivo);
        if (e.tipo === 'entrada' || e.tipo === 'saida')
          return o.aoTexto?.({ sentido: config.sentido, tipo: e.tipo, texto: e.texto, final: e.final });
        if (e.tipo === 'fim-da-fala') {
          lentasSeguidas = e.atrasoMs > limite ? lentasSeguidas + 1 : 0;
          if (lentasSeguidas >= lentasParaCair) cair('latencia');
        }
      }),
    );
  }

  return {
    nivel: () => nivel,
    enviarAudio(sentido, pcm, taxa) {
      if (nivel !== 'ao-vivo' || !(taxa > 0)) return;
      o.medidor.somar((pcm.length / taxa) * 1000);
      if (o.medidor.tetoAtingido()) return cair('teto');
      sessoes.get(sentido)?.enviarAudio(pcm, taxa);
    },
    fechar,
  };
}

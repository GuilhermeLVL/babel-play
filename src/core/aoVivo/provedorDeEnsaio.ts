/**
 * O PROVEDOR DE ENSAIO do "Ao vivo": simulado, GRÁTIS, sem rede e sem chave (openspec `interprete-ao-vivo`, 2.1 e 3.1). Existe
 * para a bancada rodar o desenho completo (sessão por sentido, queda para a cascata, teto, medidor) sem gastar um centavo,
 * e para os testes de contrato. Os números que ele produz são DO ROTEIRO: nunca valem para o portão do spike.
 *
 * Funciona num relógio VIRTUAL: o áudio entregue avança o relógio da sessão, e cada fala do roteiro responde quando o
 * áudio chega ao fim dela, com o atraso que o roteiro manda. Sem `setTimeout`, o que o torna determinístico.
 */
import type { ConfigDaSessaoAoVivo, EventoAoVivo, MotivoDaQueda, ProvedorAoVivo, SessaoAoVivo } from './provedorAoVivo';

/** Uma fala do roteiro: o que é dito, o que sai traduzido, quanto dura e quanto o provedor demora a terminar. */
export interface FalaDoRoteiro {
  entrada: string;
  saida: string;
  /** Duração da fala original em ms. */
  duracaoMs: number;
  /** Do fim da fala original ao fim da tradução dita (End Offset), em ms. */
  atrasoMs: number;
}

export interface OpcoesDoEnsaio {
  /** O roteiro de cada sentido. Sem roteiro para o sentido, a sessão ouve e não responde. */
  roteiro: Partial<Record<ConfigDaSessaoAoVivo['sentido'], readonly FalaDoRoteiro[]>>;
  /** Os pares (origem→destino) que o ensaio "cobre"; padrão: todos. */
  cobertura?: (origem: string, destino: string) => boolean;
  /** Provoca uma falha na sessão depois de N falas respondidas (rede, crédito...). */
  falharDepoisDe?: { falas: number; motivo: MotivoDaQueda };
}

export const ID_DO_ENSAIO = 'ensaio';

export function criarProvedorDeEnsaio(o: OpcoesDoEnsaio): ProvedorAoVivo {
  return {
    id: ID_DO_ENSAIO,
    pago: false,
    cobre: (origem, destino) => o.cobertura?.(origem, destino) ?? true,
    abrir(config): SessaoAoVivo {
      const roteiro = o.roteiro[config.sentido] ?? [];
      const ouvintes = new Set<(e: EventoAoVivo) => void>();
      const emitir = (e: EventoAoVivo) => ouvintes.forEach((cb) => cb(e));
      let aberta = true;
      let audioMs = 0;
      let indice = 0;
      /** Onde acaba (no relógio do áudio) a fala `indice` do roteiro. */
      let fimDaFalaMs = roteiro[0]?.duracaoMs ?? Infinity;
      let respondidas = 0;
      return {
        enviarAudio(pcm, taxa) {
          if (!aberta || !(taxa > 0)) return;
          audioMs += (pcm.length / taxa) * 1000;
          while (aberta && indice < roteiro.length && audioMs >= fimDaFalaMs) {
            const f = roteiro[indice];
            emitir({ tipo: 'entrada', texto: f.entrada, final: true, ms: fimDaFalaMs });
            emitir({ tipo: 'saida', texto: f.saida, final: true, ms: fimDaFalaMs + f.atrasoMs });
            emitir({ tipo: 'audio', bytes: f.saida.length * 640, ms: fimDaFalaMs + f.atrasoMs });
            emitir({ tipo: 'fim-da-fala', ms: fimDaFalaMs + f.atrasoMs, atrasoMs: f.atrasoMs });
            respondidas += 1;
            indice += 1;
            fimDaFalaMs += roteiro[indice]?.duracaoMs ?? 0;
            if (o.falharDepoisDe && respondidas >= o.falharDepoisDe.falas) {
              emitir({ tipo: 'erro', motivo: o.falharDepoisDe.motivo });
              aberta = false;
            }
          }
        },
        aoEvento(cb) {
          ouvintes.add(cb);
          return () => ouvintes.delete(cb);
        },
        fechar() {
          aberta = false;
          ouvintes.clear();
        },
      };
    },
  };
}

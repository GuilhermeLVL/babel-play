/**
 * OS AVISOS DE 80% E 100% DA FRANQUIA NO CLIENTE (openspec `economia-de-uso`, 2.9). Só com a flag `minutos_ao_vivo` (quem chama
 * confere). A regra de SE e QUAL aviso sai é do core (`avisoDevido`: um por limiar e por franquia por mês, nunca entre 22h e 8h);
 * aqui mora o que é do aparelho: o que já foi mostrado neste mês (`localStorage`, do conjunto `minutos-ao-vivo` da guarda por conta)
 * e a pergunta ao servidor (`GET /api/me/uso`), espaçada para a captura não virar tráfego.
 *
 * Informação, nunca oferta: o texto não tem preço, plano nem crédito, para adulto e para o perfil protegido.
 */
import { avisoDevido, type LimiarDoAviso } from '../core/economia/avisoDeFranquia';
import { carregarUso, type Contador } from './uso';

export const CHAVE_DOS_AVISOS_DA_FRANQUIA = 'babel.aviso-franquia';
export const ESPACO_ENTRE_CHECAGENS_DA_FRANQUIA_MS = 10 * 60_000;

export type FranquiaAvisada = 'nuvem' | 'ia';

export interface AvisoDaFranquia {
  franquia: FranquiaAvisada;
  limiar: LimiarDoAviso;
  usado: number;
  teto: number;
  /** Quando a franquia renova (ms), como o servidor disse. */
  renovaEm: number | null;
}

interface Guardado {
  janela: string;
  checadoEm: number;
  ja: Record<FranquiaAvisada, LimiarDoAviso[]>;
}

const VAZIO = (janela: string): Guardado => ({ janela, checadoEm: 0, ja: { nuvem: [], ia: [] } });

function ler(): Guardado | null {
  try {
    const j = JSON.parse(localStorage.getItem(CHAVE_DOS_AVISOS_DA_FRANQUIA) ?? 'null') as Partial<Guardado> | null;
    if (!j || typeof j.janela !== 'string') return null;
    const lista = (v: unknown): LimiarDoAviso[] => (Array.isArray(v) ? v.filter((x) => x === 80 || x === 100) : []);
    return {
      janela: j.janela,
      checadoEm: typeof j.checadoEm === 'number' ? j.checadoEm : 0,
      ja: { nuvem: lista(j.ja?.nuvem), ia: lista(j.ja?.ia) },
    };
  } catch {
    return null;
  }
}

function gravar(g: Guardado): void {
  try {
    localStorage.setItem(CHAVE_DOS_AVISOS_DA_FRANQUIA, JSON.stringify(g));
  } catch {
    /* sem armazenamento: o aviso vale só enquanto a página estiver aberta */
  }
}

let emVoo: Promise<AvisoDaFranquia | null> | null = null;

const FRANQUIAS: ReadonlyArray<
  readonly [FranquiaAvisada, (u: { segundosDeAudio: Contador; tokensDeLlm: Contador }) => Contador]
> = [
  ['nuvem', (u) => u.segundosDeAudio],
  ['ia', (u) => u.tokensDeLlm],
];

/**
 * Pergunta ao servidor e devolve o aviso que sai AGORA (e o marca como mostrado), ou `null`: nada a dizer, no silêncio da noite,
 * já avisado, checado há pouco, sem rede. Nunca lança: a tela de captura não depende disto.
 */
export function verificarFranquias(agora = new Date()): Promise<AvisoDaFranquia | null> {
  if (emVoo) return emVoo;
  const guardado = ler();
  const t = agora.getTime();
  if (guardado && t - guardado.checadoEm < ESPACO_ENTRE_CHECAGENS_DA_FRANQUIA_MS) return Promise.resolve(null);
  emVoo = carregarUso()
    .then((uso) => {
      if (!uso) return null;
      /* Mês novo (a janela da cota mudou): os avisos do mês anterior ficam para trás. */
      const g = guardado && guardado.janela === uso.janela ? guardado : VAZIO(uso.janela);
      g.checadoEm = t;
      let achado: AvisoDaFranquia | null = null;
      for (const [franquia, doUso] of FRANQUIAS) {
        const c = doUso(uso);
        const devido = avisoDevido({
          usado: c.usado,
          teto: c.teto,
          jaAvisados: new Set(g.ja[franquia]),
          horaLocal: agora.getHours(),
        });
        if (!devido || achado || c.teto === null) continue;
        g.ja[franquia] = [...new Set([...g.ja[franquia], ...devido.marcar])];
        achado = { franquia, limiar: devido.limiar, usado: c.usado, teto: c.teto, renovaEm: uso.renovaEm ?? null };
      }
      gravar(g);
      return achado;
    })
    .finally(() => {
      emVoo = null;
    });
  return emVoo;
}

/** Só para testes. */
export function _esquecerAvisosDaFranquia(): void {
  emVoo = null;
  try {
    localStorage.removeItem(CHAVE_DOS_AVISOS_DA_FRANQUIA);
  } catch {
    /* nada */
  }
}

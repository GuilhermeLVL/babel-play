/**
 * A VOZ DE CADA FALANTE NO INTÉRPRETE (openspec `interprete-vozes-por-falante`, 3.2). Puro: recebe o catálogo do idioma
 * da leitura e as estimativas de tom, e diz que voz lê a tradução de cada LADO da conversa.
 *
 *   · AUTOMÁTICA: o gênero estimado do falante escolhe, no catálogo, uma voz do mesmo gênero (a primeira estável; a de tom
 *     mais próximo, quando o catálogo traz o tom médio). Fixa até o fim da sessão: a voz não muda no meio da conversa.
 *   · INDETERMINADO não fixa: a voz de sempre lê, e uma medição mais confiável tenta de novo, até 3 vezes.
 *   · MANUAL: a escolha da pessoa vence e fica fixa; só outra escolha manual (ou "voz de sempre") a troca.
 *   · "Sempre a mesma voz" (`desligado`) desliga tudo: nenhum lado tem voz própria.
 *   · HONESTIDADE: o rótulo diz "aproximada" (automática) ou "escolhida" (manual) e nunca afirma o gênero da pessoa.
 *
 * Sem clonagem: só vozes PRONTAS do catálogo. Nada de áudio aqui; só o rótulo de tom e o id da voz, na memória da sessão.
 */
import type { EstimativaDoFalante, GeneroEstimado } from './generoDoFalante';

export type LadoDoFalante = 'meu' | 'outro';
export const MAX_TENTATIVAS_DA_ESTIMATIVA = 3;
/** Confiança mínima para fixar a voz automática. */
export const CONFIANCA_PARA_FIXAR = 0.5;

/** Uma voz pronta do catálogo (o formato de `GET /api/ai/vozes`). */
export interface VozDoCatalogo {
  id: string;
  nome: string;
  genero: 'feminina' | 'masculina';
  idioma: string;
  motor: string;
  /** Tom médio da voz (Hz), quando se conhece; desempata entre vozes do mesmo gênero. */
  tomHz?: number;
}

export type RotuloDaVoz = 'aproximada' | 'escolhida' | 'padrao' | 'sem-parecida';

export interface VozDoLado {
  voz: VozDoCatalogo | null;
  rotulo: RotuloDaVoz;
}

interface EstadoDoLado {
  genero: Exclude<GeneroEstimado, 'indeterminado'> | null;
  f0Hz: number | null;
  tentativas: number;
  /** Uma escolha manual: o id da voz, ou `null` = "voz de sempre" pedida de propósito. */
  manual?: { id: string | null };
  /** A voz automática já fixada por idioma (fixa: a mesma até o fim). */
  fixadas: Map<string, VozDoCatalogo | null>;
}

const generoDaVoz = (g: 'masculino' | 'feminino'): VozDoCatalogo['genero'] =>
  g === 'masculino' ? 'masculina' : 'feminina';
const baseDe = (idioma: string): string => idioma.toLowerCase().split(/[-_]/)[0];

/** A voz do catálogo mais parecida: mesmo gênero; entre as empatadas, a de tom mais próximo (senão a primeira). */
export function vozMaisParecida(
  catalogo: readonly VozDoCatalogo[],
  genero: 'masculino' | 'feminino',
  f0Hz: number | null,
): VozDoCatalogo | null {
  const mesmas = catalogo.filter((v) => v.genero === generoDaVoz(genero));
  if (!mesmas.length) return null;
  if (f0Hz === null || !mesmas.some((v) => v.tomHz)) return mesmas[0];
  return [...mesmas].sort((a, b) => Math.abs((a.tomHz ?? 1e9) - f0Hz) - Math.abs((b.tomHz ?? 1e9) - f0Hz))[0];
}

export interface OpcoesDaVozPorFalante {
  /** As vozes prontas do idioma (ISO-639-1 ou BCP-47) em que a tradução é lida. */
  catalogo: (idioma: string) => readonly VozDoCatalogo[];
  /** "Sempre a mesma voz": nenhum lado tem voz própria. Lido a cada pergunta. */
  desligado?: () => boolean;
}

export interface VozPorFalante {
  /** O falante ainda precisa de medição? (a voz automática não está fixada e restam tentativas) */
  precisaMedir(lado: LadoDoFalante): boolean;
  /** Uma estimativa do tom de quem falou nesse lado. Indeterminada ou pouco confiável não fixa. */
  registrarEstimativa(lado: LadoDoFalante, e: EstimativaDoFalante): void;
  /** A escolha da pessoa para o lado: um id do catálogo, ou `null` = a voz de sempre, de propósito. */
  escolher(lado: LadoDoFalante, id: string | null): void;
  /** Volta à automática (apaga a escolha manual, mantém o que foi estimado). */
  usarAutomatica(lado: LadoDoFalante): void;
  /** A voz que lê a tradução deste lado, no idioma da leitura, e o rótulo honesto. */
  vozDoLado(lado: LadoDoFalante, idioma: string): VozDoLado;
  /** Esquece tudo (fim da sessão). */
  esquecer(): void;
}

export function criarVozPorFalante(o: OpcoesDaVozPorFalante): VozPorFalante {
  const lados = new Map<LadoDoFalante, EstadoDoLado>();
  const estado = (lado: LadoDoFalante): EstadoDoLado => {
    let e = lados.get(lado);
    if (!e) {
      e = { genero: null, f0Hz: null, tentativas: 0, fixadas: new Map() };
      lados.set(lado, e);
    }
    return e;
  };
  const desligado = () => o.desligado?.() === true;
  return {
    precisaMedir(lado) {
      if (desligado()) return false;
      const e = estado(lado);
      return !e.manual && e.genero === null && e.tentativas < MAX_TENTATIVAS_DA_ESTIMATIVA;
    },
    registrarEstimativa(lado, est) {
      if (desligado()) return;
      const e = estado(lado);
      if (e.manual || e.genero !== null || e.tentativas >= MAX_TENTATIVAS_DA_ESTIMATIVA) return;
      e.tentativas += 1;
      if (est.genero === 'indeterminado' || est.confianca < CONFIANCA_PARA_FIXAR) return;
      e.genero = est.genero;
      e.f0Hz = est.f0Hz;
    },
    escolher(lado, id) {
      estado(lado).manual = { id };
    },
    usarAutomatica(lado) {
      delete estado(lado).manual;
    },
    vozDoLado(lado, idioma) {
      if (desligado()) return { voz: null, rotulo: 'padrao' };
      const e = estado(lado);
      const catalogo = o.catalogo(idioma);
      if (e.manual) {
        if (e.manual.id === null) return { voz: null, rotulo: 'padrao' };
        const id = e.manual.id;
        const v = catalogo.find((x) => x.id === id);
        // A voz manual que não existe neste idioma não vira outra: a de sempre lê, sem rótulo de "escolhida".
        return v ? { voz: v, rotulo: 'escolhida' } : { voz: null, rotulo: 'padrao' };
      }
      if (e.genero === null) return { voz: null, rotulo: 'padrao' };
      const chave = baseDe(idioma);
      if (!e.fixadas.has(chave)) e.fixadas.set(chave, vozMaisParecida(catalogo, e.genero, e.f0Hz));
      const v = e.fixadas.get(chave) ?? null;
      return v ? { voz: v, rotulo: 'aproximada' } : { voz: null, rotulo: 'sem-parecida' };
    },
    esquecer() {
      lados.clear();
    },
  };
}

/**
 * A VOZ POR FALANTE DO INTÉRPRETE, ligada ao app (openspec `interprete-vozes-por-falante`, 2.x e 3.3). Cola o que é puro
 * (`core/voz/vozPorFalante`, `core/voz/generoDoFalante`) ao catálogo do servidor, à flag e ao capitão da sessão.
 *
 * SÓ EXISTE com a flag `interprete_voz_por_falante` E a voz natural da nuvem no plano (`vozDaNuvemDisponivel`): as vozes
 * do catálogo são da nuvem, e o aparelho lê com a voz de sempre. Desligado, `ativo()` é falso, nenhuma rota é chamada e a
 * tela não muda.
 *
 * O QUE FICA NA MEMÓRIA DA SESSÃO: por lado, o rótulo de tom estimado e o id da voz. Nada de áudio, nada no disco, nada
 * na conta (a escolha manual vale até o fim da conversa; guardá-la por idioma na conta é decisão para depois do custo).
 */
import { FLAG_INTERPRETE_VOZ_POR_FALANTE } from '../../core/planos';
import { estimarFalante } from '../../core/voz/generoDoFalante';
import {
  criarVozPorFalante,
  type LadoDoFalante,
  type VozDoCatalogo,
  type VozDoLado,
  type VozPorFalante,
} from '../../core/voz/vozPorFalante';
import { buscarVozesDoIdioma } from '../../data/rotas/vozes';
import { flagLigada } from '../flagsCache';
import { vozDaNuvemDisponivel } from './preferenciaDeVoz';

const baseDe = (idioma: string): string => idioma.toLowerCase().split(/[-_]/)[0];

export interface OpcoesDasVozesDoInterprete {
  /** O catálogo do servidor (padrão: `GET /api/ai/vozes`). */
  buscar?: typeof buscarVozesDoIdioma;
  /** A voz por falante está ligada e a nuvem tem voz neste plano? (padrão: a flag e a capacidade) */
  ativo?: () => boolean;
}

export interface VozesDoInterprete {
  ativo(): boolean;
  /** Busca o catálogo dos idiomas da conversa (uma vez por idioma na sessão). Nunca lança. */
  precarregar(idiomas: readonly string[]): Promise<void>;
  /** As vozes prontas do idioma já carregadas (vazio até carregar). */
  catalogo(idioma: string): readonly VozDoCatalogo[];
  /** Há escolha de voz neste idioma (o catálogo trouxe vozes)? Sem isso o chip "Voz" nem aparece. */
  haEscolha(idioma: string): boolean;
  /** A voz que lê este lado agora e o rótulo honesto ("aproximada", "escolhida"...). */
  vozDoLado(lado: LadoDoFalante, idioma: string): VozDoLado;
  /** O id para o `POST /api/ai/tts` (só com a voz ativa), ou `undefined` = a voz de sempre. */
  idDaVoz(lado: LadoDoFalante, idioma: string): string | undefined;
  /** Uma voz escolhida à mão para o lado (`null` = a voz de sempre). */
  escolher(lado: LadoDoFalante, id: string | null): void;
  usarAutomatica(lado: LadoDoFalante): void;
  /** "Sempre a mesma voz". */
  definirSempreAMesma(sempre: boolean): void;
  sempreAMesma(): boolean;
  /** O medidor que o controle usa: estima o tom no PCM e o descarta. */
  medidor: {
    precisa: (lado: LadoDoFalante) => boolean;
    medir: (lado: LadoDoFalante, pcm: Float32Array, taxa: number) => void;
  };
  /** Avisa quando algo que a tela mostra mudou (catálogo chegou, voz fixada, escolha manual). */
  aoMudar(cb: () => void): () => void;
  esquecer(): void;
}

export function criarVozesDoInterprete(o: OpcoesDasVozesDoInterprete = {}): VozesDoInterprete {
  const buscar = o.buscar ?? buscarVozesDoIdioma;
  const ativo = o.ativo ?? (() => flagLigada(FLAG_INTERPRETE_VOZ_POR_FALANTE) && vozDaNuvemDisponivel());
  const catalogos = new Map<string, VozDoCatalogo[]>();
  const pedidos = new Map<string, Promise<void>>();
  const ouvintes = new Set<() => void>();
  let sempre = false;
  const avisar = () => ouvintes.forEach((cb) => cb());
  const cat = (idioma: string): readonly VozDoCatalogo[] => catalogos.get(baseDe(idioma)) ?? [];
  const nucleo: VozPorFalante = criarVozPorFalante({ catalogo: cat, desligado: () => sempre || !ativo() });
  return {
    ativo,
    async precarregar(idiomas) {
      if (!ativo()) return;
      await Promise.all(
        [...new Set(idiomas.map(baseDe).filter(Boolean))].map((idioma) => {
          const ja = pedidos.get(idioma);
          if (ja) return ja;
          const p = buscar(idioma)
            .then((r) => {
              catalogos.set(idioma, r?.nuvem ? r.vozes : []);
              avisar();
            })
            .catch(() => {
              catalogos.set(idioma, []);
            });
          pedidos.set(idioma, p);
          return p;
        }),
      );
    },
    catalogo: cat,
    haEscolha: (idioma) => ativo() && cat(idioma).length > 0,
    vozDoLado: (lado, idioma) => (ativo() ? nucleo.vozDoLado(lado, idioma) : { voz: null, rotulo: 'padrao' }),
    idDaVoz: (lado, idioma) => (ativo() ? (nucleo.vozDoLado(lado, idioma).voz?.id ?? undefined) : undefined),
    escolher(lado, id) {
      nucleo.escolher(lado, id);
      avisar();
    },
    usarAutomatica(lado) {
      nucleo.usarAutomatica(lado);
      avisar();
    },
    definirSempreAMesma(v) {
      sempre = v;
      avisar();
    },
    sempreAMesma: () => sempre,
    medidor: {
      precisa: (lado) => ativo() && nucleo.precisaMedir(lado),
      medir(lado, pcm, taxa) {
        nucleo.registrarEstimativa(lado, estimarFalante(pcm, taxa));
        avisar();
      },
    },
    aoMudar(cb) {
      ouvintes.add(cb);
      return () => ouvintes.delete(cb);
    },
    esquecer() {
      nucleo.esquecer();
      sempre = false;
    },
  };
}

/**
 * A ORDEM DE CONSUMO DA NUVEM (openspec `economia-de-uso`, tarefa 2.8; `design.md` D3). Pura: decide DE ONDE sai o próximo
 * minuto de nuvem, sem debitar nada (quem debita é o servidor, em cima desta decisão).
 *
 *   franquia do nível pedido -> créditos -> nível inferior (polimento -> nuance -> rápida) -> aparelho
 *
 * Duas travas:
 *   - créditos só entram na fila se a pessoa ADULTA permitiu (permissão gravada no servidor, pedida UMA vez, quando a
 *     franquia acaba pela primeira vez, e mudável em Ajustes). Gasto automático de dinheiro sem consentimento é cobrança
 *     surpresa. Sem permissão, a fila pula direto para o nível inferior;
 *   - o perfil protegido nunca entra na fila de créditos, nem é perguntado (não vê crédito, preço nem plano).
 * Com `creditos_de_uso` desligada o passo dos créditos não existe: a fila é a de antes (franquia -> nível inferior -> aparelho).
 *
 * O nível inferior reaproveita `niveisAtendidos` (a escada que o registro de provedores já usa).
 */
import { niveisAtendidos, type NivelDaTraducao } from '../nivelDeTraducao';
import { CREDITOS_DE_USO } from '../planos';

export interface EntradaDoConsumo {
  nivelPedido: NivelDaTraducao;
  /** Segundos de franquia que RESTAM no mês, por nível (0 = acabou). */
  restanteDaFranquia: Readonly<Record<NivelDaTraducao, number>>;
  /** A flag `creditos_de_uso`. */
  creditosLigados: boolean;
  /** Adulto declarado e fora do perfil protegido. */
  adulto: boolean;
  /** A permissão gravada: `null` = nunca perguntada. */
  permissaoDeCreditos: boolean | null;
  saldoDeCreditos: number;
}

export type FonteDoConsumo =
  | { fonte: 'franquia'; nivel: NivelDaTraducao }
  | { fonte: 'creditos'; nivel: NivelDaTraducao; creditosPorMinuto: number }
  | { fonte: 'aparelho' };

export interface DecisaoDoConsumo {
  /** De onde sai o próximo minuto. */
  usar: FonteDoConsumo;
  /** A franquia do nível pedido acabou e a fila desceu (nível inferior ou aparelho). */
  rebaixado: boolean;
  /** A franquia do nível pedido acabou, a pessoa pode decidir e nunca foi perguntada: o app pergunta UMA vez. */
  perguntarPermissao: boolean;
}

/** Os créditos podem ser gastos por ela? Flag ligada, adulto, permissão dada. */
export function podeGastarCreditos(
  e: Pick<EntradaDoConsumo, 'creditosLigados' | 'adulto' | 'permissaoDeCreditos'>,
): boolean {
  return e.creditosLigados && e.adulto && e.permissaoDeCreditos === true;
}

export function decidirConsumo(e: EntradaDoConsumo): DecisaoDoConsumo {
  const cadeia = niveisAtendidos(e.nivelPedido);
  const pedido = cadeia[0];
  if ((e.restanteDaFranquia[pedido] ?? 0) > 0)
    return { usar: { fonte: 'franquia', nivel: pedido }, rebaixado: false, perguntarPermissao: false };

  const perguntar = e.creditosLigados && e.adulto && e.permissaoDeCreditos === null && e.saldoDeCreditos > 0;
  const custo = CREDITOS_DE_USO.creditosPorMinuto[pedido];
  if (podeGastarCreditos(e) && e.saldoDeCreditos >= custo)
    return {
      usar: { fonte: 'creditos', nivel: pedido, creditosPorMinuto: custo },
      rebaixado: false,
      perguntarPermissao: false,
    };

  for (const nivel of cadeia.slice(1))
    if ((e.restanteDaFranquia[nivel] ?? 0) > 0)
      return { usar: { fonte: 'franquia', nivel }, rebaixado: true, perguntarPermissao: perguntar };
  return { usar: { fonte: 'aparelho' }, rebaixado: true, perguntarPermissao: perguntar };
}

/**
 * OS AVISOS DE 80% E 100% DA FRANQUIA (openspec `economia-de-uso`, tarefa 2.9; `design.md` D3 e D11). Puro.
 *
 * Um aviso a 80% e outro a 100% de CADA franquia, uma vez por franquia e por mês, sempre com a data de renovação e o que
 * continua funcionando. Regras:
 *   - nunca entre 22h e 8h (hora local de quem usa): fora da janela o aviso espera, não se perde;
 *   - nunca como oferta, no instante da recusa: o aviso é informação, sem botão de compra;
 *   - perfil protegido recebe o mesmo aviso, só informativo: sem plano, preço nem crédito. O texto do aviso é o mesmo para todos e
 *     nunca cita plano, preço ou crédito (a oferta de crédito nasce em outra tela, pela permissão da pessoa adulta).
 * Quem decide a franquia, o uso e o mês é o servidor (`GET /api/me/uso`); aqui só se decide SE e QUAL aviso sai.
 */

/** Os limiares, em fração da franquia. */
export const LIMIAR_DE_80 = 0.8;
export const LIMIAR_DE_100 = 1;

/** O silêncio: das 22h às 8h (hora local) nenhum aviso aparece. */
export const SILENCIO_COMECA_AS = 22;
export const SILENCIO_TERMINA_AS = 8;

export type LimiarDoAviso = 80 | 100;

export const emSilencio = (horaLocal: number): boolean =>
  horaLocal >= SILENCIO_COMECA_AS || horaLocal < SILENCIO_TERMINA_AS;

export interface EntradaDoAviso {
  usado: number;
  /** `null` ou 0 = sem teto: nada a avisar. */
  teto: number | null;
  /** Os limiares que já foram mostrados para ESTA franquia neste mês. */
  jaAvisados: ReadonlySet<LimiarDoAviso>;
  /** 0 a 23, a hora local de quem usa. */
  horaLocal: number;
}

export interface AvisoDevido {
  limiar: LimiarDoAviso;
  /** O que marcar como mostrado (o 100% sem o 80% antes marca os dois: ninguém recebe dois avisos em seguida). */
  marcar: readonly LimiarDoAviso[];
}

/** Qual aviso sai agora, ou `null`. */
export function avisoDevido(e: EntradaDoAviso): AvisoDevido | null {
  if (e.teto === null || e.teto <= 0) return null;
  if (emSilencio(e.horaLocal)) return null;
  const f = e.usado / e.teto;
  if (f >= LIMIAR_DE_100 && !e.jaAvisados.has(100)) return { limiar: 100, marcar: [80, 100] };
  if (f >= LIMIAR_DE_80 && f < LIMIAR_DE_100 && !e.jaAvisados.has(80)) return { limiar: 80, marcar: [80] };
  return null;
}

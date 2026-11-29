/**
 * O TEXTO DO LIVRO PODE IR À NUVEM DE VOZ? (audiolivros F4, flag `audiolivros_nuvem`)
 *
 * O livro do CATÁLOGO é de domínio público: o texto não é dado pessoal e a voz natural segue a regra de sempre (plano +
 * flag `voz_natural` + escolha da pessoa). O livro que a PESSOA trouxe (arquivo, sessão, "usuario") é dela: com a flag
 * `audiolivros_nuvem` LIGADA, nenhuma frase dele sai do aparelho sem o consentimento POR LIVRO, e nunca no perfil
 * protegido (menor ou idade desconhecida: ECA Digital / LGPD art. 14). Origem ausente ou desconhecida conta como livro
 * da pessoa (falha para o lado seguro). Com a flag desligada nada muda (o comportamento de antes desta change).
 *
 * Módulo puro: a decisão fica aqui, o consentimento guardado e a tela ficam fora. Quem manda texto à nuvem passa por
 * `textoDoLivroPodeIrParaANuvem`; o resto do direito (plano, cota) segue no entitlement e no servidor.
 */

export type SituacaoDoConsentimento =
  /** Não se aplica: livro do catálogo, flag desligada ou perfil protegido (a nuvem fica como a regra de sempre / fechada). */
  | 'nao-se-aplica'
  /** Livro da pessoa, flag ligada, adulto, ainda sem resposta: perguntar antes de qualquer envio. */
  | 'pedir'
  /** A pessoa já deixou a voz natural neste livro. */
  | 'dado';

export interface EntradaDaNuvemDoLivro {
  /** `OrigemDoLivro` do leitor: `catalogo`, `usuario`, `sessao`, `arquivo`… */
  origem: string | null | undefined;
  /** A flag `audiolivros_nuvem`. */
  flagNuvemDoLivro: boolean;
  /** `perfilProtegido()`. */
  protegido: boolean;
  /** Consentimento guardado para ESTE livro (por conta). */
  consentiuNesteLivro: boolean;
}

export interface DecisaoDaNuvemDoLivro {
  /** O texto deste livro pode ir à nuvem de voz (se o plano e a escolha da pessoa também deixarem)? */
  permitido: boolean;
  situacao: SituacaoDoConsentimento;
}

export const ORIGEM_DO_CATALOGO = 'catalogo';

export function decidirNuvemDoLivro(e: EntradaDaNuvemDoLivro): DecisaoDaNuvemDoLivro {
  if (e.origem === ORIGEM_DO_CATALOGO) return { permitido: true, situacao: 'nao-se-aplica' };
  if (!e.flagNuvemDoLivro) return { permitido: true, situacao: 'nao-se-aplica' };
  if (e.protegido) return { permitido: false, situacao: 'nao-se-aplica' };
  return e.consentiuNesteLivro ? { permitido: true, situacao: 'dado' } : { permitido: false, situacao: 'pedir' };
}

export const textoDoLivroPodeIrParaANuvem = (e: EntradaDaNuvemDoLivro): boolean => decidirNuvemDoLivro(e).permitido;

/**
 * O TRADUTOR MULTILÍNGUE NO APARELHO (flag `tradutor_multilingue`, openspec do mesmo nome): UM modelo de ~73 MB no lugar de um opus-mt de ~113 MB por
 * direção, e sem passar pelo inglês. Comparado em 30/12/2026 (`docs/auditoria/2026-12-30-tradutor-multilingue.md`).
 *
 * SÓ ENTRA O PAR MEDIDO. O pt→en fica fora: ali o Bergamot foi melhor, menor e mais rápido. O modelo também sabe grego, holandês, polonês e romeno;
 * esses esperam a medição deles.
 *
 * LICENÇA: Software Mansion AI License 1.0. Grátis até US$ 1 milhão de receita por ano; acima disso exige licença comercial. O crédito
 * "Built with versorMT-EU10 by Software Mansion S.A." tem de aparecer no app (Ajustes, Modelos no aparelho).
 */
export const MODELO_MULTILINGUE = 'onnx-community/versorMT-EU10-ONNX';

const IDIOMAS: ReadonlySet<string> = new Set(['pt', 'en', 'es', 'fr', 'de', 'it']);
const base = (lang: string): string => lang.trim().toLowerCase().split(/[-_]/)[0] ?? '';

/** O modelo multilíngue foi medido e aprovado neste par? */
export function parMultilingue(de: string, para: string): boolean {
  const s = base(de);
  const t = base(para);
  return s !== t && IDIOMAS.has(s) && IDIOMAS.has(t) && (s === 'pt' || t === 'pt') && !(s === 'pt' && t === 'en');
}

/**
 * CONFERE UMA TEMPORADA ANTES DE ELA ENTRAR NO AR (decisão assumida de 29/11/2026; `docs/backlog/decisoes-assumidas-2026-11-29.md`).
 *
 *   npx tsx scripts/temporada/conferir.ts [id]      (padrão: t2; `npm run temporada:conferir -- t2`)
 *
 * A temporada é CÓDIGO + DATA (`src/core/temporada.ts`): não há tabela de temporadas nem semente no banco, e o crédito de cada
 * nível só passa com XP ganho DENTRO da janela. Por isso "aplicar" a T2 é PUBLICAR o build que a contém, ato do dono, e este
 * comando NÃO ESCREVE EM BANCO NENHUM: ele só LÊ a configuração e diz se está pronta (datas, 30 níveis, trilhas completas,
 * itens no catálogo, Seeds da grátis, nenhuma sobreposição com outra temporada). Sai 0 se pronta, 1 se há problema, 2 no uso.
 * Para tirar uma temporada do ar antes de publicar, basta remover a linha dela de `TEMPORADAS`.
 */
import { CATALOGO_DA_LOJA } from '../../src/core/loja';
import {
  limitesDaTemporada,
  NIVEIS_DA_TEMPORADA,
  recompensaDaTrilha,
  TEMPORADAS,
  temporadaPorId,
  totalDeSeedsDaTrilhaGratis,
} from '../../src/core/temporada';

const DIA = 86_400_000;
const FORMATO_DA_DATA = /^\d{4}-\d{2}-\d{2}$/;

export interface RelatorioDaTemporada {
  id: string;
  problemas: string[];
  avisos: string[];
  resumo: { dias: number; seedsDaGratis: number; itensDaGratis: number; itensDeAssinante: number };
}

/** Confere a configuração de uma temporada. Pura: só lê o código. */
export function conferirTemporada(id: string): RelatorioDaTemporada {
  const problemas: string[] = [];
  const avisos: string[] = [];
  const t = temporadaPorId(id);
  const vazio = { dias: 0, seedsDaGratis: 0, itensDaGratis: 0, itensDeAssinante: 0 };
  if (!t) return { id, problemas: [`a temporada ${id} não existe em TEMPORADAS`], avisos, resumo: vazio };

  if (!FORMATO_DA_DATA.test(t.inicio) || !FORMATO_DA_DATA.test(t.fim)) problemas.push('as datas não são AAAA-MM-DD');
  const { inicio, fim } = limitesDaTemporada(t);
  const dias = Math.round((fim + 1 - inicio) / DIA);
  if (!(fim > inicio)) problemas.push('o fim não vem depois do início');
  if (t.niveis !== NIVEIS_DA_TEMPORADA) problemas.push(`a temporada deve ter ${NIVEIS_DA_TEMPORADA} níveis`);

  for (const outra of TEMPORADAS) {
    if (outra.id === t.id) continue;
    const o = limitesDaTemporada(outra);
    if (inicio <= o.fim && o.inicio <= fim) problemas.push(`as datas se sobrepõem às da ${outra.id}`);
  }

  let seedsDaGratis = 0;
  let itensDaGratis = 0;
  let itensDeAssinante = 0;
  const vistos = new Set<string>();
  for (let n = 1; n <= NIVEIS_DA_TEMPORADA; n++) {
    const g = recompensaDaTrilha(n, 'gratis', t.id);
    if (n % 2 === 0 && !g) problemas.push(`a trilha grátis não tem recompensa no nível par ${n}`);
    if (n % 2 === 1 && g) problemas.push(`a trilha grátis tem recompensa no nível ímpar ${n}`);
    if (g && 'seeds' in g) seedsDaGratis += g.seeds;
    if (g && 'id' in g) itensDaGratis++;
    const a = recompensaDaTrilha(n, 'assinante', t.id);
    if (!a) problemas.push(`a trilha de assinante não tem item no nível ${n}`);
    else if (!('id' in a))
      problemas.push(`a trilha de assinante paga Seeds no nível ${n} (Seeds pela assinatura são proibidas)`);
    else itensDeAssinante++;
    for (const r of [g, a]) {
      if (!r || !('id' in r)) continue;
      if (vistos.has(r.id)) problemas.push(`o item ${r.id} aparece em mais de uma casa`);
      vistos.add(r.id);
      if (!CATALOGO_DA_LOJA.some((i) => i.id === r.id)) problemas.push(`o item ${r.id} não está no catálogo da loja`);
      if (r.origemTemporada?.temporada !== t.id) problemas.push(`o item ${r.id} não é marcado como da ${t.id}`);
      if (r.precoSeeds !== undefined || r.precoCreditos !== undefined)
        problemas.push(`o item ${r.id} de temporada tem preço (não pode ter)`);
    }
  }
  if (totalDeSeedsDaTrilhaGratis(t.id) !== seedsDaGratis) problemas.push('o total de Seeds da grátis não bate');
  const porDia = seedsDaGratis / Math.max(1, dias);
  if (porDia > 25) avisos.push(`a trilha grátis paga ${porDia.toFixed(1)} Seeds/dia; a T1 pagava ≈ 19/dia`);

  return { id: t.id, problemas, avisos, resumo: { dias, seedsDaGratis, itensDaGratis, itensDeAssinante } };
}

function principal(args: string[]): number {
  if (args.length > 1) {
    console.error('uso: tsx scripts/temporada/conferir.ts [id-da-temporada]');
    return 2;
  }
  const r = conferirTemporada(args[0] ?? 't2');
  console.log(
    `Temporada ${r.id}: ${r.resumo.dias} dias, grátis com ${r.resumo.itensDaGratis} itens e ${r.resumo.seedsDaGratis} Seeds, assinante com ${r.resumo.itensDeAssinante} itens.`,
  );
  for (const a of r.avisos) console.log(`  aviso: ${a}`);
  for (const p of r.problemas) console.error(`  PROBLEMA: ${p}`);
  if (r.problemas.length) return 1;
  console.log(
    'Pronta. "Aplicar" é publicar o build que a contém (ato do dono): este comando não escreve em nenhum banco.',
  );
  return 0;
}

if (process.argv[1]?.endsWith('conferir.ts')) process.exit(principal(process.argv.slice(2)));

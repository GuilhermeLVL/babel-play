/**
 * MEDE, SEM APARELHO E SEM CRÉDITO, as métricas da `leitura-assistida` que são lógica pura (openspec `leitura-assistida` 5.2).
 *
 *   npx tsx scripts/auditoria/medir-leitura-assistida.ts            # imprime a tabela
 *   npx tsx scripts/auditoria/medir-leitura-assistida.ts --md       # imprime o relatório em Markdown (docs/auditoria/)
 *
 * O que mede (Node, núcleo puro, números determinísticos: semente fixa):
 *   A  "Seleções que exigem refazer" e "seleção que sai do bloco": 600 gestos sintéticos (arrasto de um ponto a outro de um bloco
 *      de texto, com pontas em letra, espaço, pontuação e margem) passados por `ajustarAPalavras` + `limitarAoBloco`.
 *   B  "Balão sobrepondo o trecho": 20 mil casos aleatórios de `posicionarBalao` em áreas de celular e de desktop.
 *   C  "Pintar uma seção de 5 mil palavras": a parte pura (palavras do capítulo + `infoDaPalavra` + classe), 60 rodadas.
 * O que NÃO mede (e por quê) fica no relatório: precisa de aparelho real (gestos reais, toque, latência da tradução, player),
 * de modelo de IA (nível do texto, palavras preservadas, custo, filtro adversarial: gasta crédito) ou de produção.
 */
import { performance } from 'node:perf_hooks';

import { ajustarAPalavras, limitarAoBloco } from '../../src/core/leitura/ajusteDeSelecao';
import { posicionarBalao, sobrepoe } from '../../src/core/leitura/balaoDaTraducao';
import { classeDoDestaque, infoDaPalavra } from '../../src/core/leitura/destaqueDeVocabulario';
import { palavrasDoCapitulo } from '../../src/core/leitura/glosaDoCapitulo';

/** Gerador pseudoaleatório fixo (mulberry32): o mesmo número em toda máquina. */
function semente(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const sorteio = semente(20261129);
const entre = (a: number, b: number) => a + Math.floor(sorteio() * (b - a + 1));

/* ───────── A: gestos sintéticos ───────── */
const BLOCO =
  'The old orchard behind the house was quiet. "We should go back," she said, picking up the basket; it was heavy! ' +
  'Nobody answered, but the wind moved the leaves, and a dog barked somewhere far away.';
const MARGEM = 12;
const TEXTO = ' '.repeat(MARGEM) + BLOCO + ' '.repeat(MARGEM);
const DENTRO = { ini: MARGEM, fim: MARGEM + BLOCO.length };

function medirSelecoes(n: number) {
  let refazer = 0;
  let saiuDoBloco = 0;
  let descartadas = 0;
  for (let i = 0; i < n; i++) {
    const a = entre(0, TEXTO.length);
    const b = entre(0, TEXTO.length);
    const [ini, fim] = a <= b ? [a, b] : [b, a];
    const ajustada = ajustarAPalavras(TEXTO, ini, fim, 'en');
    const noBloco = ajustada ? limitarAoBloco(ajustada, DENTRO) : null;
    if (!ajustada || !noBloco) {
      // Nada de palavra no trecho (só margem ou vão): descartada de propósito, não é "refazer" se o gesto não tocou texto.
      const tocouTexto = /[\p{L}\p{N}]/u.test(TEXTO.slice(ini, fim));
      if (tocouTexto) refazer++;
      else descartadas++;
      continue;
    }
    if (noBloco.ini < DENTRO.ini || noBloco.fim > DENTRO.fim) saiuDoBloco++;
    // Borda de palavra: o início cai numa letra (ou pontuação colada) e o fim também; nada de meia palavra.
    const ini0 = TEXTO[noBloco.ini];
    const fim0 = TEXTO[noBloco.fim - 1];
    const meiaPalavraNoInicio =
      noBloco.ini > 0 && /[\p{L}\p{N}]/u.test(TEXTO[noBloco.ini - 1]) && /[\p{L}\p{N}]/u.test(ini0);
    const meiaPalavraNoFim =
      /[\p{L}\p{N}]/u.test(fim0) && noBloco.fim < TEXTO.length && /[\p{L}\p{N}]/u.test(TEXTO[noBloco.fim]);
    if (meiaPalavraNoInicio || meiaPalavraNoFim) refazer++;
  }
  return { n, refazer, saiuDoBloco, descartadas };
}

/* ───────── B: balão ───────── */
function medirBalao(n: number) {
  let sobreposicoes = 0;
  let semEspaco = 0;
  const areas = [
    { x0: 0, y0: 56, x1: 390, y1: 760 }, // celular em pé
    { x0: 0, y0: 56, x1: 844, y1: 340 }, // celular deitado
    { x0: 0, y0: 64, x1: 1280, y1: 760 }, // desktop
  ];
  for (let i = 0; i < n; i++) {
    const area = areas[i % areas.length];
    const rect = {
      x: entre(area.x0, area.x1 - 20),
      y: entre(area.y0, area.y1 - 18),
      w: entre(20, 320),
      h: entre(16, 80),
    };
    rect.w = Math.min(rect.w, area.x1 - rect.x);
    rect.h = Math.min(rect.h, area.y1 - rect.y);
    const balao = { w: entre(160, 420), h: entre(60, 360) };
    const colunas = (i % 2 === 0 ? 1 : 2) as 1 | 2;
    const meio = (area.x0 + area.x1) / 2;
    const coluna = colunas === 1 ? area : rect.x + rect.w / 2 < meio ? { ...area, x1: meio } : { ...area, x0: meio };
    const p = posicionarBalao(rect, balao, area, coluna);
    if (p.alturaMax < 40) semEspaco++;
    if (sobrepoe({ x: p.x, y: p.y, w: p.largura, h: p.alturaMax }, rect)) sobreposicoes++;
  }
  return { n, sobreposicoes, semEspaco };
}

/* ───────── C: destaque de 5 mil palavras ───────── */
function medirDestaque(rodadas: number) {
  const texto = Array.from({ length: 5000 }, (_, i) => `palavra${i % 700}`).join(' ');
  const fonte = { caderno: null, forcas: null, marcadas: null };
  const tempos: number[] = [];
  let pintadas = 0;
  for (let r = 0; r < rodadas; r++) {
    const t0 = performance.now();
    const palavras = palavrasDoCapitulo(texto, 'en');
    const memo = new Map<string, ReturnType<typeof infoDaPalavra>>();
    pintadas = 0;
    for (const p of palavras) {
      let info = memo.get(p.chave);
      if (!info) memo.set(p.chave, (info = infoDaPalavra(fonte, [p.chave], 'en', 0.4)));
      if (classeDoDestaque(info)) pintadas++;
    }
    tempos.push(performance.now() - t0);
  }
  const o = [...tempos].sort((a, b) => a - b);
  const q = (p: number) => o[Math.min(o.length - 1, Math.ceil((p / 100) * o.length) - 1)];
  return { rodadas, palavras: 5000, pintadas, p50: q(50), p95: q(95), max: o[o.length - 1] };
}

const a = medirSelecoes(600);
const b = medirBalao(20_000);
const c = medirDestaque(60);

const pct = (x: number, n: number) => `${((100 * x) / n).toFixed(2).replace('.', ',')}%`;
const linhas = [
  [
    'A',
    'Seleções que exigem refazer (gestos sintéticos)',
    `${a.refazer} de ${a.n} (${pct(a.refazer, a.n)}); ${a.descartadas} caíram só em margem/vão e foram descartadas`,
    '<= 5%',
    a.refazer / a.n <= 0.05,
  ],
  ['A', 'Seleção que sai do bloco sem intenção', `${a.saiuDoBloco} de ${a.n}`, '0', a.saiuDoBloco === 0],
  [
    'B',
    'Balão sobrepondo o trecho (casos aleatórios)',
    `${b.sobreposicoes} de ${b.n} (${b.semEspaco} sem espaço útil: o balão rola, não cobre)`,
    '0',
    b.sobreposicoes === 0,
  ],
  [
    'C',
    'Pintar uma seção de 5 mil palavras (parte pura)',
    `p50 ${c.p50.toFixed(1)} ms, p95 ${c.p95.toFixed(1)} ms, máx ${c.max.toFixed(1)} ms (${c.rodadas} rodadas, Node)`,
    '<= 50 ms',
    c.p95 <= 50,
  ],
] as const;

if (process.argv.includes('--md')) {
  console.log('| Fatia | Métrica | Medido | Meta | Passou |');
  console.log('| ----- | ------- | ------ | ---- | ------ |');
  for (const [f, m, v, meta, ok] of linhas) console.log(`| ${f} | ${m} | ${v} | ${meta} | ${ok ? 'sim' : 'NÃO'} |`);
} else {
  for (const [f, m, v, meta, ok] of linhas) console.log(`${ok ? 'OK ' : 'FALHOU'} [${f}] ${m}: ${v} (meta ${meta})`);
}
process.exit(linhas.every((l) => l[4]) ? 0 : 1);

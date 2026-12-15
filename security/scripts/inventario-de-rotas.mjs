#!/usr/bin/env node
/**
 * INVENTÁRIO DA SUPERFÍCIE HTTP (auditoria F0) — gerado a partir do CÓDIGO, sem subir o servidor.
 *
 * Uso:  node security/scripts/inventario-de-rotas.mjs > security/attack-surface.md
 *       node security/scripts/inventario-de-rotas.mjs --json   (a tabela em JSON, para F1–F4)
 *
 * O que ele lê:
 *   - `server/http/app.ts`: a ORDEM da montagem (o que vem antes do `authMiddleware` é público), os
 *     limitadores e guardas montados por prefixo, e as rotas registradas direto no `app`;
 *   - `server/routes/**` (+ `server/audio/loopback.ts`): cada `xRouter.<verbo>('<caminho>', ...)`, os
 *     sub-routers (`xRouter.use('/p', yRouter)`) e os middlewares de prefixo dentro do router;
 *   - o corpo do handler (até a próxima rota do arquivo) e, quando o handler é um identificador importado,
 *     a função exportada no módulo de origem — é dali que saem validação (zod), papel, flags, cota e dono;
 *   - `tests/seguranca/matriz-de-rotas.test.ts`: a allowlist `PUBLICAS_POR_DESENHO`, que é a
 *     justificativa escrita de cada rota pública (rota pública fora dela sai "SEM JUSTIFICATIVA").
 *
 * É HEURÍSTICO (regex sobre o texto): serve para ninguém esquecer uma rota e para apontar onde olhar. A
 * fonte de verdade sobre público × privado continua sendo a matriz em tempo de execução
 * (`MATRIZ=1 npx vitest run tests/seguranca/matriz-de-rotas.test.ts`); o F0 confere as duas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ler = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
/** O texto com os comentários trocados por espaço (as quebras de linha ficam: os números de linha não mudam). */
const apagarComentarios = (t) =>
  t
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length));
const linhaDe = (texto, idx) => texto.slice(0, idx).split('\n').length;

/** Do `(` em `abre` até o `)` que fecha, respeitando strings, template e comentários. */
function argumentos(texto, abre) {
  let prof = 0;
  let i = abre;
  let str = null;
  for (; i < texto.length; i++) {
    const c = texto[i];
    const prox = texto[i + 1];
    if (str) {
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === str) str = null;
      continue;
    }
    if (c === '/' && prox === '/') {
      i = texto.indexOf('\n', i);
      if (i < 0) break;
      continue;
    }
    if (c === '/' && prox === '*') {
      i = texto.indexOf('*/', i + 2) + 1;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      str = c;
      continue;
    }
    if (c === '(' || c === '[' || c === '{') prof++;
    if (c === ')' || c === ']' || c === '}') {
      prof--;
      if (prof === 0) return texto.slice(abre + 1, i);
    }
  }
  return texto.slice(abre + 1);
}

/** Divide os argumentos de uma chamada nas vírgulas de profundidade zero. */
function argumentosDeTopo(args) {
  const partes = [];
  let prof = 0;
  let str = null;
  let ini = 0;
  const t = args.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (str) {
      if (c === '\\') i++;
      else if (c === str) str = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') str = c;
    else if ('([{'.includes(c)) prof++;
    else if (')]}'.includes(c)) prof--;
    else if (c === ',' && prof === 0) {
      partes.push(t.slice(ini, i));
      ini = i + 1;
    }
  }
  partes.push(t.slice(ini));
  return partes.filter((p) => p.trim());
}

const semComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1');
const literaisDeCaminho = (s) => [...semComentarios(s).matchAll(/['"`](\/[^'"`]*)['"`]/g)].map((m) => m[1]);

/* ───────────────────────── 1. a montagem (app.ts) ───────────────────────── */

const APP = 'server/http/app.ts';
const app = apagarComentarios(ler(APP));
const idxAuth = app.indexOf("app.use('/api', opcoes.autenticacao ?? authMiddleware)");
if (idxAuth < 0) throw new Error('não achei a montagem do authMiddleware em app.ts');
const linhaDoAuth = linhaDe(app, idxAuth);

/** Rótulo legível de um middleware de prefixo. */
function rotuloDoMiddleware(args) {
  const s = semComentarios(args).trim();
  const metrica = s.match(/createDbRateLimitStore\((METRIC_\w+)\)/) ?? s.match(/metric:\s*(METRIC_\w+)/);
  const limite = s.match(/(?:limit|teto):\s*(\d+)/);
  const janela = s.match(/(?:windowMs|janelaMs):\s*([\d_* ]+)/);
  const seg = janela ? Math.round(Function(`return ${janela[1].replace(/_/g, '')}`)() / 1000) : null;
  if (/^(rateLimit|criarLimitadorDeFalhas)\(\{/.test(s) && metrica)
    return `${s.startsWith('criar') ? 'criarLimitadorDeFalhas (só 401 com credencial)' : 'rateLimit'} ${limite?.[1] ?? '?'}/${seg ?? '?'}s (${metrica[1]}, banco)`;
  if (/^helmet\(/.test(s)) return 'helmet (CSP de diretivasDeCsp)';
  if (/^\(?_?req\w*\s*,|^\([^)]*\)\s*=>/.test(s)) {
    if (/CABECALHO_DA_VERSAO/.test(s)) return 'cabeçalho x-babel-versao';
    if (/status\(403\)/.test(s)) return 'stub 403 (captura de áudio indisponível no hospedado)';
    if (/rota_inexistente/.test(s)) return '404 JSON da API';
    return 'middleware inline';
  }
  if (/authMiddleware/.test(s)) return 'authMiddleware (JWT Supabase)';
  const chamada = s.match(/^([a-zA-Z_]\w*)\s*\(/);
  if (chamada) return `${chamada[1]}()`;
  return s.split(/\s/)[0];
}

/** Verbos que cada limitador conta (marcarVerbos/skip em app.ts e limitesDeLeitura.ts). */
const SO_ESCRITA = /^(writeLimiter|loteDeImportLimiter|remapearAnkiLimiter)/;
const SO_LEITURA = /^(limitadorDeLeitura|limitadorDoPlacar)/;

/** Faixas de texto sob `if (authRequired())` (bloco com chaves ou um único comando). */
const faixasDoModoPublico = [...app.matchAll(/if \(authRequired\(\)\)\s*/g)].map((m) => {
  const ini = m.index + m[0].length;
  if (app[ini] === '{') return [ini, ini + argumentos(app, ini).length + 1];
  return [ini, app.indexOf('\n', ini)];
});
const dentroDeModoPublico = (idx) => faixasDoModoPublico.some(([a, b]) => idx >= a && idx <= b);

const montagens = []; // { prefixos, routers[], linha, publica, condicional }
const guardas = []; // { prefixos, rotulo, linha, condicional }
const rotasDiretas = []; // { metodo, caminho, linha, handler }

const reApp = /\bapp\.(use|get|post|put|patch|delete|all)\(/g;
for (const m of app.matchAll(reApp)) {
  const verbo = m[1];
  const abre = m.index + m[0].length - 1;
  const args = argumentos(app, abre);
  const linha = linhaDe(app, m.index);
  const condicional = dentroDeModoPublico(m.index) ? 'modo público' : '';
  const partes = argumentosDeTopo(args);
  const primeiro = partes[0]?.trim() ?? '';
  const espalhado = primeiro.match(/^\[\.\.\.(\w+)\]$/);
  const caminhos = espalhado ? [`<${espalhado[1]}>`] : /^[['"`]/.test(primeiro) ? literaisDeCaminho(primeiro) : [];
  const resto = partes.slice(caminhos.length ? 1 : 0).join(',');
  if (verbo === 'use') {
    const routers = [...args.matchAll(/capturarAssincrono\((\w+Router)\)/g)].map((x) => x[1]);
    if (routers.length) {
      const extras = argumentosDeTopo(resto)
        .map((x) => x.trim())
        .filter((x) => !/capturarAssincrono/.test(x));
      montagens.push({ prefixos: caminhos, routers, linha, publica: linha < linhaDoAuth, extras: extras.join(',') });
      for (const e of extras)
        guardas.push({ prefixos: caminhos, rotulo: `${e} [montagem]`, linha: linha - 0.5, condicional });
    } else {
      guardas.push({
        prefixos: caminhos.length ? caminhos : [''],
        rotulo: rotuloDoMiddleware(resto),
        linha,
        condicional,
      });
    }
  } else if (/authMiddleware/.test(resto)) {
    /* `app.post('/api/rank/:jogo', authMiddleware, exigirAdultoDeclarado)`: guarda, não rota terminal. */
    guardas.push({
      prefixos: caminhos,
      rotulo: `${verbo.toUpperCase()}: ${argumentosDeTopo(resto)
        .map((x) => x.trim())
        .join(' + ')}`,
      linha,
      condicional,
    });
  } else {
    rotasDiretas.push({
      metodo: verbo.toUpperCase(),
      caminho: caminhos[0],
      linha,
      handler: resto.trim(),
      publica: linha < linhaDoAuth,
    });
  }
}

/* ───────────────────────── 2. os routers ───────────────────────── */

const ARQUIVOS_DE_ROTA = [
  ...fs
    .readdirSync(path.join(RAIZ, 'server/routes'))
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    .map((f) => `server/routes/${f}`),
  'server/audio/loopback.ts',
];

const routerDoArquivo = new Map(); // nome do router -> arquivo
const rotasPorRouter = new Map(); // nome -> [{metodo, caminho, linha, args, corpo, arquivo}]
const subRouters = new Map(); // pai -> [{prefixo, filho}]
const middlewaresDeRouter = new Map(); // nome -> [{prefixo, texto, linha}]

for (const arq of ARQUIVOS_DE_ROTA) {
  const texto = apagarComentarios(ler(arq));
  for (const m of texto.matchAll(/export const (\w+Router) = Router\(\)/g)) routerDoArquivo.set(m[1], arq);
  const chamadas = [...texto.matchAll(/^\s*(\w+Router)\.(get|post|put|patch|delete|all|use)\(/gm)];
  chamadas.forEach((m, i) => {
    const [, router, verbo] = m;
    const abre = m.index + m[0].length - 1;
    const args = argumentos(texto, abre);
    const linha = linhaDe(texto, m.index + m[0].indexOf(router));
    const fim = i + 1 < chamadas.length ? chamadas[i + 1].index : texto.length;
    const corpo = texto.slice(m.index, fim);
    if (verbo === 'use') {
      const lit = args.match(/^\s*['"](\/[^'"]*)['"]\s*,/);
      const filho = args.match(/^\s*(?:['"][^'"]*['"]\s*,\s*)?(\w+Router)\s*$/);
      if (filho) {
        const l = subRouters.get(router) ?? [];
        l.push({ prefixo: lit?.[1] ?? '', filho: filho[1] });
        subRouters.set(router, l);
      } else {
        const l = middlewaresDeRouter.get(router) ?? [];
        l.push({ prefixo: lit?.[1] ?? '', texto: args, linha, arquivo: arq });
        middlewaresDeRouter.set(router, l);
      }
      return;
    }
    const caminho = args.match(/^\s*['"`]([^'"`]*)['"`]/)?.[1];
    if (caminho === undefined) return;
    const l = rotasPorRouter.get(router) ?? [];
    l.push({ metodo: verbo.toUpperCase(), caminho, linha, args, corpo, arquivo: arq });
    rotasPorRouter.set(router, l);
  });
}

/** Corpo de um identificador importado (o handler `llmChatProxy` mora em `server/ai/...`). */
const cacheDeResolvidos = new Map();
function resolverIdentificador(nome, arqDeOrigem, profundidade = 0) {
  const chave = `${arqDeOrigem}#${nome}`;
  if (cacheDeResolvidos.has(chave)) return cacheDeResolvidos.get(chave);
  cacheDeResolvidos.set(chave, null);
  const texto = ler(arqDeOrigem);
  let alvoArq = arqDeOrigem;
  const imp = [...texto.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)].find((m) =>
    m[1].split(',').some(
      (p) =>
        p
          .trim()
          .split(/\s+as\s+/)
          .at(-1) === nome,
    ),
  );
  if (imp) {
    const base = path.join(path.dirname(arqDeOrigem), imp[2]);
    const cand = [`${base}.ts`, `${base}/index.ts`, `${base}.tsx`].find((c) => fs.existsSync(path.join(RAIZ, c)));
    if (!cand) return null;
    alvoArq = path.normalize(cand);
  }
  const alvo = ler(alvoArq);
  const re = new RegExp(`(?:export\\s+)?(?:async\\s+)?(?:function\\s+${nome}\\b|const\\s+${nome}\\b)`);
  const m = re.exec(alvo);
  if (!m) return null;
  const resto = alvo.slice(m.index);
  const proxTopo = resto.slice(1).search(/\n(?:export |function |const |async function )/);
  const corpo = resto.slice(0, proxTopo < 0 ? 12000 : proxTopo + 1).slice(0, 12000);
  const res = { arquivo: alvoArq, linha: linhaDe(alvo, m.index), corpo };
  cacheDeResolvidos.set(chave, res);
  if (profundidade === 0) return res;
  return res;
}

/* ───────────────────────── 3. caminhos completos ───────────────────────── */

const juntar = (a, b) => {
  const s = `${a}/${b}`.replace(/\/+/g, '/');
  return s.length > 1 ? s.replace(/\/$/, '') : s;
};

const inventario = [];
function expandir(router, prefixo, montagem, middlewaresHerdados) {
  const mws = [
    ...middlewaresHerdados,
    ...(middlewaresDeRouter.get(router) ?? []).map((m) => ({ ...m, prefixo: juntar(prefixo, m.prefixo) })),
  ];
  for (const r of rotasPorRouter.get(router) ?? []) {
    inventario.push({ ...r, caminho: juntar(prefixo, r.caminho), router, montagem, middlewares: mws });
  }
  for (const s of subRouters.get(router) ?? []) expandir(s.filho, juntar(prefixo, s.prefixo), montagem, mws);
}
for (const mt of montagens) for (const p of mt.prefixos) for (const r of mt.routers) expandir(r, p, mt, []);
for (const d of rotasDiretas) {
  inventario.push({
    metodo: d.metodo,
    caminho: d.caminho,
    linha: d.linha,
    args: d.handler,
    corpo: d.handler,
    arquivo: APP,
    router: '(app)',
    montagem: { linha: d.linha, publica: d.publica, extras: d.handler },
    middlewares: [],
  });
}

/* ───────────────────────── 4. análise de cada rota ───────────────────────── */

/** Justificativas escritas das rotas públicas — a allowlist do teste da matriz. */
function justificativasPublicas() {
  const t = ler('tests/seguranca/matriz-de-rotas.test.ts');
  const mapa = {};
  const ini = t.indexOf('{', t.indexOf('const PUBLICAS_POR_DESENHO'));
  const corpo = argumentos(`(${t.slice(ini)}`, 0);
  for (const m of corpo.matchAll(/'([A-Z]+ \/[^']+)':\s*\n?\s*'((?:[^'\\]|\\.)*)'/g)) mapa[m[1]] = m[2];
  return mapa;
}
const JUSTIFICATIVAS = justificativasPublicas();

const prefixoCasa = (pref, caminho) => pref === '' || caminho === pref || caminho.startsWith(`${pref}/`);

function ehSensivelAal2(metodo, c) {
  const escreve = !['GET', 'HEAD', 'OPTIONS'].includes(metodo);
  if (c.startsWith('/api/billing/') && !c.startsWith('/api/billing/webhook/')) return escreve;
  if (c === '/api/me') return metodo === 'DELETE';
  if (c === '/api/me/exportar') return true;
  if (c.startsWith('/api/ai/credentials')) return escreve;
  return c.startsWith('/api/admin');
}

const uniq = (a) => [...new Set(a)];

function analisar(r) {
  const extrasDoHandler = [];
  /* identificadores nos args (middlewares e handler nomeado) */
  const ids = [...semComentarios(r.args).matchAll(/(?:^|,)\s*([a-zA-Z_]\w*)\s*(?:\(([^()]*)\))?\s*(?=,|$)/g)].map(
    (m) => m[1],
  );
  for (const id of ids) {
    if (['async', 'req', 'res'].includes(id)) continue;
    const res = resolverIdentificador(id, r.arquivo);
    if (res) extrasDoHandler.push(res);
  }
  const mwsDoRouter = r.middlewares.filter((m) => prefixoCasa(m.prefixo, r.caminho));
  const texto = semComentarios(
    [r.args, r.corpo, ...extrasDoHandler.map((e) => e.corpo), ...mwsDoRouter.map((m) => m.texto)].join('\n'),
  );

  /* guardas de prefixo do app.ts que alcançam a rota (montadas ANTES do router) */
  const guardasDoApp = guardas
    .filter((g) => g.linha < r.montagem.linha && g.prefixos.some((p) => prefixoCasa(p, r.caminho)))
    .filter((g) => !(g.linha > linhaDoAuth && r.montagem.publica));
  const nomes = guardasDoApp
    .map((g) => g.rotulo)
    .filter((n) => !(SO_ESCRITA.test(n) && ['GET', 'HEAD'].includes(r.metodo)))
    .filter((n) => !(SO_LEITURA.test(n) && !['GET', 'HEAD'].includes(r.metodo)))
    .filter((n) => !(/^POST: /.test(n) && r.metodo !== 'POST'))
    .filter((n) => !n.startsWith('criarLimitadorDeFalhas'));
  const escrita = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.metodo);

  /* autenticação */
  let auth = r.montagem.publica ? 'nenhuma' : 'sessão (JWT Supabase)';
  if (r.caminho.startsWith('/api/billing/webhook')) auth = 'webhook-token (asaas-access-token, tempo constante)';
  else if (r.caminho.startsWith('/api/ops')) auth = 'bearer OPS_SAUDE_TOKEN (tempo constante)';
  else if (r.caminho.startsWith('/api/rank') && r.metodo === 'POST')
    auth = 'sessão (auth próprio no app.ts) + adulto declarado';
  else if (r.caminho === '/api/flags') auth = 'opcional (token só define o plano)';
  if (/turnstile/i.test(texto)) auth += ' + turnstile';
  if (!r.montagem.publica && ehSensivelAal2(r.metodo, r.caminho))
    auth += r.caminho.startsWith('/api/admin') ? ' + AAL2 obrigatório' : ' + AAL2 se 2FA';

  /* papel */
  const papeis = uniq(
    [...semComentarios(r.args).matchAll(/requireRole\(([^)]*)\)/g)].map((m) => m[1].replace(/['"\s]/g, '')),
  );
  const adulto =
    /exigirAdulto\w*|adultoDeclarado|ehAdulto\w*|exigirAdultoDeclarado/.test(texto) ||
    (r.caminho.startsWith('/api/rank') && r.metodo === 'POST');
  const papel = [
    papeis.length ? `role ∈ {${papeis.join(' | ')}}` : '',
    adulto ? 'adulto declarado' : '',
    !r.montagem.publica && escrita
      ? nomes.includes('exigirContaParaEscrever')
        ? 'não-convidado'
        : 'não-convidado*'
      : '',
  ]
    .filter(Boolean)
    .join('; ');

  /* plano / cota / flag */
  const flags = uniq([
    ...[...texto.matchAll(/flagLigada\w*\(\s*(?:req\s*,\s*)?['"](\w+)['"]/g)].map((m) => m[1]),
    ...[...texto.matchAll(/\b(FLAG_[A-Z0-9_]+)\b/g)].map((m) => m[1]),
    ...[...texto.matchAll(/exigirFlag\w*\b/g)].map((m) => m[0]),
  ]);
  const cota = uniq(
    [
      ...texto.matchAll(
        /\b(reservar\w*|consumir\w*|cota\w*|Cota\w*|entitlements?\w*|planoD\w+|exigirPlano\w*|orcamento\w*|portaoDe\w+|tetoDo(?:Mes|Dia|Plano)\w*|tetoDeGasto|creditosD\w+|minutos\w*Restantes|gastar\w*|planoPermite\w*)\b/g,
      ),
    ].map((m) => m[1]),
  ).slice(0, 5);
  const planoCota = [
    flags.length ? `flag: ${flags.join(', ')}` : '',
    cota.length ? `cota/plano: ${cota.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  /* rate limit */
  const doApp = nomes.filter((n) => /limit|Limit|teto|Teto|rateLimit|Limitador/.test(n));
  const naRota = uniq(
    [...semComentarios(r.args).matchAll(/\b(teto\w+|limitador\w*|\w*Limiter|rateLimit)\b/g)].map((m) => m[1]),
  );
  const dentro = uniq(
    [...texto.matchAll(/\b(criarLimitador\w*|limitador\w+|tetoDe\w+|tetoDo\w+)\s*\(/g)].map((m) => m[1]),
  );
  const rate = [
    ...doApp.map((n) => (n.endsWith('[montagem]') ? n : `${n} [app]`)),
    ...naRota.map((n) => `${n} [rota]`),
    ...dentro.filter((d) => !naRota.includes(d)).map((n) => `${n}() [handler]`),
  ];
  const rateTxt = rate.length ? uniq(rate).join('; ') : 'NENHUM';

  /* validação */
  const schemas = uniq([
    ...[...texto.matchAll(/parseOr400\(\s*([\w.]+)/g)].map((m) => m[1]),
    ...[...texto.matchAll(/([\w.]+)\.(?:safeParse|parse)\(/g)]
      .map((m) => m[1])
      .filter((n) => !/^(JSON|Number|Date|URL|path|z\.\w+)$/.test(n)),
  ]);
  const zodInline = /\bz\.(object|string|enum|array|number|coerce)\(/.test(texto);
  const temEntrada = escrita || /:\w+/.test(r.caminho) || /req\.query/.test(texto);
  const manuais = uniq(
    [...texto.matchAll(/\b(validar\w+|lerPedido\w*|ler\w*(?:Relatorio|Lote|Corpo)\w*|menorDoGrupoOuErro)\s*\(/g)].map(
      (m) => m[1],
    ),
  ).slice(0, 3);
  const coercao =
    /(?:Number|String|Math\.\w+)\(\s*(?:req\.(?:query|params|body)|corpo\.|bruto)/.test(texto) ||
    /typeof bruto === 'string'/.test(texto);
  let validacao = schemas.length ? `zod: ${schemas.join(', ')}` : zodInline ? 'zod inline' : '';
  if (!validacao && manuais.length) validacao = `validador próprio: ${manuais.join(', ')}`;
  else if (!validacao && coercao) validacao = 'coerção/teto manual (Number/String + clamp)';
  if (!validacao)
    validacao = temEntrada
      ? /req\.body|req\.query|req\.params/.test(texto)
        ? 'MANUAL/NENHUMA (conferir)'
        : 'sem entrada lida'
      : 'sem entrada';

  /* dono do recurso */
  const params = [...r.caminho.matchAll(/:(\w+)/g)].map((m) => m[1]);
  const usaUser = /req\.userId|userIdDe|getUserId|\buserId\b/.test(texto);
  const ajudantes = uniq(
    [
      ...texto.matchAll(
        /\b(\w*DoUsuario|\w*DaConta|menorDoGrupoOuErro|membroVigente|responsavelVigente|pedidoDaConta|cartaoDoDono\w*|deckDoUsuario|autorizarPagamento)\b/g,
      ),
    ].map((m) => m[1]),
  ).slice(0, 4);
  let dono;
  if (r.montagem.publica) dono = 'n/a (sem identidade)';
  else if (papeis.length) dono = 'cross-tenant por desenho (admin)';
  else if (params.length && !usaUser) dono = `VERIFICAR: :${params.join(', :')} sem req.userId no handler`;
  else if (params.length)
    dono = `req.userId + :${params.join(', :')}${ajudantes.length ? ` (${ajudantes.join(', ')})` : ''}`;
  else if (usaUser) dono = `escopo req.userId${ajudantes.length ? ` (${ajudantes.join(', ')})` : ''}`;
  else dono = 'sem recurso por usuário';

  const justificativa = r.montagem.publica
    ? (JUSTIFICATIVAS[`${r.metodo} ${r.caminho.replace(/\/:(\w+)/g, '/:$1')}`] ?? 'SEM JUSTIFICATIVA')
    : '';

  const handlers = extrasDoHandler.map((e) => `${e.arquivo}:${e.linha}`);
  return {
    metodo: r.metodo,
    caminho: r.caminho,
    auth,
    papel: papel || '—',
    planoCota: planoCota || '—',
    rateLimit: rateTxt,
    validacao,
    dono,
    local: `${r.arquivo}:${r.linha}`,
    handlers,
    publica: r.montagem.publica,
    escrita,
    justificativa,
    guardasDoApp: guardasDoApp.map((g) => `${g.rotulo}@app.ts:${g.linha}`),
  };
}

for (const r of inventario)
  if (r.caminho === undefined) console.error('SEM CAMINHO', r.arquivo, r.linha, r.args.slice(0, 80));
const linhas = inventario
  .filter((r) => r.caminho !== undefined)
  .map(analisar)
  .sort((a, b) => a.caminho.localeCompare(b.caminho) || a.metodo.localeCompare(b.metodo));

/* ───────────────────────── 5. saída ───────────────────────── */

if (process.argv.includes('--json')) {
  process.stdout.write(`${JSON.stringify({ linhaDoAuth, guardas, rotas: linhas }, null, 2)}\n`);
  process.exit(0);
}

/* Barra invertida primeiro: senão um `\|` no texto vira `\\|` e quebra a célula (CodeQL js/incomplete-sanitization). */
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const out = [];
out.push(
  '<!-- GERADO por security/scripts/inventario-de-rotas.mjs — não edite a tabela à mão; a seção "Conferência manual" é escrita à mão em security/attack-surface.manual.md e anexada. -->',
);
out.push('# Superfície de ataque HTTP do Frasy (F0)');
out.push('');
out.push(
  `Gerado a partir do código (\`server/http/app.ts\`, \`server/routes/**\`, \`server/audio/loopback.ts\`). \`authMiddleware\` montado em \`${APP}:${linhaDoAuth}\`: tudo o que é montado antes é público.`,
);
out.push('');
out.push(
  `Total: **${linhas.length} rotas Express** (${linhas.filter((l) => l.publica).length} públicas, ${linhas.filter((l) => !l.publica).length} atrás de sessão), mais as rotas do Worker, do site estático e do Worker de anúncios (seção ao final).`,
);
out.push('');
out.push(
  'Legenda: `[app]` = limitador montado por prefixo em `app.ts`; `[rota]` = middleware na declaração da rota; `[handler]` = teto chamado dentro do handler. "não-convidado" = `exigirContaParaEscrever` (o convidado anônimo só escreve em STT/MT/feedback/tutor/exclusão). Toda rota privada passa também por `portaDoCadastro` e `versaoDaChaveNaRequisicao`. `*` = conferir.',
);
out.push('');
out.push('## Guardas montadas por prefixo em `server/http/app.ts`');
out.push('');
out.push('| linha | prefixos | guarda | condição |');
out.push('| --- | --- | --- | --- |');
for (const g of guardas)
  out.push(
    `| ${g.linha} | ${esc(g.prefixos.join(', '))} | ${esc(g.rotulo)} | ${g.linha < linhaDoAuth ? 'antes do auth' : 'depois do auth'}${g.condicional ? `, ${g.condicional}` : ''} |`,
  );
out.push('');
out.push('## Rotas públicas (sem sessão) e justificativa');
out.push('');
out.push(
  '| método | caminho | auth | rate limit | validação | justificativa (allowlist de `tests/seguranca/matriz-de-rotas.test.ts`) | arquivo:linha |',
);
out.push('| --- | --- | --- | --- | --- | --- | --- |');
for (const l of linhas.filter((x) => x.publica))
  out.push(
    `| ${l.metodo} | \`${l.caminho}\` | ${esc(l.auth)} | ${esc(l.rateLimit)} | ${esc(l.validacao)} | ${esc(l.justificativa)} | ${l.local} |`,
  );
out.push('');
out.push('## Todas as rotas Express');
out.push('');
out.push(
  '| método | caminho | auth | papel | plano/cota/flag | rate limit | validação | dono do recurso | arquivo:linha | handler resolvido |',
);
out.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const l of linhas)
  out.push(
    `| ${l.metodo} | \`${l.caminho}\` | ${esc(l.auth)} | ${esc(l.papel)} | ${esc(l.planoCota)} | ${esc(l.rateLimit)} | ${esc(l.validacao)} | ${esc(l.dono)} | ${l.local} | ${esc(l.handlers.join(', ') || '—')} |`,
  );
out.push('');
const avisos = linhas.filter(
  (l) =>
    /VERIFICAR|MANUAL|SEM JUSTIFICATIVA/.test(`${l.dono} ${l.validacao} ${l.justificativa}`) ||
    (l.escrita && l.rateLimit === 'NENHUM'),
);
out.push('## Pendências que o script não resolve (conferir à mão)');
out.push('');
for (const l of avisos)
  out.push(
    `- \`${l.metodo} ${l.caminho}\` (${l.local}): ${[l.dono.startsWith('VERIFICAR') ? l.dono : '', /MANUAL/.test(l.validacao) ? 'validação não detectada' : '', l.justificativa === 'SEM JUSTIFICATIVA' ? 'pública SEM JUSTIFICATIVA na allowlist' : '', l.escrita && l.rateLimit === 'NENHUM' ? 'escrita sem limitador detectado' : ''].filter(Boolean).join('; ')}`,
  );
out.push('');
/* Conferência com a matriz em execução (security/scripts/matriz-em-execucao.ts), quando a saída existe. */
const MATRIZ = 'security/evidence/F0/matriz/matriz-em-execucao.md';
if (fs.existsSync(path.join(RAIZ, MATRIZ))) {
  const emExecucao = new Map();
  for (const m of ler(MATRIZ).matchAll(/^\| (GET|POST|PUT|PATCH|DELETE|ALL) \| `([^`]+)` \| (PÚBLICA|privada) \|/gm))
    emExecucao.set(`${m[1]} ${m[2]}`, m[3] === 'PÚBLICA');
  const estatico = new Map(linhas.map((l) => [`${l.metodo} ${l.caminho}`, l.publica]));
  const soEstatico = [...estatico.keys()].filter((k) => !emExecucao.has(k));
  const soExecucao = [...emExecucao.keys()].filter((k) => !estatico.has(k));
  const divergentes = [...estatico.keys()].filter((k) => emExecucao.has(k) && emExecucao.get(k) !== estatico.get(k));
  out.push('## Conferência: inventário estático × matriz em execução');
  out.push('');
  out.push(
    `Matriz lida de \`${MATRIZ}\` (${emExecucao.size} rotas, \`criarApp()\` em modo público). Estático: ${estatico.size}.`,
  );
  out.push('');
  out.push(`- Só no estático: ${soEstatico.length ? soEstatico.map((k) => `\`${k}\``).join(', ') : 'nenhuma'}`);
  out.push(`- Só em execução: ${soExecucao.length ? soExecucao.map((k) => `\`${k}\``).join(', ') : 'nenhuma'}`);
  out.push(
    `- Público × privado divergente: ${divergentes.length ? divergentes.map((k) => `\`${k}\``).join(', ') : 'nenhuma'}`,
  );
  out.push('');
}
const manual = path.join(RAIZ, 'security/attack-surface.manual.md');
if (fs.existsSync(manual)) out.push(fs.readFileSync(manual, 'utf8').trimEnd());
process.stdout.write(`${out.join('\n')}\n`);

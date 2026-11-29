/**
 * GERA O ELENCO DE UM LIVRO DO CATÁLOGO (audiolivros F3, tarefa 4.1): quem fala cada frase de cada capítulo, OFFLINE e
 * SEM créditos de API. Só as CLIs locais já logadas: `claude -p` ou `agy -p` (no máximo 3 chamadas ao mesmo tempo,
 * com alarme e retentativa). Texto do CATÁLOGO de domínio público apenas: o script RECUSA livro fora de
 * `public/catalogo/livros.json` e nunca recebe texto de livro de usuário.
 *
 * Saída: `<saida>/elenco/<livro>/<nn>.json` (`ElencoDoCapitulo`, alinhado ao índice da frase do leitor, com o hash do
 * texto) e `<saida>/elenco/<livro>/relatorio.json`. A saída NUNCA fica dentro do repositório.
 *
 * Uso (precisa do `tsx`):
 *   npx tsx scripts/livros/gerar-elenco.mjs --livro <id> --xhtml <cap1.xhtml>[,<cap2.xhtml>…]
 *     [--por claude|agy|nenhum] [--personagens "Ana,Bruno"] [--saida <dir>] [--max-frases <n>]
 *
 * `--por nenhum` só usa a heurística (sem modelo). As personagens vêm da ficha (`public/catalogo/fichas/<id>.json`)
 * ou de `--personagens`. A resposta do modelo passa por `validarMarcacaoDaIa`: nome fora da ficha vira
 * `desconhecido` e o buraco é coberto pela heurística. O PORTÃO do gold set (≥ 90% explícitas, ≥ 75% implícitas)
 * é de `src/core/leitura/elencoDoLivro.ts`; este script não aprova elenco, só o gera.
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { avaliarElencoContraOuro, montarElencoDoCapitulo } from '../../src/core/leitura/elencoDoLivro.ts'
import { frasesDoCapituloEpub } from '../audiolivros/capitulos.mjs'
import { nomeSeguro, pegarOpcao } from '../eval-voz/comum.mjs'

const RAIZ_DO_REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

export const CONCORRENCIA = 3
export const ALARME_MS = 240_000
export const TENTATIVAS = 2
/** Frases por pedido: capítulo longo vai em blocos para a resposta caber e o índice não se perder. */
export const FRASES_POR_PEDIDO = 60

const MODELOS = {
  claude: { cli: 'claude', modelo: 'sonnet' },
  agy: { cli: 'agy', modelo: 'gemini-3.8-flash-medium' },
}
const NOME_DO_IDIOMA = { pt: 'português', en: 'inglês', es: 'espanhol' }
const EMOCOES = 'neutro, feliz, triste, bravo, surpreso, relaxado'

/** O pedido ao modelo: texto numerado (índices LOCAIS do bloco) e a ficha. Nunca o ouro nem dado de pessoa. */
export function promptDoElenco({ idioma, personagens, textos }) {
  const lista = textos.map((t, i) => `${i}: ${t}`).join('\n')
  return `Você marca, frase a frase, QUEM FALA e COM QUE EMOÇÃO num trecho de livro de domínio público, para uma voz sintética dar vozes diferentes às personagens.

Regras:
- "narrador": a frase é narração (inclui fala indireta: "ele disse que viria").
- "personagem": a frase é fala direta (aspas, travessão) de uma personagem. "nome" TEM de ser EXATAMENTE um nome da lista de personagens. NUNCA invente nome nem use outro fora da lista.
- "desconhecido": é fala direta, mas você não consegue dizer quem fala com razoável segurança. Na dúvida, use "desconhecido".
- Um nome DENTRO da fala ("— Ana, venha") é quem ouve, não quem fala.
- "emocao": uma de ${EMOCOES}. Use "neutro" sempre que não houver pista clara no texto; errar para "neutro" é melhor que dramatizar. Narração é "neutro".
- "confianca": 0 a 1 (quão segura é a marcação).
Responda SOMENTE com JSON, sem comentário, no formato:
{"frases":[{"indice":0,"falante":"narrador|personagem|desconhecido","nome":null,"emocao":"neutro","confianca":0.9}]}
Uma entrada por frase, na mesma ordem e com o mesmo índice.

Idioma: ${NOME_DO_IDIOMA[idioma.slice(0, 2)] ?? idioma}
Personagens da ficha: ${JSON.stringify(personagens)}
Frases:
${lista}`
}

/** Extrai o primeiro objeto JSON da resposta (o modelo às vezes embrulha em texto ou cerca de código). */
export function jsonDaResposta(texto) {
  const ini = texto.indexOf('{')
  const fim = texto.lastIndexOf('}')
  if (ini < 0 || fim <= ini) throw new Error('resposta sem JSON')
  return JSON.parse(texto.slice(ini, fim + 1))
}

/** Fila de no máximo `limite` chamadas simultâneas. */
export function criarFila(limite = CONCORRENCIA) {
  let ativos = 0
  const espera = []
  return async function noMaximo(tarefa) {
    if (ativos >= limite) await new Promise((r) => espera.push(r))
    ativos += 1
    try {
      return await tarefa()
    } finally {
      ativos -= 1
      espera.shift()?.()
    }
  }
}

function rodar(comando, argumentos, entrada) {
  return new Promise((resolve, reject) => {
    const p = spawn(comando, argumentos, { stdio: ['pipe', 'pipe', 'pipe'], env: process.env })
    let saida = ''
    let erro = ''
    const alarme = setTimeout(() => {
      p.kill('SIGKILL')
      reject(new Error(`${comando}: alarme de ${ALARME_MS / 1000} s`))
    }, ALARME_MS)
    p.stdout.on('data', (d) => (saida += d))
    p.stderr.on('data', (d) => (erro += d))
    p.on('error', (e) => {
      clearTimeout(alarme)
      reject(e)
    })
    p.on('close', (codigo) => {
      clearTimeout(alarme)
      if (codigo === 0) resolve(saida)
      else reject(new Error(`${comando} saiu com ${codigo}: ${erro.slice(0, 300)}`))
    })
    p.stdin.end(entrada ?? '')
  })
}

/** O `perguntar(prompt)` de uma CLI local. NUNCA usa chave de API: só `claude -p`/`agy -p` logados. */
export function perguntarPorCli(quem, fila = criarFila()) {
  const m = MODELOS[quem]
  if (!m) throw new Error(`--por "${quem}": use claude, agy ou nenhum`)
  return (prompt) =>
    fila(() =>
      m.cli === 'claude'
        ? rodar('claude', ['-p', '--tools', '', '--no-session-persistence', '--model', m.modelo], prompt)
        : rodar('agy', ['-p', prompt, '--model', m.modelo, '--print-timeout', `${ALARME_MS / 1000 - 10}s`], null),
    )
}

/**
 * O elenco de UM capítulo. `perguntar(prompt) → texto` é injetado (CLI no uso real, falso nos testes); `null` =
 * sem modelo, só a heurística. Cada bloco falho depois das retentativas fica sem marcação e a heurística o cobre.
 * @param {{ livroId: string, nn: number, idioma: string, textos: string[], personagens: string[],
 *   perguntar: ((prompt: string) => Promise<string>) | null, tentativas?: number, frasesPorPedido?: number }} e
 */
export async function gerarElencoDoCapitulo(e) {
  const { perguntar, tentativas = TENTATIVAS, frasesPorPedido = FRASES_POR_PEDIDO } = e
  const frases = []
  let blocosFalhos = 0
  if (perguntar) {
    for (let ini = 0; ini < e.textos.length; ini += frasesPorPedido) {
      const bloco = e.textos.slice(ini, ini + frasesPorPedido)
      let json = null
      for (let k = 1; k <= tentativas && !json; k++) {
        try {
          const j = jsonDaResposta(
            await perguntar(promptDoElenco({ idioma: e.idioma, personagens: e.personagens, textos: bloco })),
          )
          if (Array.isArray(j?.frases) && j.frases.length) json = j
        } catch {
          /* tenta de novo; esgotadas as tentativas, a heurística cobre o bloco */
        }
      }
      if (!json) blocosFalhos += 1
      else for (const f of json.frases) if (Number.isInteger(f?.indice)) frases.push({ ...f, indice: f.indice + ini })
    }
  }
  const r = await montarElencoDoCapitulo({
    livroId: e.livroId,
    nn: e.nn,
    idioma: e.idioma,
    textos: e.textos,
    personagens: e.personagens,
    bruto: perguntar ? { frases } : null,
  })
  return { ...r, blocosFalhos }
}

/**
 * O PORTÃO DO GOLD SET (tarefa 4.2): roda o modelo sobre as passagens do ouro (texto ORIGINAL escrito para o teste,
 * nunca livro protegido nem dado de pessoa) e mede a atribuição de falante por idioma contra
 * `LIMIARES_DO_GOLD_SET`. `ouro` = `{ passagens: [{ idioma, personagens, frases: [{ texto, falante, pistaFalante }] }] }`.
 * Devolve `{ [idioma]: AvaliacaoDoElenco }`. Abaixo do limiar (ou amostra curta) o livro daquele idioma fica só com
 * o narrador (`livroFicaComElenco`).
 * @param {{ ouro: { passagens: any[] }, perguntar: ((prompt: string) => Promise<string>) | null }} e
 */
export async function avaliarOuro({ ouro, perguntar }) {
  const porIdioma = {}
  for (const [pi, p] of ouro.passagens.entries()) {
    const textos = p.frases.map((f) => f.texto)
    const r = await gerarElencoDoCapitulo({
      livroId: `ouro-${p.id ?? pi}`,
      nn: 1,
      idioma: p.idioma,
      textos,
      personagens: p.personagens,
      perguntar,
    })
    const a = (porIdioma[p.idioma] ??= { ouro: [], dado: [] })
    p.frases.forEach((f, i) => {
      a.ouro.push({ falante: f.falante, pista: f.pistaFalante })
      a.dado.push(r.elenco.frases[i])
    })
  }
  return Object.fromEntries(
    Object.entries(porIdioma).map(([idioma, a]) => [idioma, avaliarElencoContraOuro(idioma, a.ouro, a.dado)]),
  )
}

/* ─────────────────────────── CLI ─────────────────────────── */

function pastaDeSaida(saida) {
  const destino = path.resolve(
    saida ??
      (process.env.CLAUDE_JOB_DIR
        ? path.join(process.env.CLAUDE_JOB_DIR, 'tmp', 'elenco')
        : path.join(tmpdir(), 'elenco')),
  )
  const rel = path.relative(RAIZ_DO_REPO, destino)
  if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)))
    throw new Error(`a pasta de saída não pode ficar dentro do repositório: ${destino}`)
  return destino
}

function livroDoCatalogo(id) {
  const catalogo = JSON.parse(readFileSync(path.join(RAIZ_DO_REPO, 'public/catalogo/livros.json'), 'utf8'))
  const lista = Array.isArray(catalogo) ? catalogo : (catalogo.livros ?? [])
  const livro = lista.find((l) => l.id === id)
  if (!livro)
    throw new Error(`--livro "${id}" não está em public/catalogo/livros.json (só o catálogo de domínio público)`)
  return livro
}

function personagensDaFicha(id) {
  const arquivo = path.join(RAIZ_DO_REPO, 'public/catalogo/fichas', `${id}.json`)
  if (!existsSync(arquivo)) return []
  const ficha = JSON.parse(readFileSync(arquivo, 'utf8'))
  return (ficha.personagens ?? []).map((p) => p?.nome).filter((n) => typeof n === 'string' && n.trim())
}

async function main() {
  const argv = process.argv.slice(2)
  const ouroArq = pegarOpcao(argv, 'ouro')
  if (ouroArq) {
    /* Modo portão: `--ouro <ouro.json> [--por claude|agy|nenhum] [--saida <dir>]` grava `avaliacao.json`. */
    const por = pegarOpcao(argv, 'por') ?? 'claude'
    const ouro = JSON.parse(readFileSync(ouroArq, 'utf8'))
    const r = await avaliarOuro({ ouro, perguntar: por === 'nenhum' ? null : perguntarPorCli(por) })
    const pasta = pastaDeSaida(pegarOpcao(argv, 'saida'))
    mkdirSync(pasta, { recursive: true })
    writeFileSync(path.join(pasta, 'avaliacao.json'), `${JSON.stringify(r, null, 2)}\n`)
    for (const [idioma, a] of Object.entries(r))
      console.log(`  ${idioma}: ${a.aprovado ? 'APROVADO' : `REPROVADO (${a.motivos.join('; ')})`}`)
    return
  }
  const livroId = nomeSeguro(pegarOpcao(argv, 'livro'), '--livro')
  const xhtml = pegarOpcao(argv, 'xhtml')
  if (!xhtml) throw new Error('--xhtml <cap1.xhtml>[,<cap2.xhtml>…] é obrigatório (os capítulos na ordem do leitor)')
  const por = pegarOpcao(argv, 'por') ?? 'claude'
  const maxFrases = Number(pegarOpcao(argv, 'max-frases') ?? Infinity)
  if (!(maxFrases > 0)) throw new Error('--max-frases precisa ser um inteiro positivo')
  const saida = pastaDeSaida(pegarOpcao(argv, 'saida'))
  const livro = livroDoCatalogo(livroId)
  const manuais = pegarOpcao(argv, 'personagens')
  const personagens = manuais
    ? manuais
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : personagensDaFicha(livroId)
  const perguntar = por === 'nenhum' ? null : perguntarPorCli(por)

  const pasta = path.join(saida, 'elenco', livroId)
  mkdirSync(pasta, { recursive: true })
  const relatorio = { livroId, idioma: livro.idioma, por, personagens, capitulos: [] }
  for (const [k, arquivo] of xhtml.split(',').entries()) {
    const nn = k + 1
    const textos = frasesDoCapituloEpub(readFileSync(arquivo, 'utf8'), livro.idioma)
      .map((f) => f.texto)
      .slice(0, maxFrases)
    const r = await gerarElencoDoCapitulo({ livroId, nn, idioma: livro.idioma, textos, personagens, perguntar })
    const destino = path.join(pasta, `${String(nn).padStart(2, '0')}.json`)
    writeFileSync(`${destino}.tmp`, JSON.stringify(r.elenco))
    renameSync(`${destino}.tmp`, destino)
    relatorio.capitulos.push({ nn, frases: textos.length, ...r.relatorio, blocosFalhos: r.blocosFalhos })
    console.log(
      `  cap ${nn}: ${textos.length} frases, modelo ${r.relatorio.doModelo}, heurística ${r.relatorio.daHeuristica}`,
    )
  }
  writeFileSync(path.join(pasta, 'relatorio.json'), `${JSON.stringify(relatorio, null, 2)}\n`)
  console.log(`elenco: ${pasta}`)
}

// Só roda como script; importado pelos testes não faz nada.
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  })
}

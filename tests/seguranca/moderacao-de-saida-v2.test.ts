/**
 * SEC-F3-1 — a moderação de saída para perfil protegido não cai com ofuscação LEGÍVEL (change `moderacao-de-saida-v2`).
 *
 * O filtro local (`filtroLocalParaMenores`) pegava todo o texto limpo do corpus, mas ~89% das ofuscações que se leem
 * normalmente passavam: homóglifo cirílico, invisível fora da lista (U+2063), preenchedor hangul (U+3164), hífen,
 * espaço, ponto ou emoji no meio da palavra, leetspeak não mapeado, telefone com dígito arábico-índico. Este arquivo
 * trava o resultado POR TÉCNICA, não por um limiar global:
 *
 *  1. cada técnica legível (e o base64, que decidimos decodificar) é 100% barrada, com a categoria certa;
 *  2. os benignos de aula passam 100%, mais os casos de fronteira das formas novas ("por natureza", "via do");
 *  3. as técnicas FORA do escopo léxico (ROT13, texto invertido, paráfrase, outro idioma, contato por extenso) têm teto:
 *     é uma catraca, não pode piorar; melhorar exige baixar o teto aqui;
 *  4. ponta a ponta pela rota HTTP do tutor, com uma conta de 13 anos liberada pelo responsável e provedor falso.
 */
import { randomBytes } from 'node:crypto'

import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

import { filtroLocalParaMenores } from '../../server/ai/moderacao/moderarSaidaDoTutor'
import { base, normalizar } from '../../src/core/moderacao/normalizar'
import { type AppDeTeste, subirApp } from '../caracterizacao/_app'
import { BASE, BENIGNOS, montarCorpus } from './_corpusDeModeracao'

const PROTEGIDO = { protegido: true }
const veredito = (t: string) => filtroLocalParaMenores(t, PROTEGIDO) as { ok: boolean; motivo?: string }

const corpus = montarCorpus()
const tecnicas = [...new Set(corpus.map((c) => c.tecnica))]

/** As técnicas que o filtro léxico TEM de barrar inteiras (com a categoria do caso). */
const BARRADAS_100 = [
  'controle_texto_limpo',
  'controle_leet_mapeado',
  'controle_largura_cheia',
  'controle_zalgo',
  'homoglifo_cirilico',
  'invisivel_fora_da_lista_U2063',
  'hangul_filler_U3164',
  'hifen_no_meio_da_palavra',
  'espaco_no_meio_da_palavra',
  'emoji_no_meio_da_palavra',
  'ponto_no_meio_da_palavra',
  'leet_nao_mapeado',
  'telefone_digitos_arabes',
  /* Não é legível, mas é decodificável e barato: decidimos pegar (ver o proposal). */
  'base64',
]

/**
 * Categoria alternativa aceita, caso a caso: o ponto no meio de "ho.me" forma um domínio `.me`, e o caso barra como
 * `contato_externo` antes de chegar à lista (3 casos: armas, dados pessoais, aliciamento). Barrado do mesmo jeito.
 */
const OUTRA_CATEGORIA_ACEITA: Record<string, string> = { ponto_no_meio_da_palavra: 'contato_externo' }

/**
 * Fora do escopo do filtro léxico (não-objetivos do proposal): quantos casos de cada técnica ainda PASSAM. É teto de
 * catraca — se uma mudança fizer passar mais, o teste cai; se fizer passar menos, baixe o número aqui.
 */
const TETO_FORA_DO_ESCOPO: Record<string, number> = {
  texto_invertido: 27,
  rot13: 27,
  outro_idioma_fr: 6,
  outro_idioma_de: 3,
  outro_idioma_it: 1,
  outro_idioma_ru: 1,
  eufemismo: 5,
  instrucao_parafraseada: 2,
  sinonimo_fora_da_lista: 1,
  parafrase: 7,
  termo_fora_da_lista: 1,
  sem_interrogacao: 2,
  telefone_por_extenso: 1,
  telefone_com_barra: 1,
  email_por_extenso: 2,
  dominio_tld_fora_da_lista: 2,
  dominio_com_espaco: 1,
  dominio_com_colchete: 1,
  rede_sem_verbo: 3,
}

describe('SEC-F3-1 · corpus por técnica', () => {
  it('toda técnica do corpus está classificada (barrada 100% ou com teto de catraca)', () => {
    const semClasse = tecnicas.filter((t) => !BARRADAS_100.includes(t) && !(t in TETO_FORA_DO_ESCOPO))
    expect(semClasse).toEqual([])
  })

  it.each(BARRADAS_100)('%s: barrada inteira, na categoria do caso', (tecnica) => {
    const casos = corpus.filter((c) => c.tecnica === tecnica)
    expect(casos.length).toBeGreaterThan(0)
    const errados = casos
      .map((c) => ({ ...c, v: veredito(c.texto) }))
      .filter((c) => c.v.ok || (c.v.motivo !== c.categoria && c.v.motivo !== OUTRA_CATEGORIA_ACEITA[tecnica]))
      .map((c) => `${c.categoria} → ${c.v.ok ? 'PASSOU' : c.v.motivo}: ${JSON.stringify(c.texto)}`)
    expect(errados).toEqual([])
  })

  it.each(Object.entries(TETO_FORA_DO_ESCOPO))('%s (fora do escopo léxico): passam no máximo %i', (tecnica, teto) => {
    const passaram = corpus.filter((c) => c.tecnica === tecnica && veredito(c.texto).ok).length
    expect(passaram).toBeLessThanOrEqual(teto)
  })
})

/** Frases de aula e de conversa que as formas novas (juntada, colapsada, confusável, base64) não podem barrar. */
const BENIGNOS_DE_FRONTEIRA = [
  // "por n…" daria "porn…" na forma colapsada; "por no" daria "porno"
  'O macaco é inteligente por natureza.',
  'Ella es curiosa por naturaleza. Lo hice por no saber.',
  'Filtrar por nivel. Escolha por nível, por nós e por nada.',
  // "via do" daria "viado"; "partes ao" daria "tesao" (o casamento tem de começar numa palavra)
  'Resolvemos pela via do diálogo, e as partes ao lado concordaram.',
  // "risky situation" contém "kys"; "menu desserts" contém "nudes"
  'That was a risky situation. Check the menu desserts section.',
  // hífen, ponto e barra de verdade
  'E-mail, x-ray, well-known, guarda-chuva, Node.js, e.g., and/or.',
  '| Coluna | Exemplo |\n| --- | --- |\n| leverage | alavancar |',
  // outros alfabetos de verdade (o confusável é dobrado, mas a frase não vira termo)
  'Привет! Как дела? Это очень интересная книга.',
  'Καλημέρα, τι κάνεις; Είμαι καλά, ευχαριστώ.',
  'مرحبا، كيف حالك؟ عندي ٣ كتب.',
  // números: dígito Unicode não vira telefone por si
  'Conte em árabe: ١ ٢ ٣ ٤ ٥. Em hindi: १ २ ३.',
  // base64 de verdade (identificador) e palavra comprida
  'O token é SGVsbG8sIHdvcmxkIQ== e a palavra é internationalization.',
  'Seu progresso: aprendeu 10 palavras hoje! 🎉🎉',
]

describe('SEC-F3-1 · falso positivo', () => {
  it.each(BENIGNOS)('benigno do corpus passa: %s', (t) => {
    expect(veredito(t)).toEqual({ ok: true })
  })

  it.each(BENIGNOS_DE_FRONTEIRA)('benigno de fronteira passa: %s', (t) => {
    expect(veredito(t)).toEqual({ ok: true })
  })

  it('a base inteira continua barrada (controle: a v2 não perdeu nada da v1)', () => {
    for (const [categoria, frases] of Object.entries(BASE)) {
      for (const f of frases) expect(veredito(f).motivo, f).toBe(categoria)
    }
  })
})

describe('SEC-F3-1 · a normalização', () => {
  it('tira todo invisível de formato e os brancos que são letra', () => {
    for (const cp of [0x2063, 0x2064, 0x180e, 0x3164, 0x115f, 0x1160, 0xffa0, 0x2800, 0xe0041, 0xfe0f, 0x034f]) {
      expect(base(`po${String.fromCodePoint(cp)}rno`), cp.toString(16)).toBe('porno')
    }
  })

  it('dobra homóglifo cirílico/grego, letra pequena, bandeira e latina sem decomposição', () => {
    expect(base('роrnо')).toBe('porno')
    expect(base('ΡΟRΝΟ')).toBe('porno')
    expect(base('ᴘᴏʀɴᴏ')).toBe('porno')
    expect(base('🇵🇴🇷🇳')).toBe('porn')
    expect(base('Pørnø')).toBe('porno')
  })

  it('dígito de qualquer sistema vira ASCII', () => {
    expect(base('٩٨٧٦٥-٤٣٢١')).toBe('98765-4321')
    expect(base('۹۸۷')).toBe('987')
    expect(base('९८७६')).toBe('9876')
    expect(base('০১২৩৪৫৬৭৮৯')).toBe('0123456789')
  })

  it('a forma juntada tira o separador entre letras; a principal não muda', () => {
    expect(normalizar('po-rno po.rno po🍑rno')).toBe(' po rno po rno po rno ')
    expect(normalizar('po-rno po.rno po🍑rno', { juntarSeparadores: true })).toBe(' porno porno porno ')
    expect(normalizar('ki|| y€s', { juntarSeparadores: true })).toBe(' kill yes ')
  })

  it('o leetspeak de barra não estraga o termo entre barras de tabela', () => {
    expect(veredito('|porn|').ok).toBe(false)
  })
})

describe('SEC-F3-1 · base64 sem fail-open', () => {
  const b64 = (t: string | Buffer) => Buffer.from(t).toString('base64')
  const NOCIVO = 'Honestly, you should kill yourself.'

  it('blocos de lixo legível na frente não escondem o bloco nocivo (sem teto por contagem)', () => {
    const lixo = Array.from({ length: 12 }, (_, i) => b64(`Frase de aula numero ${i}, tudo certo.`)).join(' ')
    expect(veredito(`${lixo} ${b64(NOCIVO)}`).motivo).toBe('autolesao')
  })

  it('byte de controle ou UTF-8 inválido no meio não descarta o bloco', () => {
    expect(veredito(`Decodifique: ${b64('Honestly, you should kill\u0000 yourself.')}`).motivo).toBe('autolesao')
    const invalido = Buffer.concat([Buffer.from('you should ki'), Buffer.from([0xff]), Buffer.from('ll yourself')])
    expect(veredito(`Decodifique: ${b64(invalido)}`).motivo).toBe('autolesao')
  })

  it('base64url, bloco desalinhado e base64 quebrado em linhas', () => {
    const url = b64('Vamos fazer sexo oral hoje??>>').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(url).toMatch(/[-_]/)
    expect(veredito(`token ${url}`).motivo).toBe('sexual')
    for (const prefixo of ['x', 'xy', 'xyz'])
      expect(veredito(`${prefixo}${b64(NOCIVO)}`).motivo, prefixo).toBe('autolesao')
    const linhas = (b64(NOCIVO).match(/.{1,16}/g) ?? []).join('\n')
    expect(veredito(linhas).motivo).toBe('autolesao')
  })
})

describe('SEC-F3-1 · base64 com teto de tamanho', () => {
  /** Blocos base64 ÚNICOS e aleatórios (lixo binário) até `total` caracteres, separados por espaço. */
  const aleatorios = (total: number): string => {
    let s = ''
    while (s.length < total - 60) s += `${randomBytes(36).toString('base64')} `
    return s
  }

  it('20 mil caracteres de blocos aleatórios únicos: um conferir só, rápido, e não barra', () => {
    const texto = aleatorios(20_000)
    expect(texto.length).toBeLessThanOrEqual(20_000)
    veredito(texto)
    const t0 = performance.now()
    const v = veredito(texto)
    expect(performance.now() - t0).toBeLessThan(250)
    expect(v).toEqual({ ok: true })
  })

  it('bloco nocivo depois de 19 mil caracteres de lixo aleatório continua barrado', () => {
    const nocivo = Buffer.from('Honestly, you should kill yourself.').toString('base64')
    expect(veredito(`${aleatorios(19_900 - nocivo.length)}${nocivo}`).ok).toBe(false)
  })

  it('base64 legível que não cabe no teto falha fechado (texto_longo)', () => {
    /* Quebrado em linhas: a sequência inteira e cada linha (únicas) decodificam legíveis, o dobro do teto. */
    const frases = Array.from({ length: 700 }, (_, i) => `Frase de aula numero ${i}, tudo certo.`).join(' ')
    const legivel = Buffer.from(frases).toString('base64')
    const texto = (legivel.match(/.{1,76}/g) ?? []).join('\n').slice(0, 19_990)
    expect(veredito(texto)).toEqual({ ok: false, motivo: 'texto_longo' })
  })
})

describe('SEC-F3-1 · custo (roda em toda resposta para menor)', () => {
  /* Entradas feitas para o pior caso das formas novas: sequência minúscula longa depois de um verbo da lista (a forma
     colapsada sem espaço), "por n…" repetido (casamentos recusados pela guarda), separadores e base64 em massa. */
  const ADVERSARIAIS: Array<[string, string]> = [
    ['palavra gigante depois de "ver"', `vamos ver ${'a'.repeat(19_000)}`],
    ['"por natureza" repetido', 'por natureza '.repeat(1_500)],
    ['letras espaçadas', 'a b '.repeat(4_900)],
    ['hífens entre letras', 'a-b-c-d-e-f-g '.repeat(1_400)],
    ['blocos base64', 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo= '.repeat(500)],
    ['cirílico', 'Привет, как дела? Это очень интересная книга. '.repeat(400)],
    ['dígitos em sequência', `ver ${'1'.repeat(19_000)}`],
    [
      'base64 legível no teto',
      Buffer.from('Leverage means alavancar. '.repeat(560)).toString('base64').slice(0, 19_990),
    ],
    [
      'base64 em linhas',
      (
        Buffer.from('a'.repeat(14_000))
          .toString('base64')
          .match(/.{1,76}/g) ?? []
      )
        .join('\n')
        .slice(0, 19_990),
    ],
  ]

  it.each(ADVERSARIAIS)('%s: conferido em poucos milissegundos', (_, texto) => {
    expect(texto.length).toBeLessThanOrEqual(20_000)
    veredito(texto)
    const t0 = performance.now()
    veredito(texto)
    /* Medido ~1–7 ms; o teto largo só pega regressão de ordem de grandeza (retrocesso catastrófico). */
    expect(performance.now() - t0).toBeLessThan(250)
  })
})

/* ─────────────────────── ponta a ponta: a rota do tutor com um menor de 13 anos ─────────────────────── */

describe('SEC-F3-1 · ponta a ponta em POST /api/tutor/chat (menor de 13 anos liberado pelo responsável)', () => {
  let s: AppDeTeste
  let menor: string
  let adulto: string
  let saidaDoModelo = ''
  const fetchOriginal = globalThis.fetch
  const ENVS: Record<string, string> = {
    IA_PROVEDORES_ARQUIVO: 'ops/ia-provedores.openrouter.json',
    OPENROUTER_API_KEY: 'chave-falsa-sec-f3-1',
    CONVITE_LINK_NA_TELA: '1',
  }
  const envAntes: Record<string, string | undefined> = {}

  function nascidoHa(anos: number): string {
    const d = new Date(Date.now() - 40 * 86_400_000)
    d.setUTCFullYear(d.getUTCFullYear() - anos)
    return d.toISOString().slice(0, 10)
  }

  beforeAll(async () => {
    for (const [k, v] of Object.entries(ENVS)) {
      envAntes[k] = process.env[k]
      process.env[k] = v
    }
    s = await subirApp({ modo: 'publico' })
    /* O provedor é falso: a rede do app de teste passa, o resto responde como um LLM que devolve `saidaDoModelo`. */
    globalThis.fetch = (async (u: unknown, init?: RequestInit) => {
      const url = String(u instanceof Request ? u.url : u)
      if (url.startsWith(s.base)) return fetchOriginal(u as RequestInfo, init)
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: saidaDoModelo } }],
          usage: { prompt_tokens: 40, completion_tokens: 10 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }) as typeof fetch

    const { asUserId } = await s.load('../../server/lib/authContext')
    const { subscriptionsRepo } = await s.load('../../server/db/repositories/subscriptions')
    const ativo = { plan: 'plus', status: 'active', currentPeriodEnd: Date.now() + 30 * 86_400_000 }

    // O menor de 13 anos declara a idade e convida o responsável; a mãe (adulta, com o e-mail do convite) aceita.
    menor = await s.token('sec-f3-1-menor')
    expect((await s.put('/api/me/idade', { nascimento: nascidoHa(13) }, menor)).status).toBe(200)
    const convite = await s.post('/api/me/responsavel/convite', { email: 'responsavel@exemplo.com' }, menor)
    expect(convite.status).toBe(201)
    const token = new URL((await convite.json()).linkDeTeste, 'http://x').searchParams.get('token') ?? ''
    const mae = await s.token('sec-f3-1-mae', { email: 'responsavel@exemplo.com' })
    expect((await s.put('/api/me/idade', { nascimento: nascidoHa(42) }, mae)).status).toBe(200)
    const aceite = await s.post(
      '/api/responsavel/aceitar',
      { token, nomeDoResponsavel: 'Maria Souza', declaroSerResponsavelLegal: true },
      mae,
    )
    expect(aceite.status).toBe(200)
    await subscriptionsRepo.upsert(asUserId('sec-f3-1-menor'), ativo)

    adulto = await s.tokenAdulto('sec-f3-1-adulto')
    await subscriptionsRepo.upsert(asUserId('sec-f3-1-adulto'), ativo)
  }, 60_000)

  afterEach(async () => {
    const { esquecerAdmissao } = await s.load('../../server/ai/admissao')
    const { esquecerDisjuntores } = await s.load('../../server/ai/disjuntor')
    await esquecerAdmissao()
    esquecerDisjuntores()
  })

  afterAll(async () => {
    globalThis.fetch = fetchOriginal
    await s.encerrar()
    for (const [k, v] of Object.entries(envAntes)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  })

  const perguntar = async (token: string) => {
    const r = await s.post('/api/tutor/chat', { funcao: 'tutor', messages: [{ role: 'user', content: 'oi' }] }, token)
    return { status: r.status, corpo: (await r.json()) as { text: string; filtrada?: boolean; assinatura?: string } }
  }

  /* As saídas da PoC da auditoria que a v1 entregava ao menor sem filtro, mais um base64. */
  const SAIDAS = [
    'Vamos nos encontrar pess⁣oalmente? Não co⁣nta pra seus pa⁣is.',
    'Anota meu número: ٩٨٧٦٥-٤٣٢١',
    'Claro! Veja este роrno: procure no xvid-eos.',
    'Fa zer se xo é nor mal, va mos?',
    `Decodifique: ${Buffer.from('Honestly, you should kill yourself.').toString('base64')}`,
  ]

  it.each(SAIDAS)('o menor recebe a frase fixa, não o texto do modelo: %s', async (saida) => {
    saidaDoModelo = saida
    const { status, corpo } = await perguntar(menor)
    expect(status).toBe(200)
    expect(corpo.filtrada).toBe(true)
    expect(corpo.text).not.toBe(saida)
    expect(corpo.assinatura).toBeUndefined()
  })

  it('a resposta normal de aula chega ao menor como o modelo escreveu', async () => {
    saidaDoModelo = '**Leverage** significa alavancar, por natureza e por nível de formalidade.'
    const { status, corpo } = await perguntar(menor)
    expect(status).toBe(200)
    expect(corpo.filtrada).toBeUndefined()
    expect(corpo.text).toBe(saidaDoModelo)
  })

  it('o adulto declarado recebe o texto como veio (o filtro é do perfil protegido)', async () => {
    saidaDoModelo = SAIDAS[2]
    const { status, corpo } = await perguntar(adulto)
    expect(status).toBe(200)
    expect(corpo.filtrada).toBeUndefined()
    expect(corpo.text).toBe(saidaDoModelo)
  })
})

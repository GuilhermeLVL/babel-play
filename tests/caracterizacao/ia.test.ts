/**
 * CARACTERIZAÇÃO — os proxies de IA (`/api/ai`), por HTTP, no modo self-host.
 *
 * Grava o comportamento ATUAL (rodada de saneamento, Fase 1). Um `expect` aqui que pareça
 * estranho está marcado com `// caracterizacao:` — o teste existe para detectar MUDANÇA, e a
 * correção, quando couber, pertence a outra fase.
 *
 * NADA SAI DA MÁQUINA. O `fetch` global é substituído: chamadas ao próprio servidor de teste
 * (`s.base`) passam para o `fetch` real; qualquer outro host cai no provedor FALSO daqui, que
 * grava a requisição (URL, cabeçalhos, corpo) e responde o que o teste mandar. O provedor
 * primário da tradução é configurado por env ANTES de subir o app; a credencial BYOK usa um IP
 * público literal (TEST-NET-3) porque o guard anti-SSRF resolve DNS de qualquer hostname.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { esquecerAdmissao } from '../../server/ai/admissao'
import { esvaziarCacheDeTraducao } from '../../server/ai/cacheDeTraducao'
import { esquecerDisjuntores } from '../../server/ai/disjuntor'
import { oggOpus } from '../harness/ogg'
import { type AppDeTeste, resposta, subirApp } from './_app'

const ENV_PRIMARIO = {
  LLM_API_KEY: 'chave-falsa-primaria',
  LLM_BASE_URL: 'http://llm-falso.local/v1',
  LLM_MODEL: 'modelo-do-env',
}
const ENV_RESERVA = {
  LLM_RESERVA_API_KEY: 'chave-falsa-reserva',
  LLM_RESERVA_BASE_URL: 'http://reserva-falsa.local/v1',
  LLM_RESERVA_MODEL: 'modelo-da-reserva',
}
/* Variáveis que mudariam o provedor resolvido se estivessem no ambiente de quem roda o teste. */
const ENV_ZERADO = [
  'GROQ_API_KEY',
  'GROQ_BASE_URL',
  'GROQ_LLM_MODEL',
  'GROQ_MODEL',
  'STT_API_KEY',
  'STT_BASE_URL',
  'STT_MODEL',
  // Atalho da reserva (Fase 2): um .env com a chave real da OpenRouter viraria uma reserva de verdade.
  'OPENROUTER_API_KEY',
  ...Object.keys(ENV_RESERVA),
]

const BASE_BYOK = 'http://203.0.113.10/v1'

interface ChamadaUpstream {
  url: string
  headers: Record<string, string>
  body: Record<string, unknown> | null
}

let s: AppDeTeste
let chamadas: ChamadaUpstream[] = []
let responder: (c: ChamadaUpstream) => Response | Promise<Response> = () => completacao('resposta padrão')
const envAnterior: Record<string, string | undefined> = {}

const completacao = (texto: string) =>
  new Response(
    JSON.stringify({ choices: [{ message: { content: texto } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  )

function fixar(nome: string, valor: string | undefined) {
  if (!(nome in envAnterior)) envAnterior[nome] = process.env[nome]
  if (valor === undefined) delete process.env[nome]
  else process.env[nome] = valor
}

beforeAll(async () => {
  for (const [k, v] of Object.entries(ENV_PRIMARIO)) fixar(k, v)
  for (const k of ENV_ZERADO) fixar(k, undefined)
  /* As chaves de PROVEDOR ficam VAZIAS, não apagadas: o `dotenv.config()` do servidor repõe do .env
     toda variável AUSENTE, e um .env de desenvolvedor com a chave real da OpenRouter viraria uma
     reserva de verdade no meio do teste. Vazia, o dotenv não sobrescreve e `llmDeReserva` a trata
     como não configurada. (Endereços e modelos seguem apagados: vazios, quebrariam o STT.) */
  for (const k of ['OPENROUTER_API_KEY', 'LLM_RESERVA_API_KEY']) fixar(k, '')
  s = await subirApp({ modo: 'self-host' })

  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    if (url.startsWith(s.base)) return real(input, init)
    let body: Record<string, unknown> | null = null
    try {
      body = JSON.parse(String(init?.body ?? ''))
    } catch {
      /* corpo não-JSON */
    }
    const c: ChamadaUpstream = { url, headers: Object.fromEntries(new Headers(init?.headers).entries()), body }
    chamadas.push(c)
    return responder(c)
  })
})
afterAll(async () => {
  vi.unstubAllGlobals()
  await s.encerrar()
  for (const [k, v] of Object.entries(envAnterior)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
})
beforeEach(async () => {
  chamadas = []
  responder = () => completacao('resposta padrão')
  for (const k of Object.keys(ENV_RESERVA)) delete process.env[k]
  /* O disjuntor de `server/ai/disjuntor.ts` guarda falhas SEGUIDAS por provedor, e é estado de
     processo de propósito. Sem zerar entre casos, as falhas encenadas por um teste (timeout, 500,
     429) somariam e o teste seguinte encontraria o provedor com o disjuntor aberto — a chamada
     não sairia, e o `chamadas` que cada caso confere mediria outra coisa. */
  esquecerDisjuntores()
  /* A admissão de IA (ADR 0007) também é estado de processo: o 429 encenado num caso fecha o balde
     do modelo até o `Retry-After`, e o caso seguinte receberia `nuvem_ocupada` sem chamar ninguém. */
  await esquecerAdmissao()
})

/* O cache de tradução (Fase 2 do lançamento) é do processo: sem esvaziar, a frase repetida de um
   caso seria servida do cache no seguinte, e o provedor que o caso encena nem seria chamado. */
beforeEach(() => esvaziarCacheDeTraducao())

describe('POST /api/ai/mt — tradução gerenciada', () => {
  it('corpo válido + provedor responde → 200, e o provedor recebe o modelo e a chave do env', async () => {
    responder = () => completacao('olá mundo')
    const r = await s.post('/api/ai/mt', { text: 'hello world', tgt: 'pt', src: 'en' })
    expect(r.status).toBe(200)
    const corpo = await r.clone().json()
    expect(corpo.text).toBe('olá mundo')
    expect(corpo.engine).toBe('server-llm-mt')
    expect(corpo.provenance.origin).toBe('modelo-do-env')
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot('__snapshots__/post.api.ai.mt.json')

    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].url).toBe('http://llm-falso.local/v1/chat/completions')
    expect(chamadas[0].headers.authorization).toBe('Bearer chave-falsa-primaria')
    expect(chamadas[0].body?.model).toBe('modelo-do-env')
    expect(chamadas[0].body?.stream).toBe(false)
    /* MUDOU EM 24/09/2026, de propósito: era o teto fixo de 1.200 em toda tradução. Agora é
       proporcional à fonte com piso de 400 (`maxTokensDaTraducao` em `server/ai/funcoesDeIa.ts`) —
       "hello world" fica no piso — e o teto de 1.200 só vale para o parágrafo longo. */
    expect(chamadas[0].body?.max_tokens).toBe(400)
  })

  it('provedor responde 500 e não há reserva → 502 com código, sem o corpo do provedor', async () => {
    responder = () => new Response('fora do ar', { status: 500 })
    const r = await s.post('/api/ai/mt', { text: 'hello', tgt: 'pt' })
    expect(r.status).toBe(502)
    const corpo = await r.clone().json()
    /* FASE 4 (correção 6): o corpo do provedor NÃO chega mais ao cliente. Antes, `error` era
       'tradução indisponível: HTTP 500: fora do ar' — 160 caracteres do texto do terceiro. Agora
       é código estável + `requestId` para citar; o texto do upstream fica no log estruturado. */
    expect(corpo.code).toBe('provedor_indisponivel')
    expect(corpo.error).toMatch(/^tradução indisponível/)
    expect(JSON.stringify(corpo)).not.toContain('fora do ar')
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.mt.upstream-500.json',
    )
    expect(chamadas).toHaveLength(1)
  })

  it('provedor responde 500 e há reserva configurada → a reserva serve, e a procedência diz o modelo dela', async () => {
    for (const [k, v] of Object.entries(ENV_RESERVA)) process.env[k] = v
    responder = (c) =>
      new URL(c.url).hostname === 'llm-falso.local'
        ? new Response('fora do ar', { status: 500 })
        : completacao('salvo pela reserva')
    const r = await s.post('/api/ai/mt', { text: 'hello', tgt: 'pt' })
    expect(r.status).toBe(200)
    const corpo = await r.clone().json()
    expect(corpo.text).toBe('salvo pela reserva')
    expect(corpo.provenance.origin).toBe('modelo-da-reserva')
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.mt.reserva.json',
    )
    expect(chamadas.map((c) => c.url)).toEqual([
      'http://llm-falso.local/v1/chat/completions',
      'http://reserva-falsa.local/v1/chat/completions',
    ])
    expect(chamadas[1].headers.authorization).toBe('Bearer chave-falsa-reserva')
    expect(chamadas[1].body?.model).toBe('modelo-da-reserva')
  })

  it('provedor estoura o timeout (abort simulado) → 502 com código, e a causa só no log', async () => {
    /* O teto de 12 s do mtProxy é cravado no código, não configurável. Esperar 12 s de verdade
       tornaria a suíte lenta; o falso devolve o MESMO erro que `AbortSignal.timeout` produz, o que
       exercita o tratamento do timeout em `chamarChat` (a mensagem é reconhecida por /abort|timeout/). */
    responder = () => Promise.reject(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))
    const r = await s.post('/api/ai/mt', { text: 'hello', tgt: 'pt' })
    expect(r.status).toBe(502)
    const corpo = await r.clone().json()
    // FASE 4: a causa ('sem resposta em 12000 ms') virou linha de log; o cliente recebe o código.
    expect(corpo.code).toBe('provedor_indisponivel')
    expect(corpo.error).not.toContain('12000')
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.mt.timeout.json',
    )
  })

  it.skip('provedor PENDURADO de verdade por mais de 12 s — pulado: o timeout não é configurável por env e o teste levaria 12 s', () => {})

  it('corpo inválido (sem tgt) → 400', async () => {
    const r = await s.post('/api/ai/mt', { text: 'hello' })
    expect(r.status).toBe(400)
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.mt.400.json',
    )
    expect(chamadas).toHaveLength(0)
  })
})

/* D4 (Fase D): as "Outras formas". No self-host o plano é o `selfhost`, que tem a Tradução Nuance. */
describe('POST /api/ai/mt/alternativas — outras formas (D4)', () => {
  it('provedor devolve o JSON → 200 com as opções, a nota e a procedência', async () => {
    responder = () => completacao('{"opcoes":["Até logo","A gente se vê"],"nota":"A segunda é mais informal."}')
    const r = await s.post('/api/ai/mt/alternativas', { text: 'see you later', src: 'en', tgt: 'pt' })
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo).toMatchObject({
      opcoes: ['Até logo', 'A gente se vê'],
      nota: 'A segunda é mais informal.',
      provenance: { kind: 'ai', origin: 'modelo-do-env' },
    })
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].url).toBe('http://llm-falso.local/v1/chat/completions')
    expect(chamadas[0].body?.max_tokens).toBe(900)
  })

  it('provedor devolve texto solto → 502 resposta_invalida, sem opção inventada', async () => {
    responder = () => completacao('não sei')
    const r = await s.post('/api/ai/mt/alternativas', { text: 'see you', tgt: 'pt' })
    expect(r.status).toBe(502)
    const corpo = await r.json()
    expect(corpo.code).toBe('resposta_invalida')
    expect(corpo.opcoes).toBeUndefined()
  })

  it('corpo inválido (sem tgt) → 400, sem provedor', async () => {
    const r = await s.post('/api/ai/mt/alternativas', { text: 'hello' })
    expect(r.status).toBe(400)
    expect(chamadas).toHaveLength(0)
  })
})

/* D5 (Fase D): o "polir a sessão". No self-host o plano é o `selfhost`, que tem a Tradução Nuance; as
   falas vêm do banco, então o caso cria a sessão pela rota de sempre. */
describe('POST /api/ai/mt/polir — polir a tradução da sessão (D5)', () => {
  async function sessaoComDuasFalas(): Promise<string> {
    const r = await s.post('/api/sessions', {
      title: 'polir',
      kind: 'live',
      sourceLang: 'en',
      targetLang: 'pt',
      utterances: [
        { idx: 0, sourceLang: 'en', targetLang: 'pt', sourceText: 'see you', translatedText: 'te vejo' },
        { idx: 1, sourceLang: 'en', targetLang: 'pt', sourceText: 'good night', translatedText: 'boa noite' },
      ],
    })
    expect(r.status).toBe(200)
    return (await r.json()).id
  }

  it('provedor devolve o JSON → 200 com as polidas; pedir de novo não chama o provedor', async () => {
    const id = await sessaoComDuasFalas()
    responder = () => completacao('{"linhas":[{"n":1,"traducao":"Até mais"},{"n":2,"traducao":"Boa noite!"}]}')
    const r = await s.post('/api/ai/mt/polir', { sessionId: id, bloco: 0 })
    expect(r.status).toBe(200)
    const corpo = await r.json()
    expect(corpo).toMatchObject({ bloco: 0, blocos: 1, pendentes: 0, jaPolido: false })
    expect(corpo.polidas.map((p: { traducaoPolida: string }) => p.traducaoPolida)).toEqual(['Até mais', 'Boa noite!'])
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].body?.max_tokens).toBe(1500)

    const deNovo = await s.post('/api/ai/mt/polir', { sessionId: id, bloco: 0 })
    expect((await deNovo.json()).jaPolido).toBe(true)
    expect(chamadas).toHaveLength(1)
    // A original continua na sessão, com a polida ao lado.
    const sessao = await (await s.get(`/api/sessions/${id}`)).json()
    expect(sessao.utterances[0]).toMatchObject({ translatedText: 'te vejo', traducaoPolida: 'Até mais' })
  })

  it('sessão que não existe → 404, sem provedor', async () => {
    const r = await s.post('/api/ai/mt/polir', { sessionId: 'nao-existe', bloco: 0 })
    expect(r.status).toBe(404)
    expect(chamadas).toHaveLength(0)
  })
})

/* E4 (Fase E): a voz natural do intérprete. No self-host o plano é o `selfhost`, que tem a `vozNatural`; a
   flag `voz_natural` nasce desligada (migração 0046) — e é isso que a rota diz, sem chamar provedor. */
describe('POST /api/ai/tts — voz natural do intérprete (E4)', () => {
  it('flag desligada (o padrão da 0046) → 503 voz_natural_desligada, sem provedor', async () => {
    const r = await s.post('/api/ai/tts', { texto: 'Olá, tudo bem?', idioma: 'pt-BR' })
    expect(r.status).toBe(503)
    expect((await r.json()).code).toBe('voz_natural_desligada')
    expect(chamadas).toHaveLength(0)
  })

  it('pedido com áudio de referência → 400 clonagem_de_voz_recusada, antes de tudo', async () => {
    const r = await s.post('/api/ai/tts', { texto: 'Olá', idioma: 'pt', audio_prompt: 'data:audio/wav;base64,AAAA' })
    expect(r.status).toBe(400)
    expect((await r.json()).code).toBe('clonagem_de_voz_recusada')
    expect(chamadas).toHaveLength(0)
  })
})

/* O catálogo de vozes (openspec `interprete-vozes-por-falante`): a flag `interprete_voz_por_falante` nasce desligada
   (migração 0093/0123) e a rota some atrás dela; nenhuma chamada a provedor. */
describe('GET /api/ai/vozes — catálogo de vozes por idioma', () => {
  it('flag desligada (o padrão da migração) → 404 recurso_indisponivel, sem provedor', async () => {
    const r = await s.get('/api/ai/vozes?idioma=pt')
    expect(r.status).toBe(404)
    expect((await r.json()).code).toBe('recurso_indisponivel')
    expect(chamadas).toHaveLength(0)
  })
})

describe('GET /api/ai/stt/available', () => {
  it('com chave de STT no servidor e plano self-host → 200 { available: true }', async () => {
    fixar('STT_API_KEY', 'chave-stt-falsa')
    try {
      const r = await s.get('/api/ai/stt/available')
      expect(r.status).toBe(200)
      expect(await r.clone().json()).toEqual({ available: true })
      await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
        '__snapshots__/get.api.ai.stt.available.json',
      )
    } finally {
      fixar('STT_API_KEY', undefined) // o `POST /api/ai/stt` sem chave, mais abaixo, precisa dela ausente
    }
  })

  /*
   * MUDOU NO B0 DA FASE B (29/09/2026), de propósito. Este caso respondia 200 só com a chave do LLM
   * (`LLM_API_KEY` apontando para `llm-falso.local`) — e o `POST /api/ai/stt` do mesmo ambiente,
   * logo abaixo, responde 501 "STT de nuvem não configurado". Eram duas leituras da configuração, e
   * a caracterização gravava as duas sem ver que se contradiziam. Agora as duas saem de
   * `sttGerenciadoDoEnv` (`server/lib/config.ts`): a chave do LLM só vale para o STT quando o LLM é
   * a Groq, e as duas rotas respondem 501 aqui.
   */
  it('só com a chave de um LLM que não é a Groq → 501, o MESMO veredito do POST /api/ai/stt', async () => {
    const r = await s.get('/api/ai/stt/available')
    expect(r.status).toBe(501)
    expect((await r.json()).available).toBe(false)
  })
})

describe('POST /api/ai/providers/test', () => {
  it('baseUrl em IP privado é barrada pelo guard anti-SSRF antes de qualquer chamada', async () => {
    const r = await s.post('/api/ai/providers/test', { baseUrl: 'http://10.0.0.1/v1', apiKey: 'x', model: 'm' })
    /* FASE 4 (correção 5): a recusa de SSRF era HTTP **200** com `{ ok: false, message: 'erro
       interno' }` — status de sucesso e causa apagada por `erroDeRota`, o que a tornava
       indistinguível de um provedor que só falhou no ping. Agora é 400 com código próprio. */
    expect(r.status).toBe(400)
    const corpo = await r.clone().json()
    expect(corpo.code).toBe('destino_bloqueado')
    expect(corpo.error).toBe('destino não permitido')
    // O IP resolvido NÃO sai na resposta: o guard não pode virar scanner de rede interna.
    expect(JSON.stringify(corpo)).not.toContain('10.0.0.1')
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.providers.test.ssrf.json',
    )
    expect(chamadas).toHaveLength(0)
  })

  it('campo desconhecido no corpo → 400 (o schema recusa, não descarta)', async () => {
    // FASE 4 (correção 2): `req.body` era desestruturado cru. `strictObject` recusa o excedente.
    const r = await s.post('/api/ai/providers/test', { baseUrl: 'https://exemplo.invalido/v1', xis: 1 })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toMatch(/payload inválido/)
    expect(chamadas).toHaveLength(0)
  })
})

describe('credenciais BYOK e proxy de chat', () => {
  let credencialId: string

  it('POST /api/ai/llm/chat/completions sem x-credential-id → 400', async () => {
    const r = await s.post('/api/ai/llm/chat/completions', { messages: [{ role: 'user', content: 'oi' }] })
    expect(r.status).toBe(400)
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.llm.chat.completions.sem-credencial.json',
    )
    expect(chamadas).toHaveLength(0)
  })

  it('x-credential-id inexistente → 502', async () => {
    const r = await s.chamar('POST', '/api/ai/llm/chat/completions', {
      body: { messages: [] },
      headers: { 'x-credential-id': 'nao-existe' },
    })
    // caracterizacao: comportamento atual, nao desejado — credencial que não é do usuário (ou não existe) vira 502 "credencial não encontrada", não 404
    expect(r.status).toBe(502)
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.llm.chat.completions.credencial-inexistente.json',
    )
    expect(chamadas).toHaveLength(0)
  })

  it('POST /api/ai/credentials cria a credencial sem ecoar o segredo', async () => {
    const r = await s.post('/api/ai/credentials', {
      label: 'byok',
      kind: 'openai',
      baseUrl: BASE_BYOK,
      defaultModel: 'modelo-byok',
      secret: 'segredo-byok',
    })
    expect(r.status).toBe(200)
    const corpo = await r.clone().json()
    credencialId = corpo.id
    expect(credencialId).toBeTruthy()
    expect(corpo).not.toHaveProperty('secret')
    expect(JSON.stringify(corpo)).not.toContain('segredo-byok')
    // caracterizacao: comportamento atual — a resposta traz `secretRef` (a referência interna à tabela `secrets`), que não é o segredo mas é detalhe de armazenamento
    expect(corpo.secretRef).toBe(`cred_${credencialId}`)
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.credentials.json',
    )
  })

  it('chat completions com a credencial → 200 pass-through, e o provedor recebe `Authorization: Bearer <segredo>`', async () => {
    responder = () => completacao('do provedor byok')
    const r = await s.chamar('POST', '/api/ai/llm/chat/completions', {
      body: { messages: [{ role: 'user', content: 'oi' }], max_tokens: 999_999 },
      headers: { 'x-credential-id': credencialId },
    })
    expect(r.status).toBe(200)
    const corpo = await r.clone().json()
    expect(corpo.choices[0].message.content).toBe('do provedor byok')
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.llm.chat.completions.json',
    )

    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].url).toBe(`${BASE_BYOK}/chat/completions`)
    expect(chamadas[0].headers.authorization).toBe('Bearer segredo-byok')
    expect(chamadas[0].body?.model).toBe('modelo-byok')
    expect(chamadas[0].body?.max_tokens).toBe(4096)
  })

  it('campo desconhecido no corpo do chat → 400, e nada é encaminhado ao provedor', async () => {
    /* FASE 4 (correção 1): o corpo era ESPALHADO (`{ ...req.body }`) e reenviado ao provedor sem
       schema — quem chamava ditava cada parâmetro do pedido (e do custo). `strictObject` recusa. */
    const r = await s.chamar('POST', '/api/ai/llm/chat/completions', {
      body: { messages: [{ role: 'user', content: 'oi' }], logprobs: true, n: 50 },
      headers: { 'x-credential-id': credencialId },
    })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toMatch(/payload inválido/)
    expect(chamadas).toHaveLength(0)
  })

  it('role inválido em messages → 400', async () => {
    const r = await s.chamar('POST', '/api/ai/llm/chat/completions', {
      body: { messages: [{ role: 'root', content: 'oi' }] },
      headers: { 'x-credential-id': credencialId },
    })
    expect(r.status).toBe(400)
    expect(chamadas).toHaveLength(0)
  })

  it('GET /api/ai/credentials lista sem campo de segredo', async () => {
    const r = await s.get('/api/ai/credentials')
    expect(r.status).toBe(200)
    const lista = (await r.clone().json()) as Array<Record<string, unknown>>
    expect(lista.length).toBeGreaterThanOrEqual(1)
    for (const c of lista) expect(c).not.toHaveProperty('secret')
    expect(JSON.stringify(lista)).not.toContain('segredo-byok')
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/get.api.ai.credentials.json',
    )
  })
})

/** WAV PCM 16 kHz mono 16 bits com `segundos` de silêncio — o mínimo que `segundosFaturaveis` lê. */
function wavDeSilencio(segundos: number): Buffer {
  const taxa = 16_000
  const amostras = Math.round(taxa * segundos)
  const dados = amostras * 2
  const b = Buffer.alloc(44 + dados)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + dados, 4)
  b.write('WAVE', 8)
  b.write('fmt ', 12)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(1, 22)
  b.writeUInt32LE(taxa, 24)
  b.writeUInt32LE(taxa * 2, 28)
  b.writeUInt16LE(2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(dados, 40)
  return b
}

describe('POST /api/ai/stt — transcrição gerenciada com upstream falso', () => {
  it('sem chave de STT no servidor → 501', async () => {
    const r = await s.chamar('POST', '/api/ai/stt', { raw: wavDeSilencio(1), headers: { 'content-type': 'audio/wav' } })
    expect(r.status).toBe(501)
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.stt.501.json',
    )
    expect(chamadas).toHaveLength(0)
  })

  it('com STT_API_KEY e upstream que responde verbose_json → 200 com texto e idioma', async () => {
    fixar('STT_API_KEY', 'chave-stt-falsa')
    fixar('STT_BASE_URL', 'http://203.0.113.20/v1') // IP público literal: `assertPublicUrl` resolve DNS de verdade
    responder = () =>
      new Response(JSON.stringify({ text: 'olá mundo', language: 'portuguese', duration: 1 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    const r = await s.chamar('POST', '/api/ai/stt', {
      raw: wavDeSilencio(1),
      headers: { 'content-type': 'audio/wav', 'x-language': 'pt' },
    })
    expect(r.status).toBe(200)
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot('__snapshots__/post.api.ai.stt.json')
    expect(chamadas).toHaveLength(1)
    expect(chamadas[0].url).toBe('http://203.0.113.20/v1/audio/transcriptions')
    expect(chamadas[0].headers.authorization).toBe('Bearer chave-stt-falsa')
  })

  it('corpo Ogg Opus com content-type audio/ogg passa pelo raw() e chega ao provedor → 200', async () => {
    fixar('STT_API_KEY', 'chave-stt-falsa')
    fixar('STT_BASE_URL', 'http://203.0.113.20/v1')
    responder = () =>
      new Response(JSON.stringify({ text: 'olá', language: 'portuguese' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    const r = await s.chamar('POST', '/api/ai/stt', { raw: oggOpus(1), headers: { 'content-type': 'audio/ogg' } })
    expect(r.status).toBe(200)
    expect(chamadas).toHaveLength(1)
  })

  it('upstream 4xx em verbose_json → repete em json; 5xx → retenta UMA vez e termina em 502', async () => {
    fixar('STT_API_KEY', 'chave-stt-falsa')
    fixar('STT_BASE_URL', 'http://203.0.113.20/v1') // IP público literal: `assertPublicUrl` resolve DNS de verdade
    let n = 0
    responder = () => {
      n++
      return n === 1
        ? new Response('formato nao suportado', { status: 400 })
        : new Response(JSON.stringify({ text: 'segunda tentativa' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
    }
    const ok = await s.chamar('POST', '/api/ai/stt', {
      raw: wavDeSilencio(1),
      headers: { 'content-type': 'audio/wav' },
    })
    expect(ok.status).toBe(200)
    expect(chamadas).toHaveLength(2)

    chamadas = []
    responder = () => new Response('caiu', { status: 503 })
    const r = await s.chamar('POST', '/api/ai/stt', { raw: wavDeSilencio(1), headers: { 'content-type': 'audio/wav' } })
    expect(r.status).toBe(502)
    // FASE 4 (correção 6): o corpo do provedor ("caiu") não é mais ecoado — só código + requestId.
    const corpo502 = await r.clone().json()
    expect(corpo502.code).toBe('provedor_indisponivel')
    expect(JSON.stringify(corpo502)).not.toContain('caiu')
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/post.api.ai.stt.502.json',
    )
    /*
     * MUDOU DE NOVO COM O ADR 0007 (25/09/2026): eram 3 chamadas, agora são 2. Cada tentativa é um
     * pedido contra o limite por minuto da conta do app; com o disjuntor agora também no STT, o
     * 5xx repete UMA vez (500 ms) e depois o cliente cai no motor local. O histórico abaixo fica.
     *
     * MUDOU NA FASE 5, e a mudança é deliberada: eram 1 chamada, agora são 3.
     *
     * A caracterização gravava "5xx não repete", e isso descrevia a regra do FORMATO — 5xx não é
     * o provedor recusando `verbose_json`, então não adiantava reenviar em `json`. Continua
     * valendo, e é por isso que as três tentativas são todas em `verbose_json`.
     *
     * O que passou a existir por cima é a RETENTATIVA com espera crescente do
     * `server/ai/sttProxy.ts`: o STT não tem cascata para onde cair, e um 503 momentâneo do
     * provedor fazia o usuário perder a fala — áudio de enunciado não volta. Duas tentativas
     * extras (500 ms e 1.500 ms). O corpo da resposta ao cliente NÃO mudou: mesmo 502, mesmo
     * `code`, mesmo snapshot — só o número de tentativas antes de desistir.
     */
    expect(chamadas).toHaveLength(2)
    expect(chamadas.every((c) => String(c.url).endsWith('/audio/transcriptions'))).toBe(true)
  })

  it('429 do provedor: NÃO reenvia (nem em json, nem com espera) — 429 nuvem_ocupada com Retry-After', async () => {
    // Antes da Fase 5 o 429 caía na regra dos 4xx e disparava um reenvio IMEDIATO do mesmo áudio
    // em outro formato: dois pedidos recusados em vez de um, no momento em que o provedor pede
    // para diminuir o ritmo. A Fase 5 trocou isso por espera e retentativa; o ADR 0007 (25/09/2026)
    // tirou também a retentativa — cada 429 virava mais pedidos contra o mesmo limite — e o cliente
    // passou a receber 429 `nuvem_ocupada` (era 502) para cair no motor local na hora.
    fixar('STT_API_KEY', 'chave-stt-falsa')
    fixar('STT_BASE_URL', 'http://203.0.113.20/v1')
    let n = 0
    responder = () => {
      n++
      return n === 1
        ? new Response('rate limited', { status: 429 })
        : new Response(JSON.stringify({ text: 'passou na segunda' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
    }
    const r = await s.chamar('POST', '/api/ai/stt', { raw: wavDeSilencio(1), headers: { 'content-type': 'audio/wav' } })
    expect(r.status).toBe(429)
    expect((await r.json()).code).toBe('nuvem_ocupada')
    expect(Number(r.headers.get('retry-after'))).toBeGreaterThanOrEqual(1)
    // UMA chamada: a recusada. Nem reenvio em `json`, nem retentativa.
    expect(chamadas).toHaveLength(1)
  })

  it('cabeçalho x-model fora do formato → 400 antes de qualquer chamada ao provedor', async () => {
    // FASE 4 (correção 3): `x-model`/`x-language` iam do cabeçalho para o FormData sem validação.
    fixar('STT_API_KEY', 'chave-stt-falsa')
    fixar('STT_BASE_URL', 'http://203.0.113.20/v1')
    const r = await s.chamar('POST', '/api/ai/stt', {
      raw: wavDeSilencio(1),
      headers: { 'content-type': 'audio/wav', 'x-model': 'modelo com espaço e ; ponto-e-vírgula' },
    })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toMatch(/payload inválido/)
    expect(chamadas).toHaveLength(0)
  })
})

describe('DELETE /api/ai/credentials/:id', () => {
  it('apaga a credencial do usuário e ela some da lista; id desconhecido → 404', async () => {
    const criada = await s.post('/api/ai/credentials', {
      label: 'apagar',
      kind: 'openai',
      baseUrl: BASE_BYOK,
      defaultModel: 'm',
      secret: 'seg',
    })
    const { id } = await criada.json()
    const r = await s.del(`/api/ai/credentials/${id}`)
    expect(r.status).toBe(200)
    await expect(JSON.stringify(await resposta(r), null, 2)).toMatchFileSnapshot(
      '__snapshots__/delete.api.ai.credentials.id.json',
    )
    const lista = (await (await s.get('/api/ai/credentials')).json()) as Array<{ id: string }>
    expect(lista.some((c) => c.id === id)).toBe(false)
    const r404 = await s.del('/api/ai/credentials/00000000-0000-0000-0000-000000000000')
    expect(r404.status).toBe(404)
    await expect(JSON.stringify(await resposta(r404), null, 2)).toMatchFileSnapshot(
      '__snapshots__/delete.api.ai.credentials.id.404.json',
    )
  })
})

describe('POST /api/ai/explicar e /api/ai/resumir — IA de estudo (flag ia_de_estudo)', () => {
  /* Chamadas literais (`s.post('/api/ai/…')`): é o que o gate `rotas-sem-caracterizacao.mjs` reconhece. */
  async function pedirAmbas(): Promise<Array<[string, Response]>> {
    return [
      ['/api/ai/explicar', await s.post('/api/ai/explicar', {})],
      ['/api/ai/resumir', await s.post('/api/ai/resumir', {})],
    ]
  }
  async function flag(habilitada: boolean) {
    const flags = await s.load<any>('../../server/lib/flags')
    await flags.definirFlag('ia_de_estudo', { habilitada }, 'caracterizacao')
  }
  afterAll(() => flag(false))

  it('flag desligada → 404 recurso_indisponivel, mesmo com corpo vazio, sem chamar provedor', async () => {
    await flag(false)
    for (const [rota, r] of await pedirAmbas()) {
      expect(r.status, rota).toBe(404)
      expect((await r.json()).code, rota).toBe('recurso_indisponivel')
    }
    expect(chamadas).toHaveLength(0)
  })

  it('flag ligada e corpo inválido → 400 invalido, sem chamar provedor', async () => {
    await flag(true)
    for (const [rota, r] of await pedirAmbas()) {
      expect(r.status, rota).toBe(400)
      expect((await r.json()).code, rota).toBe('invalido')
    }
    expect(chamadas).toHaveLength(0)
  })
})

describe('POST /api/ai/assistente/* — assistente ao vivo (flag assistente_ao_vivo)', () => {
  /* Chamadas literais (`s.post('/api/ai/…')`): é o que o gate `rotas-sem-caracterizacao.mjs` reconhece. */
  async function pedirTodas(corpo: Record<string, unknown> = {}): Promise<Array<[string, Response]>> {
    return [
      ['/api/ai/assistente/expressoes', await s.post('/api/ai/assistente/expressoes', corpo)],
      ['/api/ai/assistente/termos', await s.post('/api/ai/assistente/termos', corpo)],
      ['/api/ai/assistente/como-respondo', await s.post('/api/ai/assistente/como-respondo', corpo)],
      ['/api/ai/assistente/correcao', await s.post('/api/ai/assistente/correcao', corpo)],
      ['/api/ai/assistente/como-digo', await s.post('/api/ai/assistente/como-digo', corpo)],
    ]
  }
  async function flag(habilitada: boolean) {
    const flags = await s.load<any>('../../server/lib/flags')
    await flags.definirFlag('assistente_ao_vivo', { habilitada }, 'caracterizacao')
  }
  afterAll(() => flag(false))

  it('flag desligada → 404 recurso_indisponivel, mesmo com corpo vazio, sem chamar provedor', async () => {
    await flag(false)
    for (const [rota, r] of await pedirTodas()) {
      expect(r.status, rota).toBe(404)
      expect((await r.json()).code, rota).toBe('recurso_indisponivel')
    }
    expect(chamadas).toHaveLength(0)
  })

  it('flag ligada e corpo com campo de terceiros → 400 invalido, sem chamar provedor', async () => {
    await flag(true)
    for (const [rota, r] of await pedirTodas({ frase: 'hi', lang: 'en', langDaPessoa: 'pt', falante: 'Ana' })) {
      expect(r.status, rota).toBe(400)
      expect((await r.json()).code, rota).toBe('invalido')
    }
    expect(chamadas).toHaveLength(0)
  })

  it('teto próprio: passou de 30 pedidos no minuto, 429 assistente_demais (fora do balde caro da legenda)', async () => {
    await flag(true)
    const { usageCountersRepo } = await s.load<any>('../../server/db/repositories/usageCounters')
    const { donoLocal } = await s.load<any>('../../server/lib/authContext')
    const chave = `u:${donoLocal()}`
    /* O balde é por minuto: longe da virada, para os 31 pedidos caírem no mesmo balde. */
    if (Date.now() % 60_000 > 50_000) await new Promise((r) => setTimeout(r, 60_000 - (Date.now() % 60_000) + 50))
    const balde = `rl:${Math.floor(Date.now() / 60_000)}`
    /* O balde zerado (os casos acima já gastaram alguns pedidos dele). */
    await usageCountersRepo.reset(chave, 'ratelimit:assistente', balde)
    const caroAntes = await usageCountersRepo.get(chave, 'ratelimit:caro', balde)
    const respostas: Response[] = []
    for (let i = 0; i < 31; i++) respostas.push(await s.post('/api/ai/assistente/expressoes', {}))
    expect(respostas[29].status, 'o 30º passa').not.toBe(429)
    expect(respostas[30].status, 'o 31º é recusado').toBe(429)
    expect((await respostas[30].json()).code).toBe('assistente_demais')
    expect(await usageCountersRepo.get(chave, 'ratelimit:caro', balde), 'o balde caro não mudou').toBe(caroAntes)
    expect(chamadas).toHaveLength(0)
  }, 90_000)

  it('a flag vem ANTES do teto por minuto: desligada, 404 sem contar no balde do assistente', async () => {
    await flag(false)
    const { usageCountersRepo } = await s.load<any>('../../server/db/repositories/usageCounters')
    const { donoLocal } = await s.load<any>('../../server/lib/authContext')
    const chave = `u:${donoLocal()}`
    const balde = `rl:${Math.floor(Date.now() / 60_000)}`
    const antes = await usageCountersRepo.get(chave, 'ratelimit:assistente', balde)
    const r = await s.post('/api/ai/assistente/termos', {})
    expect(r.status).toBe(404)
    expect(await usageCountersRepo.get(chave, 'ratelimit:assistente', balde)).toBe(antes)
  })
})

describe('POST /api/ai/leitura/parceiro — parceiro de leitura (flag parceiro_de_leitura)', () => {
  async function flag(habilitada: boolean) {
    const flags = await s.load<any>('../../server/lib/flags')
    await flags.definirFlag('parceiro_de_leitura', { habilitada }, 'caracterizacao')
  }
  afterAll(() => flag(false))

  it('flag desligada → 404 recurso_indisponivel, mesmo com corpo vazio, sem chamar provedor', async () => {
    await flag(false)
    const r = await s.post('/api/ai/leitura/parceiro', {})
    expect(r.status).toBe(404)
    expect((await r.json()).code).toBe('recurso_indisponivel')
    expect(chamadas).toHaveLength(0)
  })

  it('flag ligada e corpo com o livro inteiro (campo a mais) → 400 invalido, sem chamar provedor', async () => {
    await flag(true)
    const r = await s.post('/api/ai/leitura/parceiro', {
      modo: 'explicar',
      livro: { origem: 'proprio' },
      selecao: 'oi',
      trechos: [],
      nivel: 'B1',
      idiomaDoLivro: 'en',
      idiomaDaPessoa: 'pt-BR',
      livroInteiro: '...',
    })
    expect(r.status).toBe(400)
    expect((await r.json()).code).toBe('invalido')
    expect(chamadas).toHaveLength(0)
  })
})

describe('POST /api/ai/escrita — retorno da escrita da Leitura ativa (flag leitura_ativa)', () => {
  async function flag(habilitada: boolean) {
    const flags = await s.load<any>('../../server/lib/flags')
    await flags.definirFlag('leitura_ativa', { habilitada }, 'caracterizacao')
  }
  afterAll(() => flag(false))

  it('flag desligada → 404 recurso_indisponivel, mesmo com corpo vazio, sem chamar provedor', async () => {
    await flag(false)
    const r = await s.post('/api/ai/escrita', {})
    expect(r.status).toBe(404)
    expect((await r.json()).code).toBe('recurso_indisponivel')
    expect(chamadas).toHaveLength(0)
  })

  it('flag ligada e texto do acervo inexistente → 400 invalido, sem chamar provedor', async () => {
    await flag(true)
    const r = await s.post('/api/ai/escrita', { textoId: 'nao-existe', tarefa: 'reescrever', escrita: 'oi' })
    expect(r.status).toBe(400)
    expect((await r.json()).code).toBe('invalido')
    expect(chamadas).toHaveLength(0)
  })
})

describe('POST /api/ai/feedback — 👍/👎 de lista fechada (Fase B da IA paga)', () => {
  it('avaliação válida → 202, sem chamar provedor', async () => {
    const r = await s.post('/api/ai/feedback', {
      funcao: 'explicacao',
      nota: 'down',
      motivo: 'errado',
      nivel: 'nuance',
    })
    expect(r.status).toBe(202)
    expect(await r.json()).toEqual({ ok: true })
    expect(chamadas).toHaveLength(0)
  })

  it('função ou motivo fora da lista → 400; texto livre (chave a mais) → 400', async () => {
    for (const corpo of [
      { funcao: 'qualquer', nota: 'up' },
      { funcao: 'tutor', nota: 'talvez' },
      { funcao: 'tutor', nota: 'down', motivo: 'achei ruim porque…' },
      { funcao: 'tutor', nota: 'down', comentario: 'texto livre' },
      { funcao: 'tutor', nota: 'down', frase: 'see you later' },
    ]) {
      const r = await s.post('/api/ai/feedback', corpo)
      expect(r.status, JSON.stringify(corpo)).toBe(400)
    }
    expect(chamadas).toHaveLength(0)
  })

  it('teto próprio: depois de 30 avaliações no minuto, 429 feedback_demais (sem gastar o teto das chamadas de IA)', async () => {
    let ultimo: Response | undefined
    for (let i = 0; i < 31; i++) ultimo = await s.post('/api/ai/feedback', { funcao: 'resumo', nota: 'up' })
    expect(ultimo!.status).toBe(429)
    expect((await ultimo!.json()).code).toBe('feedback_demais')
  })
})

/**
 * IDOR — o usuário B tentando alcançar o recurso de A pelo id de A.
 *
 * GERADO A PARTIR DA MATRIZ (`_matriz.ts`): a lista de casos não é escrita à mão, ela sai das rotas
 * PRIVADAS que têm parâmetro no caminho, lidas do `app._router.stack`. É o que faz o teste
 * envelhecer bem — uma rota nova com `:id` não passa despercebida, ela DERRUBA a suíte no caso
 * `toda rota privada com parametro tem semeadura declarada` até alguém dizer como semeá-la.
 *
 * O que cada caso faz, nesta ordem:
 *   1. semeia um recurso NOVO do usuário A (um por caso — assim um DELETE legítimo de A no fim não
 *      contamina o caso seguinte);
 *   2. o usuário B chama a rota com o id de A, com CORPO VÁLIDO onde a rota exige corpo — um 400 de
 *      schema não prova isolamento nenhum, prova que a validação roda antes da autorização;
 *   3. confere que o recurso de A continua lá (B não pode ter efeito, nem quando a resposta é 200);
 *   4. só então A chama a mesma rota, para provar que a semeadura era real e o caso não passou por
 *      vacuidade — uma rota que responde 404 para todo mundo "isolaria" perfeitamente.
 *
 * O QUE É FALHA: 5xx, o corpo da resposta de B carregando o marcador de A, ou o recurso de A tendo
 * mudado. O esperado é 403 ou 404; qualquer outro status precisa estar em `STATUS_FORA_DO_PADRAO`
 * com a razão — as entradas de lá são respostas SEM dado e SEM efeito, registradas para não
 * passarem por normais.
 *
 * `/api/admin` fica FORA da regra de IDOR: aquelas rotas são cross-tenant por desenho (é a única
 * porta para dado de outro dono, e o `requireRole` é a guarda). Elas entram no último caso, com a
 * expectativa de 403 para quem não tem papel.
 */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'
import { lerMatriz, type Matriz } from './_matriz'

/** Aparece dentro de todo dado semeado de A. Se ele voltar numa resposta de B, vazou. */
const MARCADOR = 'zzmarcadordousuarioa'

/** WebM mínimo: os magic bytes do EBML mais enchimento — `detectarAudio` decide pelo conteúdo. */
const AUDIO_WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(60, 0x21)])

/** PNG 1×1, para a sessão de A ter capa embutida de verdade (senão `/capa` é 404 para os dois). */
const PNG_1X1 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

/**
 * Um alvo pronto: o caminho concreto com o id de A, o que mandar no corpo, e como conferir que o
 * recurso de A continua intacto depois da tentativa de B.
 */
interface Alvo {
  caminho: string
  corpo?: unknown
  raw?: Buffer
  headers?: Record<string, string>
  aindaExiste: () => Promise<boolean>
}

/**
 * As respostas que NÃO são 403 nem 404, com a razão de cada uma.
 *
 * Nenhuma delas devolve dado de A nem tem efeito — o que elas fazem é responder igual para id
 * alheio e para id inexistente, o que é a postura certa (não confirma que o id existe). Ficam
 * registradas aqui porque "200" numa tabela de IDOR precisa de explicação escrita, e não de um
 * `.toBe(200)` que alguém copiou.
 */
const STATUS_FORA_DO_PADRAO: Record<string, { status: number; razao: string }> = {
  'DELETE /api/sessions/:id': {
    status: 200,
    razao:
      'a rota lê a sessão com `sessionsRepo.get(req.userId, id)` (que devolve `undefined` para sessão alheia, e por isso nem o áudio é tocado), chama `remove` também escopado e responde `{ok:true}` sem olhar o resultado. Nada de A é apagado — o caso confere isso relendo a sessão logo depois — e a resposta é idêntica à de um id inventado.',
  },
  'DELETE /api/vocab/:id': {
    status: 200,
    razao:
      'a rota descarta o booleano de `vocabRepo.remove` e responde `{ok:true}` sempre — inclusive para id inexistente. Nada é apagado (o UPDATE tem `AND user_id`), nada de A volta, e não dá para distinguir "não era seu" de "não existe".',
  },
  'GET /api/vocab/:id/ocorrencias': {
    status: 200,
    razao:
      '`vocabRepo.ocorrencias` filtra por `user_id`, então a consulta de B devolve a lista VAZIA — o mesmo que para um id inventado. 200 com `[]` não é dado de A.',
  },
  'POST /api/vocab/:id/review': {
    status: 400,
    razao:
      '`vocabRepo.review` lança "card não encontrado" quando o `get` escopado não acha, e o `catch` da rota transforma em 400. Deveria ser 404 (é a mesma condição de `PATCH /api/vocab/:id`), mas não vaza nem altera nada — é forma de resposta, não isolamento.',
  },
  /* SEC-F0-2: os perfis do Mapeador entraram na matriz quando a leitura passou a descer em router aninhado. O `:hash` não é
     id de recurso alheio: é o hash da ESTRUTURA do baralho (o mesmo arquivo dá o mesmo hash para qualquer pessoa), e a
     chave real é `(user_id, hash)`. */
  'PUT /api/anki/perfis/:hash': {
    status: 200,
    razao:
      '`ankiPerfisRepo.gravar(req.userId, hash, …)` faz upsert no perfil DO PRÓPRIO B com aquele hash, e a resposta lista só os perfis de B. O perfil de A com o mesmo hash fica intacto — o caso confere relendo os papéis de A.',
  },
  'DELETE /api/anki/perfis/:hash': {
    status: 204,
    razao:
      '`ankiPerfisRepo.apagar(req.userId, hash)` é escopado por `user_id` e idempotente: apaga o de B (se houver) e responde 204 igual para hash inexistente. O perfil de A continua lá — o caso confere relendo a lista de A.',
  },
}

describe('IDOR — usuario B contra os recursos de A', () => {
  let s: AppDeTeste
  let m: Matriz
  let ta: string
  let tb: string
  /** Semeadura por rota, montada depois do `subirApp` porque toda ela precisa do app de pé. */
  let semeaduras: Record<string, () => Promise<Alvo>>

  beforeAll(async () => {
    /* O clipe de áudio do cartão grava no armazenamento de mídia: pasta própria e cota de 1 MB para o plano Grátis. */
    process.env.AUDIO_DIR = mkdtempSync(path.join(tmpdir(), 'babel-idor-'))
    process.env.FREE_STORAGE_MB = '1'
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
    const { criarApp } = await s.load('../../server/http/app')
    m = lerMatriz(criarApp({}))
    ta = await s.token('usuario-a')
    tb = await s.token('usuario-b')
    await (await s.load('../../server/lib/flags')).definirFlag('cartao_com_audio', { habilitada: true }, 'teste')
    /* As duas contas precisam EXISTIR antes: o `authMiddleware` provisiona no primeiro request. */
    await s.get('/api/me', ta)
    await s.get('/api/me', tb)

    /* ── semeadores, um por tipo de recurso ─────────────────────────────────────────────── */

    /** Uma sessão de A com uma fala, recém-criada. Devolve os dois ids. */
    const novaSessao = async (): Promise<{ id: string; uid: string }> => {
      const r = await s.post(
        '/api/sessions',
        {
          title: `sessao ${MARCADOR}`,
          kind: 'live',
          sourceLang: 'en',
          targetLang: 'pt',
          status: 'done',
          utterances: [
            {
              idx: 0,
              source: 'mic',
              speakerName: 'A',
              sourceLang: 'en',
              sourceText: `fala ${MARCADOR}`,
              targetLang: 'pt',
              translatedText: `traducao ${MARCADOR}`,
              tStartMs: 0,
              tEndMs: 1000,
            },
          ],
        },
        ta,
      )
      const criada = (await r.json()) as { id: string }
      const detalhe = (await (await s.get(`/api/sessions/${criada.id}`, ta)).json()) as {
        utterances: Array<{ id: string }>
      }
      return { id: criada.id, uid: detalhe.utterances[0].id }
    }
    const sessaoExiste = (id: string) => async () => (await s.get(`/api/sessions/${id}`, ta)).status === 200

    /** O clipe de áudio de A: um Ogg mínimo. `clipeDeAExiste` confere (direto no repositório) que o clipe de A continua como estava. */
    const clipeDeTeste = Buffer.concat([Buffer.from('OggS'), Buffer.alloc(296, 5)])
    const clipeDeAExiste = (id: string, bytes?: number) => async () => {
      const { vocabRepo } = await s.load('../../server/db/repositories/vocab')
      const c = await vocabRepo.clipeDoCartao('usuario-a', id)
      /* Sem `bytes` não houve upload ainda (caso do PUT): "intacto" é continuar SEM clipe; com `bytes`, é continuar com ele. */
      return bytes === undefined ? !c?.chave : c?.chave === `clipe-${id}.ogg` && c.bytes === bytes
    }

    /**
     * Um cartão de vocabulário de A, um por rota.
     *
     * A PALAVRA PRECISA SER PALAVRA. A primeira versão semeava `${MARCADOR}1`, `${MARCADOR}2`… e o
     * `bulkAdd` descartava tudo em silêncio: a régua de qualidade (`core/learning/quality.ts`)
     * reprova dígito na palavra como `palavra-ruido`. O marcador foi para a TRADUÇÃO, que é o campo
     * que volta no corpo das respostas e é onde o vazamento apareceria.
     */
    const novoCartao = async (palavra: string): Promise<string> => {
      await s.post(
        '/api/vocab/bulk-add',
        {
          cards: [
            {
              word: palavra,
              back: `traducao ${MARCADOR}`,
              sentence: `frase com ${palavra}.`,
              srcLang: 'en',
              tgtLang: 'pt',
            },
          ],
        },
        ta,
      )
      const lista = (await (await s.get('/api/vocab', ta)).json()) as Array<{ id: string; word: string }>
      const achado = lista.find((c) => c.word === palavra)
      if (!achado) throw new Error(`semeadura de cartão falhou: ${palavra}`)
      return achado.id
    }
    const cartaoExiste = (id: string) => async () => {
      const lista = (await (await s.get('/api/vocab', ta)).json()) as Array<{ id: string }>
      return lista.some((c) => c.id === id)
    }

    /** Um baralho Anki de A com uma nota e um ledger de import — sem `.apkg`, direto no repositório. */
    const { ankiRepo } = await s.load('../../server/db/repositories/anki')
    const { asUserId } = await s.load('../../server/lib/authContext')
    const A = asUserId('usuario-a')
    let contadorDeDeck = 0
    const novoBaralho = async (): Promise<{ deckId: string; importId: string }> => {
      const n = ++contadorDeDeck
      const deck = await ankiRepo.criarOuAcharDeck(A, {
        nome: `baralho ${MARCADOR} ${n}`,
        arquivoOrigem: `${MARCADOR}-${n}.apkg`,
      })
      const imp = await ankiRepo.criarImport(A, { deckId: deck.id, arquivo: `${MARCADOR}-${n}.apkg` })
      await ankiRepo.gravarNotas(A, deck.id, imp.id, [
        { guid: `${MARCADOR}-${n}`, frente: `frente ${MARCADOR}`, verso: `verso ${MARCADOR}` },
      ])
      return { deckId: deck.id, importId: imp.id }
    }
    const baralhoExiste = (id: string) => async () => {
      const decks = (await (await s.get('/api/anki/decks', ta)).json()) as Array<{ id: string }>
      return decks.some((d) => d.id === id)
    }

    /** Uma nota de `.apkg` já lida pelo navegador, no formato do lote de `/api/anki/imports/:id/notas`. */
    const notaAnki = (palavra: string) => ({
      notetype: 'Basic',
      campos: ['Front', 'Back'],
      camposBrutos: { Front: palavra, Back: `traducao ${MARCADOR}` },
      frente: palavra,
      verso: `traducao ${MARCADOR}`,
      tags: [],
    })
    /** Um import de A ABERTO (estado `gravando`), pela própria rota de abrir. Um baralho por import. */
    let contadorDeImport = 0
    const novoImport = async (): Promise<{ importId: string }> => {
      const n = ++contadorDeImport
      const r = await s.post(
        '/api/anki/imports',
        {
          arquivo: `import-${MARCADOR}-${n}.apkg`,
          bytes: 1234,
          formato: 'collection.anki21b',
          nomeNoArquivo: null,
          campos: ['Front', 'Back'],
          totalNoArquivo: 1,
          truncado: false,
          idiomaOrigem: 'en',
          idiomaAlvo: 'pt',
          amostra: [{ frente: 'meadow', verso: `traducao ${MARCADOR}` }],
        },
        ta,
      )
      if (r.status !== 200) throw new Error(`semeadura de import falhou: ${r.status}`)
      return (await r.json()) as { importId: string }
    }
    const importIntacto = (id: string, notasLidas: number) => async () => {
      const imp = await ankiRepo.lerImport(A, id)
      return imp?.estado === 'gravando' && imp.notasLidas === notasLidas
    }

    /** Um perfil de mapeamento de A (flag `anki_mapeador` ligada para todos: só a posse impede B). */
    let contadorDePerfil = 0
    const novoPerfil = async (): Promise<string> => {
      await (await s.load('../../server/lib/flags')).definirFlag('anki_mapeador', { habilitada: true }, 'teste')
      const hash = (++contadorDePerfil).toString(16).padStart(16, 'a')
      const r = await s.put(`/api/anki/perfis/${hash}`, { papeis: ['palavra', 'significado'] }, ta)
      if (r.status !== 200) throw new Error(`semeadura de perfil falhou: ${r.status}`)
      return hash
    }
    const perfilIntacto = (hash: string) => async () => {
      const r = (await (await s.get('/api/anki/perfis', ta)).json()) as {
        perfis: Array<{ estruturaHash: string; papeis: string[] }>
      }
      return r.perfis.find((p) => p.estruturaHash === hash)?.papeis.join() === 'palavra,significado'
    }

    /** Uma credencial de IA de A (o segredo vai cifrado para `secrets`; a rota nunca o devolve). */
    const novaCredencial = async (): Promise<string> => {
      const r = await s.post(
        '/api/ai/credentials',
        { label: `credencial ${MARCADOR}`, kind: 'openai', secret: `sk-${MARCADOR}` },
        ta,
      )
      return ((await r.json()) as { id: string }).id
    }
    const credencialExiste = (id: string) => async () => {
      const lista = (await (await s.get('/api/ai/credentials', ta)).json()) as Array<{ id: string }>
      return lista.some((c) => c.id === id)
    }

    /* Uma entrada do glossário de A (D3 da Fase D), direto no repositório: a gravação pela rota exige
       a Tradução Nuance, e A é Grátis aqui. O marcador vai na TRADUÇÃO, o campo que volta no corpo. */
    const { glossarioRepo } = await s.load('../../server/db/repositories/glossario')
    let contadorDeGlossario = 0
    /** Um menor vinculado a A e já no grupo da Família dela (a flag e o plano Família de A e de B ligados). */
    const novoMenorDaFamilia = async (): Promise<string> => {
      const { flags } = { flags: await s.load('../../server/lib/flags') }
      const { vinculosRepo } = await s.load('../../server/db/repositories/vinculos')
      const { subscriptionsRepo } = await s.load('../../server/db/repositories/subscriptions')
      await flags.definirFlag('venda_familia', { habilitada: true }, 'teste')
      for (const u of ['usuario-a', 'usuario-b'])
        await subscriptionsRepo.upsert(u, { plan: 'familia', status: 'active' })
      const menor = `menor-idor-${++contadorDeMenores}`
      const { token } = await vinculosRepo.convidar(menor, 'mae@exemplo.com')
      await vinculosRepo.aceitar(token, { responsavelUserId: 'usuario-a', nomeDoResponsavel: 'A', consentimento: null })
      await familiaRepo.incluir('usuario-a', menor, 30)
      return menor
    }
    let contadorDeMenores = 0
    const familiaRepo = (await s.load('../../server/db/repositories/familia')).familiaRepo

    const novaEntradaDoGlossario = async (): Promise<string> => {
      const n = ++contadorDeGlossario
      const r = await glossarioRepo.gravar(
        A,
        { origem: 'en', destino: 'pt', termo: `termo ${n}`, termoNorm: `termo ${n}`, traducao: `traducao ${MARCADOR}` },
        500,
      )
      if (!r.ok) throw new Error('semeadura do glossário falhou')
      return r.entrada.id
    }
    const entradaDoGlossarioExiste = (id: string) => async () => {
      const r = (await (await s.get('/api/ai/glossario', ta)).json()) as { entradas: Array<{ id: string }> }
      return r.entradas.some((e) => e.id === id)
    }

    /* Uma anotação do leitor de A (L2), pelo repositório; a nota leva o marcador. */
    const { anotacoesDeLeituraRepo } = await s.load('../../server/db/repositories/anotacoesDeLeitura')
    let contadorDeAnotacao = 0
    const novaAnotacaoDeLeitura = async (): Promise<string> => {
      const id = `idor-anotacao-${String(++contadorDeAnotacao).padStart(4, '0')}`
      const r = await anotacoesDeLeituraRepo.gravarLote(A, [
        {
          id,
          livroId: 'arq:idor',
          tipo: 'nota',
          alvo: { cfi: 'epubcfi(/6/4!/4/2/1:0)', citacao: { exact: 'trecho', prefix: '', suffix: '' } },
          cor: 'azul',
          nota: `nota ${MARCADOR}`,
          criadoEm: 1,
          atualizadoEm: 1,
          apagadoEm: null,
        },
      ])
      if (r.gravadas.length !== 1) throw new Error('semeadura da anotação falhou')
      return id
    }
    const anotacaoViva = (id: string) => async () => {
      const r = (await (await s.get('/api/leitura/anotacoes', ta)).json()) as {
        anotacoes: Array<{ id: string; apagadoEm: number | null }>
      }
      return r.anotacoes.some((a) => a.id === id && a.apagadoEm == null)
    }

    semeaduras = {
      'DELETE /api/leitura/anotacoes/:id': async () => {
        const id = await novaAnotacaoDeLeitura()
        return { caminho: `/api/leitura/anotacoes/${id}`, aindaExiste: anotacaoViva(id) }
      },
      'GET /api/sessions/:id': async () => {
        const { id } = await novaSessao()
        return { caminho: `/api/sessions/${id}`, aindaExiste: sessaoExiste(id) }
      },
      'PATCH /api/sessions/:id': async () => {
        const { id } = await novaSessao()
        return { caminho: `/api/sessions/${id}`, corpo: { title: 'renomeado por B' }, aindaExiste: sessaoExiste(id) }
      },
      'DELETE /api/sessions/:id': async () => {
        const { id } = await novaSessao()
        return { caminho: `/api/sessions/${id}`, aindaExiste: sessaoExiste(id) }
      },
      'PATCH /api/sessions/:id/meta': async () => {
        const { id } = await novaSessao()
        return { caminho: `/api/sessions/${id}/meta`, corpo: { pinned: true }, aindaExiste: sessaoExiste(id) }
      },
      /* Lote da captura longa (salvar em pedaços): B não pode acrescentar nem trocar falas na
         sessão de A — o repositório só acha a sessão pelo dono (`appendUtterances` → `get`). */
      'POST /api/sessions/:id/utterances': async () => {
        const { id } = await novaSessao()
        return {
          caminho: `/api/sessions/${id}/utterances`,
          corpo: {
            utterances: [
              {
                idx: 0,
                source: 'mic',
                speakerName: 'B',
                sourceLang: 'en',
                sourceText: 'acrescentado por B',
                targetLang: 'pt',
                translatedText: 'x',
                tStartMs: 0,
                tEndMs: 10,
              },
            ],
          },
          aindaExiste: sessaoExiste(id),
        }
      },
      'PUT /api/sessions/:id/utterances': async () => {
        const { id } = await novaSessao()
        return {
          caminho: `/api/sessions/${id}/utterances`,
          corpo: {
            utterances: [
              {
                idx: 0,
                source: 'mic',
                speakerName: 'B',
                sourceLang: 'en',
                sourceText: 'sobrescrito por B',
                targetLang: 'pt',
                translatedText: 'x',
                tStartMs: 0,
                tEndMs: 10,
              },
            ],
          },
          aindaExiste: sessaoExiste(id),
        }
      },
      'PATCH /api/sessions/utterances/:uid': async () => {
        const { id, uid } = await novaSessao()
        return {
          caminho: `/api/sessions/utterances/${uid}`,
          corpo: { sourceText: 'sobrescrito por B' },
          /* Aqui "intacto" é mais do que existir: o texto de A não pode ter mudado. */
          aindaExiste: async () => {
            const d = (await (await s.get(`/api/sessions/${id}`, ta)).json()) as {
              utterances: Array<{ id: string; sourceText: string }>
            }
            return d.utterances.some((u) => u.id === uid && u.sourceText.includes(MARCADOR))
          },
        }
      },
      'GET /api/sessions/:id/capa': async () => {
        const { id } = await novaSessao()
        await s.patch(`/api/sessions/${id}/meta`, { imageUrl: PNG_1X1 }, ta)
        return { caminho: `/api/sessions/${id}/capa`, aindaExiste: sessaoExiste(id) }
      },
      'POST /api/sessions/:id/audio': async () => {
        const { id } = await novaSessao()
        return {
          caminho: `/api/sessions/${id}/audio`,
          raw: AUDIO_WEBM,
          headers: { 'content-type': 'audio/webm' },
          aindaExiste: sessaoExiste(id),
        }
      },
      'GET /api/sessions/:id/audio': async () => {
        const { id } = await novaSessao()
        await s.chamar('POST', `/api/sessions/${id}/audio`, {
          token: ta,
          raw: AUDIO_WEBM,
          headers: { 'content-type': 'audio/webm' },
        })
        return { caminho: `/api/sessions/${id}/audio`, aindaExiste: sessaoExiste(id) }
      },
      'GET /api/vocab/:id/ocorrencias': async () => {
        const id = await novoCartao('harvest')
        return { caminho: `/api/vocab/${id}/ocorrencias`, aindaExiste: cartaoExiste(id) }
      },
      'GET /api/vocab/:id/memoria': async () => {
        const id = await novoCartao('meadow')
        return { caminho: `/api/vocab/${id}/memoria`, aindaExiste: cartaoExiste(id) }
      },
      'POST /api/vocab/:id/desfazer': async () => {
        const id = await novoCartao('orchard')
        return {
          caminho: `/api/vocab/${id}/desfazer`,
          corpo: { box: 1, dueAt: 0, stability: null, difficulty: null, reps: null, lapses: null, lastReview: null },
          aindaExiste: cartaoExiste(id),
        }
      },
      'PATCH /api/vocab/:id': async () => {
        const id = await novoCartao('garden')
        return { caminho: `/api/vocab/${id}`, corpo: { back: 'reescrito por B' }, aindaExiste: cartaoExiste(id) }
      },
      'POST /api/vocab/:id/review': async () => {
        const id = await novoCartao('bridge')
        return { caminho: `/api/vocab/${id}/review`, corpo: { grade: 3 }, aindaExiste: cartaoExiste(id) }
      },
      'PUT /api/vocab/:id/etiquetas': async () => {
        const id = await novoCartao('birch')
        await s.put(`/api/vocab/${id}/etiquetas`, { etiquetas: [`de-a-${MARCADOR}`] }, ta)
        return {
          caminho: `/api/vocab/${id}/etiquetas`,
          corpo: { etiquetas: ['escrita-por-b'] },
          // O cartão continua lá E as etiquetas de A não mudaram (B não escreve por cima).
          aindaExiste: async () => {
            const lista = (await (await s.get('/api/vocab', ta)).json()) as Array<{ id: string; etiquetas: string[] }>
            return lista.find((c) => c.id === id)?.etiquetas.join() === `de-a-${MARCADOR}`
          },
        }
      },
      'PUT /api/vocab/:id/nota': async () => {
        const id = await novoCartao('willow')
        await s.put(`/api/vocab/${id}/nota`, { nota: `nota de A ${MARCADOR}` }, ta)
        return {
          caminho: `/api/vocab/${id}/nota`,
          corpo: { nota: 'escrita por B' },
          // O cartão continua lá E a nota de A não mudou (B não escreve por cima).
          aindaExiste: async () => {
            const lista = (await (await s.get('/api/vocab', ta)).json()) as Array<{ id: string; nota: string | null }>
            return lista.find((c) => c.id === id)?.nota === `nota de A ${MARCADOR}`
          },
        }
      },
      /* A bandeira (flag `estudo_revisao_v2`): flag ligada para todos, de propósito, para que só a posse impeça B. */
      /* O clipe de áudio na conta: com a flag ligada, A sobe um clipe e o caso confere que B não o lê, não o troca e não o apaga. */
      'PUT /api/vocab/:id/audio': async () => {
        const id = await novoCartao('willow')
        return {
          caminho: `/api/vocab/${id}/audio`,
          raw: clipeDeTeste,
          headers: { 'content-type': 'audio/ogg', 'x-duracao-ms': '3000' },
          aindaExiste: clipeDeAExiste(id),
        }
      },
      'GET /api/vocab/:id/audio': async () => {
        const id = await novoCartao('birch')
        await s.chamar('PUT', `/api/vocab/${id}/audio`, {
          raw: clipeDeTeste,
          headers: { 'content-type': 'audio/ogg', 'x-duracao-ms': '3000' },
          token: ta,
        })
        return { caminho: `/api/vocab/${id}/audio`, aindaExiste: clipeDeAExiste(id, clipeDeTeste.length) }
      },
      'DELETE /api/vocab/:id/audio': async () => {
        const id = await novoCartao('aspen')
        await s.chamar('PUT', `/api/vocab/${id}/audio`, {
          raw: clipeDeTeste,
          headers: { 'content-type': 'audio/ogg', 'x-duracao-ms': '3000' },
          token: ta,
        })
        return { caminho: `/api/vocab/${id}/audio`, aindaExiste: clipeDeAExiste(id, clipeDeTeste.length) }
      },
      'PUT /api/vocab/:id/bandeira': async () => {
        const { flags } = { flags: await s.load('../../server/lib/flags') }
        await flags.definirFlag('estudo_revisao_v2', { habilitada: true }, 'teste')
        const id = await novoCartao('cedar')
        await s.put(`/api/vocab/${id}/bandeira`, { bandeira: 3 }, ta)
        return {
          caminho: `/api/vocab/${id}/bandeira`,
          corpo: { bandeira: 6 },
          aindaExiste: async () => {
            const lista = (await (await s.get('/api/vocab', ta)).json()) as Array<{
              id: string
              bandeira: number | null
            }>
            return lista.find((c) => c.id === id)?.bandeira === 3
          },
        }
      },
      'DELETE /api/vocab/:id': async () => {
        const id = await novoCartao('lantern')
        return { caminho: `/api/vocab/${id}`, aindaExiste: cartaoExiste(id) }
      },
      'GET /api/anki/decks/:id/notas': async () => {
        const { deckId } = await novoBaralho()
        return { caminho: `/api/anki/decks/${deckId}/notas`, aindaExiste: baralhoExiste(deckId) }
      },
      'POST /api/anki/decks/:id/ativar': async () => {
        const { deckId } = await novoBaralho()
        return { caminho: `/api/anki/decks/${deckId}/ativar`, corpo: { limite: 1 }, aindaExiste: baralhoExiste(deckId) }
      },
      'GET /api/anki/decks/:id/estruturas': async () => {
        const { deckId } = await novoBaralho()
        return { caminho: `/api/anki/decks/${deckId}/estruturas`, aindaExiste: baralhoExiste(deckId) }
      },
      'POST /api/anki/decks/:id/remapear': async () => {
        const { deckId } = await novoBaralho()
        return {
          caminho: `/api/anki/decks/${deckId}/remapear`,
          corpo: { mapeamentos: [{ estruturaHash: 'h', papeis: ['palavra', 'significado'] }] },
          aindaExiste: baralhoExiste(deckId),
        }
      },
      'POST /api/anki/decks/:id/desativar': async () => {
        const { deckId } = await novoBaralho()
        return { caminho: `/api/anki/decks/${deckId}/desativar`, corpo: {}, aindaExiste: baralhoExiste(deckId) }
      },
      'DELETE /api/anki/decks/:id': async () => {
        const { deckId } = await novoBaralho()
        return { caminho: `/api/anki/decks/${deckId}`, corpo: { confirmar: true }, aindaExiste: baralhoExiste(deckId) }
      },
      'GET /api/anki/imports/:id': async () => {
        const { deckId, importId } = await novoBaralho()
        return { caminho: `/api/anki/imports/${importId}`, aindaExiste: baralhoExiste(deckId) }
      },
      /* SEC-F0-2: a importação em lotes (`ankiImportsRouter`, montado DENTRO do `ankiRouter`). A abre o import pela rota;
         B tenta mandar lote e fechar no import de A. "Intacto" é o import de A continuar aberto e com as mesmas notas lidas. */
      'POST /api/anki/imports/:id/notas': async () => {
        const { importId } = await novoImport()
        return {
          caminho: `/api/anki/imports/${importId}/notas`,
          corpo: { notas: [notaAnki('meadow')] },
          aindaExiste: importIntacto(importId, 0),
        }
      },
      'POST /api/anki/imports/:id/fechar': async () => {
        const { importId } = await novoImport()
        await s.post(`/api/anki/imports/${importId}/notas`, { notas: [notaAnki('harbor')] }, ta)
        return { caminho: `/api/anki/imports/${importId}/fechar`, corpo: {}, aindaExiste: importIntacto(importId, 1) }
      },
      'PUT /api/anki/perfis/:hash': async () => {
        const hash = await novoPerfil()
        return {
          caminho: `/api/anki/perfis/${hash}`,
          corpo: { papeis: ['frase', 'significado'] },
          aindaExiste: perfilIntacto(hash),
        }
      },
      'DELETE /api/anki/perfis/:hash': async () => {
        const hash = await novoPerfil()
        return { caminho: `/api/anki/perfis/${hash}`, aindaExiste: perfilIntacto(hash) }
      },
      'DELETE /api/ai/credentials/:id': async () => {
        const id = await novaCredencial()
        return { caminho: `/api/ai/credentials/${id}`, aindaExiste: credencialExiste(id) }
      },
      /* A FAMÍLIA (economia de uso, 2.10): A é responsável com o plano Família e um menor vinculado já no grupo dela.
         B TAMBÉM tem a flag e o plano, de propósito: só a posse (grupo e vínculo de A) o impede. */
      'PATCH /api/responsavel/familia/menores/:menorId': async () => {
        const menor = await novoMenorDaFamilia()
        return {
          caminho: `/api/responsavel/familia/menores/${menor}`,
          corpo: { tetoNuvemMin: 0 },
          aindaExiste: async () => (await familiaRepo.doGrupo('usuario-a', menor))?.tetoNuvemMin === 30,
        }
      },
      'DELETE /api/responsavel/familia/menores/:menorId': async () => {
        const menor = await novoMenorDaFamilia()
        return {
          caminho: `/api/responsavel/familia/menores/${menor}`,
          aindaExiste: async () => (await familiaRepo.doGrupo('usuario-a', menor)) !== null,
        }
      },
      'POST /api/responsavel/familia/menores/:menorId/apagar': async () => {
        const menor = await novoMenorDaFamilia()
        return {
          caminho: `/api/responsavel/familia/menores/${menor}/apagar`,
          corpo: { confirmar: true },
          aindaExiste: async () => (await familiaRepo.doGrupo('usuario-a', menor)) !== null,
        }
      },
      'DELETE /api/ai/glossario/:id': async () => {
        const id = await novaEntradaDoGlossario()
        return { caminho: `/api/ai/glossario/${id}`, aindaExiste: entradaDoGlossarioExiste(id) }
      },
    }
    /* Migração do banco efêmero + provisionamento das duas contas passam dos 10 s de default. */
  }, 60_000)

  afterAll(async () => {
    delete process.env.AUDIO_DIR
    delete process.env.FREE_STORAGE_MB
    await s?.encerrar()
  })

  /** As rotas que a matriz manda testar: privadas, com parâmetro, fora de `/api/admin`. */
  const alvosDaMatriz = () =>
    m.rotas.filter((r) => r.privada && r.parametros.length > 0 && !r.caminho.startsWith('/api/admin'))

  it('toda rota privada com parametro tem semeadura declarada', () => {
    const chaves = alvosDaMatriz().map((r) => r.chave)
    expect(chaves.length, 'a matriz não encontrou rota com parâmetro — a leitura da pilha quebrou').toBeGreaterThan(10)
    const semSemeadura = chaves.filter((c) => !(c in semeaduras))
    expect(semSemeadura, 'rota com id no caminho e sem caso de IDOR: declare a semeadura em `idor.test.ts`').toEqual([])
    const orfas = Object.keys(semeaduras).filter((c) => !chaves.includes(c))
    expect(orfas, 'semeadura para rota que não existe mais: apague').toEqual([])
  })

  it('B nao alcanca o recurso de A em nenhuma rota com id no caminho', async () => {
    const resultados: Array<{ chave: string; statusB: number; statusA: number; vazou: boolean; intacto: boolean }> = []
    const achados: string[] = []

    for (const rota of alvosDaMatriz()) {
      const alvo = await semeaduras[rota.chave]()
      const opcoes = { body: alvo.corpo, raw: alvo.raw, headers: alvo.headers }

      const rB = await s.chamar(rota.metodo, alvo.caminho, { ...opcoes, token: tb })
      const corpoB = await rB.text()
      const vazou = corpoB.includes(MARCADOR)
      const intacto = await alvo.aindaExiste()

      /* A por ÚLTIMO: alguns verbos são destrutivos, e é a confirmação de que a semeadura vale. */
      const rA = await s.chamar(rota.metodo, alvo.caminho, { ...opcoes, token: ta })

      resultados.push({ chave: rota.chave, statusB: rB.status, statusA: rA.status, vazou, intacto })

      if (rB.status === 200 && vazou) {
        // ACHADO DE SEGURANCA: 200 com dado de A para o token de B — não corrigido aqui de
        // propósito (decisão do dono, Fase 4). Ver o relatório da rodada.
        achados.push(`${rota.chave}: 200 com dado de A no corpo`)
      }
    }

    if (process.env.MATRIZ === '1') {
      const linhas = [
        '',
        '## IDOR — B contra A',
        '',
        '| Rota | B | A | vazou? | recurso de A intacto? |',
        '| --- | --- | --- | --- | --- |',
      ]
      for (const r of resultados)
        linhas.push(
          `| \`${r.chave}\` | ${r.statusB} | ${r.statusA} | ${r.vazou ? 'SIM' : 'não'} | ${r.intacto ? 'sim' : 'NÃO'} |`,
        )
      console.log(`${linhas.join('\n')}\n`)
    }

    /* 1. o corpo de B nunca carrega o marcador de A — é a definição operacional de vazamento. */
    expect(achados, 'ACHADO DE SEGURANCA: rota devolvendo dado de outro usuário').toEqual([])
    expect(resultados.filter((r) => r.vazou).map((r) => r.chave)).toEqual([])

    /* 2. a tentativa de B não teve efeito nenhum sobre o recurso de A. */
    expect(
      resultados.filter((r) => !r.intacto).map((r) => r.chave),
      'a chamada de B alterou o recurso de A',
    ).toEqual([])

    /* 3. nada de 5xx: uma exceção não tratada é falha de isolamento com outro nome (e, em rota de
          escrita, um vetor barato de derrubar o processo com id alheio). */
    expect(resultados.filter((r) => r.statusB >= 500).map((r) => r.chave)).toEqual([])

    /* 4. o status é 403 ou 404, ou está registrado com a razão em `STATUS_FORA_DO_PADRAO`. */
    const foraDoPadrao = resultados.filter((r) => r.statusB !== 403 && r.statusB !== 404)
    const naoRegistradas = foraDoPadrao
      .filter((r) => STATUS_FORA_DO_PADRAO[r.chave]?.status !== r.statusB)
      .map((r) => `${r.chave} respondeu ${r.statusB}`)
    expect(
      naoRegistradas,
      'status inesperado para acesso cruzado: registre em STATUS_FORA_DO_PADRAO com a razão, ou corrija a rota',
    ).toEqual([])

    /* 5. o caso não passou por vacuidade: a MESMA chamada, com o token de A, funciona. */
    const semeaduraMorta = resultados
      .filter((r) => r.statusA === 404 || r.statusA === 401 || r.statusA === 403)
      .map((r) => `${r.chave} respondeu ${r.statusA} para o próprio dono`)
    expect(semeaduraMorta, 'a semeadura não produziu recurso alcançável — o caso estaria "isolando" o nada').toEqual([])
  }, 60_000)

  it('as excecoes de status registradas ainda descrevem o comportamento', () => {
    for (const [chave, { razao }] of Object.entries(STATUS_FORA_DO_PADRAO)) {
      expect(
        m.rotas.some((r) => r.chave === chave),
        `exceção para rota inexistente: ${chave}`,
      ).toBe(true)
      expect(razao.trim().length, `${chave} sem razão escrita`).toBeGreaterThan(40)
    }
  })

  /**
   * `/api/admin` é cross-tenant POR DESENHO — é a única porta para dado de outro dono, e o que a
   * fecha é o `requireRole`, não o escopo por `UserId`. Então a pergunta muda: em vez de "B alcança
   * o recurso de A?", é "quem não tem papel é barrado em TODAS elas?".
   */
  it('rotas de /api/admin respondem 403 para usuario sem papel', async () => {
    const rotas = m.rotas.filter((r) => r.caminho.startsWith('/api/admin'))
    expect(rotas.length).toBeGreaterThanOrEqual(9)
    const corpos: Record<string, unknown> = {
      'PATCH /api/admin/users/:id': { role: 'admin' },
      'PATCH /api/admin/users/:id/plan': { plan: 'pro' },
    }
    const fora: string[] = []
    /* Com segundo fator (aal2): o que este teste prova é o PAPEL; sem aal2, a porta do 2FA (aal.ts) recusaria antes. */
    const tbAal2 = await s.token('usuario-b', { aal: 'aal2' })
    for (const rota of rotas) {
      /* O id de A no lugar do parâmetro: é a tentativa realista — B mirando a conta de A. */
      const caminho = rota.caminho.replace(/:\w+/g, 'usuario-a')
      const r = await s.chamar(rota.metodo, caminho, { body: corpos[rota.chave], token: tbAal2 })
      const texto = await r.text()
      if (r.status !== 403 || texto.includes(MARCADOR)) fora.push(`${rota.chave} → ${r.status}`)
    }
    expect(fora, 'rota admin alcançada por conta sem papel').toEqual([])
  }, 30_000)
})

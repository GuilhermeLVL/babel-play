/** Rotas de sessões (montadas em `/api/sessions`). */
import { randomUUID } from 'node:crypto'
import { mkdir, rm } from 'node:fs/promises'
import path from 'node:path'

import { type Request, type Response, Router } from 'express'

import { sessionsRepo } from '../db/repositories/sessions'
import { utterancesRepo } from '../db/repositories/utterances'
import { armazenamentoDoAmbiente } from '../lib/armazenamento'
import { aliviarListagem, aliviarMeta, lerCapaEmbutida } from '../lib/capaDeSessao'
import { apagarClipesDaSessao } from '../lib/clipeDoCartao'
import {
  CorpoGrandeDemais,
  CorpoInterrompido,
  descartarRestoDoCorpo,
  fonteDoCorpo,
  receberCorpo,
  receberCorpoEmArquivo,
  tamanhoDeclarado,
} from '../lib/corpoRecebido'
import { vagaDeCorpoGrande } from '../lib/corposGrandes'
import { erroDeRota } from '../lib/erroDeRota'
import { log } from '../lib/logger'
import { envelopeDeErro } from '../lib/respostaDeErro'
import { temDisco } from '../lib/runtime'
import { ajustarArmazenamento, corpoDeRecusa, liberarArmazenamento, reservarArmazenamento } from '../lib/storageQuota'
import { respostaDoTetoDoR2, semTeto } from '../lib/tetoDoR2'
import { detectarAudio, FORMATOS_DE_AUDIO_ACEITOS } from '../lib/tipoDeArquivo'
import {
  appendUtterancesSchema,
  createSessionSchema,
  idParamSchema,
  isSafeImageUrl,
  parseOr400,
  patchMetaSchema,
  patchSessionSchema,
  patchUtteranceSchema,
  relabelUtterancesSchema,
  replaceUtterancesSchema,
} from '../validation'

export const sessionsRouter = Router({ caseSensitive: true })

/**
 * Diretório de áudios gravados das sessões (fora do git; ver /data no .gitignore).
 * Exportado para o router de importação gravar o áudio baixado (YouTube) no MESMO store.
 *
 * P0-3 da auditoria: era fixo em `process.cwd()`, então o arquivo ficava preso ao disco da
 * réplica que recebeu o upload — outra réplica respondia `404 arquivo ausente` (a linha do
 * banco replica, o arquivo não). Com `AUDIO_DIR` no env, todas as réplicas apontam para o
 * MESMO volume compartilhado.
 *
 * O default preserva o comportamento do self-host: quem não define nada não muda de lugar.
 *
 * LIMITE: um volume compartilhado resolve multi-réplica no mesmo storage. Para múltiplos
 * hosts sem storage comum, o certo continua sendo object store (S3/R2) — ver 04-scalability §4.
 */
/**
 * Resolve o diretorio de audio a partir do ambiente. PURA, e isso conserta um teste instavel.
 *
 * `AUDIO_DIR` continua sendo resolvida UMA vez por processo (`audioDir()`, logo abaixo) — esse e o
 * padrao correto e nao mudou. O que mudou e existir uma forma de verificar a REGRA sem reimportar
 * o modulo: `tests/integration/audio-dir-config.test.ts` usava `vi.resetModules()` + `await
 * import(...)`, e este modulo puxa a pilha inteira do banco. Sob carga da maquina, a importacao
 * estourava o prazo e o teste falhava — observado duas vezes durante a auditoria (uma com duas
 * varreduras Docker em curso, outra logo apos a matriz de capacidade), passando sempre com a
 * maquina ociosa. Teste que depende da carga da maquina nao distingue regressao de ruido.
 */
export function resolverAudioDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.AUDIO_DIR ? path.resolve(env.AUDIO_DIR) : path.join(process.cwd(), 'data', 'audio')
}

/* Resolvidos no PRIMEIRO USO e memoizados (Fase 2, boot preguiçoso): num Worker o ambiente não existe
   no carregamento do módulo. O valor continua um só por processo, como era a const de módulo. */
let audioDirResolvido: string | undefined
let armazenamento: ReturnType<typeof armazenamentoDoAmbiente> | undefined

export function audioDir(): string {
  audioDirResolvido ??= resolverAudioDir()
  return audioDirResolvido
}

/**
 * F5-02 — a mídia passa a sair por UM seam. O filesystem continua sendo o padrão; com as quatro
 * `S3_*` no ambiente, as MESMAS chamadas vão para object storage sem tocar nas rotas.
 * Exportado porque `me.ts` apaga a mídia do titular pelo mesmo store (uma instância só).
 */
export function armazenamentoDeMidia(): ReturnType<typeof armazenamentoDoAmbiente> {
  armazenamento ??= armazenamentoDoAmbiente(audioDir())
  return armazenamento
}

/**
 * S-14: resolve um nome de arquivo DENTRO de `AUDIO_DIR` e recusa qualquer coisa que ESCAPE do
 * diretório (`../…`). Hoje os nomes são UUIDs gerados pelo servidor — isto é defesa em profundidade:
 * um único ponto que aceite nome externo não vira leitura/escrita de arquivo arbitrária.
 *
 * Continua valendo com o seam ligado: é uma checagem SINTÁTICA do nome, feita antes de ele chegar ao
 * store, e é o que distingue "nome inválido" (400) de "objeto ausente" (404).
 */
export function resolveInAudioDir(name: string): string {
  const base = path.resolve(audioDir())
  const resolved = path.resolve(base, name)
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new Error('caminho de áudio fora do diretório permitido')
  }
  return resolved
}

function readMeta(metaStr: string | null): Record<string, any> {
  try {
    return metaStr ? JSON.parse(metaStr) : {}
  } catch {
    return {}
  }
}

/**
 * C7 — a listagem devolve a capa como URL, nunca embutida.
 * Medido antes: 1.045 dos 1.074 KiB desta resposta eram data-URI de imagem, de apenas DUAS das
 * 70 sessões, retransmitidos a cada carga de página. Ver `server/lib/capaDeSessao.ts`.
 */
sessionsRouter.get('/', async (req, res) => {
  res.json(aliviarListagem(await sessionsRepo.list(req.userId)))
})

/**
 * A CAPA, servida como imagem de verdade — com cache, que data-URI não tem.
 * `immutable` é seguro porque trocar a capa reescreve o `meta` e o card volta a apontar para a
 * mesma URL com conteúdo novo apenas após um reload; o ganho de não rebaixar 1 MB por navegação
 * supera com folga o custo dessa janela.
 */
sessionsRouter.get('/:id/capa', async (req, res) => {
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  try {
    const linha = await sessionsRepo.get(req.userId, p.id)
    if (!linha) return res.status(404).json({ error: 'sessão não encontrada' })
    let meta: Record<string, unknown> = {}
    try {
      meta = linha.meta ? (JSON.parse(linha.meta) as Record<string, unknown>) : {}
    } catch {
      meta = {}
    }
    const capa = lerCapaEmbutida(meta.imageUrl)
    if (!capa) return res.status(404).json({ error: 'esta sessão não tem capa embutida' })
    res.setHeader('Content-Type', capa.mime)
    res.setHeader('Cache-Control', 'private, max-age=86400')
    /* Bytes de imagem com o Content-Type de uma lista FECHADA (sem svg+xml, ver
       `SUBTIPOS_DE_CAPA_ACEITOS`): não há HTML a escapar, e o `render()` que a regra sugere não se
       aplica a binário. */
    // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
    return res.send(capa.bytes)
  } catch (err) {
    return res.status(500).json({
      error: erroDeRota(err, {
        status: 500,
        event: 'session_cover_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  }
})

// Auditoria de idioma — todas as falas de uma vez. Registrado ANTES de `/:id` (que casa um único
// segmento) para não ser capturado por ele; ainda assim `/utterances/all` tem dois segmentos e não
// colidiria. Espelha `GET /api/vocab`.
sessionsRouter.get('/utterances/all', async (req, res) => {
  res.json(await utterancesRepo.listAll(req.userId))
})

// Reetiquetagem de idioma das falas (Auditoria). Recebe SÓ o que o usuário confirmou; o servidor não
// classifica nem deduz. Espelho de `POST /api/vocab/relabel`.
sessionsRouter.post('/utterances/relabel', async (req, res) => {
  // P2-1: array sem teto virava um UPDATE por item num laço.
  const payload = parseOr400(relabelUtterancesSchema, req.body, res)
  if (!payload) return
  try {
    res.json({ changed: await utterancesRepo.relabel(req.userId, payload.items) })
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, {
        status: 400,
        event: 'sessions_route_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  }
})

sessionsRouter.get('/:id', async (req, res) => {
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  const result = await sessionsRepo.getWithUtterances(req.userId, p.id)
  if (!result) {
    res.status(404).json({ error: 'sessão não encontrada' })
    return
  }
  /* A CAPA `data:` INTEIRA NÃO VIAJA (auditoria de 2026-09-07, achado A62). A listagem já
     substituía a imagem embutida por uma URL servida, e esta rota não: abrir UMA sessão baixava
     de novo a capa em base64 dentro do JSON, e os PATCH devolviam o mesmo peso a cada edição de
     título. `aliviarMeta` troca por `/api/sessions/:id/capa`, que o navegador cacheia. */
  res.json({ ...result, session: { ...result.session, meta: aliviarMeta(result.session.meta, p.id) } })
})

sessionsRouter.post('/', async (req, res) => {
  const payload = parseOr400(createSessionSchema, req.body, res)
  if (!payload) return
  try {
    const { utterances = [], ...session } = payload
    // Com `origemLocalId` a criação é idempotente: reenviar devolve 200 com `jaExistia: true`.
    const { session: created, jaExistia } = await sessionsRepo.criarOuReusar(req.userId, session, utterances)
    res.json(jaExistia ? { ...created, jaExistia: true } : created)
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, {
        status: 400,
        event: 'sessions_route_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  }
})

/**
 * UPLOAD DO ÁUDIO GRAVADO DA SESSÃO — em streaming (fase 2 de prontidão, §2.3; ADR 0009).
 *
 * O cliente manda o Blob do MediaRecorder como corpo binário cru. Até 25/09 ele passava por
 * `express.raw({ limit: '120mb' })`: o corpo inteiro na memória, e o PUT do S3 o copiava de novo
 * para o sha256 do SigV4. Medido: 4 uploads simultâneos de 120 MB levaram o RSS de uma VM de 1 GB a
 * 1.011 MB. Agora a ordem é a que torna cada recusa barata:
 *
 *   1. vaga no semáforo de corpos grandes (`vagaDeCorpoGrande`, antes do handler) — 429;
 *   2. dono da sessão — 404; `Content-Length` acima do teto — 413; cota pelo `Content-Length` — 507;
 *      tudo isso SEM ler um byte do corpo;
 *   3. o corpo vai para um temporário em pedaços, contado (o `chunked` sem `Content-Length` é
 *      segurado aqui, com 413 no byte que passa do teto);
 *   4. o tipo sai dos magic bytes da cabeça guardada na recepção (F4-04);
 *   5. o temporário vira o objeto: `rename` no disco local, PUT em stream no S3.
 *
 * SEM DISCO (Worker; Fase 2, Task 7) os passos 3–5 viram um só: lida a cabeça (tipo, F4-04), o corpo
 * segue do request para o bucket em stream (`receberCorpo(...).paraStream()` + `gravarDeStream`,
 * multipart de 5 MiB), contado do mesmo jeito. O `chunked` reserva o TETO antes (o objeto já está no
 * bucket quando o tamanho real aparece) e devolve a diferença no fim. Na prática o Worker ainda tem o
 * limite de corpo da zona da Cloudflare (100 MB nos planos Free/Pro), abaixo dos 120 MB daqui.
 */
export const LIMITE_DO_AUDIO = 120 * 1024 * 1024

/**
 * Temporários da recepção DENTRO de `AUDIO_DIR`: no disco local, o arquivo recebido vira o objeto
 * final por `rename` (mesmo volume, sem cópia). O ponto no nome separa a pasta dos áudios, e nada
 * nela é referenciado por sessão — a reconciliação de cota soma só o que o `meta` aponta.
 */
const dirDeRecepcao = (): string => path.join(audioDir(), '.recebendo')

/** O que o `express.raw` aceitava. Outro tipo continua sendo "corpo vazio", como antes. */
function ehCorpoDeAudio(headers: Record<string, string | string[] | undefined>): boolean {
  const tipo = String(headers['content-type'] ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase()
  return tipo.startsWith('audio/') || tipo === 'application/octet-stream'
}

/**
 * 413 do áudio. O resto do corpo é descartado com prazo (`descartarRestoDoCorpo`): fechar na hora
 * faria o cliente receber RST em vez da explicação.
 */
function responderAudioGrandeDemais(req: Request, res: Response): void {
  descartarRestoDoCorpo(req)
  res
    .status(413)
    .json(envelopeDeErro(`o áudio passa do limite de ${LIMITE_DO_AUDIO / 1_048_576} MB`, 'corpo_grande_demais'))
}

sessionsRouter.post('/:id/audio', vagaDeCorpoGrande(), async (req, res) => {
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return

  /* A RESERVA DE COTA É DESFEITA EM QUALQUER SAÍDA QUE NÃO GRAVOU. `reservado` é o delta já
     contabilizado (negativo num reupload menor); `confirmado` vira true só depois do `setAudio`. */
  let reservado = 0
  let contabiliza = false
  let confirmado = false
  let temporario: string | null = null
  try {
    const session = await sessionsRepo.get(req.userId, p.id)
    if (!session) {
      descartarRestoDoCorpo(req)
      res.status(404).json({ error: 'sessão não encontrada' })
      return
    }
    if (!ehCorpoDeAudio(req.headers)) {
      descartarRestoDoCorpo(req)
      res.status(400).json({ error: 'corpo de áudio vazio' })
      return
    }
    const declarado = tamanhoDeclarado(req)
    if (declarado !== null && declarado > LIMITE_DO_AUDIO) {
      responderAudioGrandeDemais(req, res)
      return
    }
    if (declarado === 0) {
      res.status(400).json({ error: 'corpo de áudio vazio' })
      return
    }

    /*
     * F4-03: o teto de 120 MB é POR REQUISIÇÃO — 86 uploads no teto enchiam 10 GB, no mesmo volume
     * do banco. A cota é decidida ANTES de o arquivo tocar o disco e, com `Content-Length`, antes
     * de o corpo sequer ser lido. Reupload conta só o DELTA: o arquivo é sobrescrito, não somado.
     */
    const anterior = String(readMeta(session.meta).audioFile || '')
    const bytesAnteriores = anterior ? ((await armazenamentoDeMidia().tamanho(anterior)) ?? 0) : 0
    const reservar = async (bytes: number, antesDeDescartar?: () => void): Promise<boolean> => {
      const cota = await reservarArmazenamento(req.userId, bytes - bytesAnteriores)
      if (cota.ok) {
        // Sem teto (self-host) nada foi contabilizado, e o estorno do `finally` não pode inventar conta.
        contabiliza = Number.isFinite(cota.capBytes)
        reservado = contabiliza ? bytes - bytesAnteriores : 0
        return true
      }
      const r = corpoDeRecusa(cota)
      log('warn', { event: 'storage_quota_denied', route: req.path, status: r.status, requestId: req.requestId })
      antesDeDescartar?.()
      descartarRestoDoCorpo(req)
      res.status(r.status).json(r.body)
      return false
    }
    if (declarado !== null && !(await reservar(declarado))) return

    /** Depois que o objeto está no store: o antigo sai, a sessão aponta para o novo, e a resposta. */
    const concluir = async (file: string, contentType: string): Promise<void> => {
      /**
       * O ARQUIVO ANTIGO QUE NAO SAIU E DITO, nao engolido (auditoria de 2026-09-07, achado A29).
       *
       * O `catch` vazio dizia "orfao; a reconciliacao corrige" — e a reconciliacao de fato
       * corrige a COTA. O que ela nao faz e avisar: o upload respondia `{ok:true}` e o byte
       * continuava no disco, ocupando espaco que a pessoa acha que liberou. O upload nao falha
       * por causa disso (o audio novo esta gravado e e o que importa), mas a resposta conta.
       */
      let orfaoNaoRemovido: string | null = null
      if (anterior && anterior !== file) {
        try {
          await armazenamentoDeMidia().remover(anterior)
        } catch (err) {
          orfaoNaoRemovido = String((err as Error)?.message ?? err).slice(0, 160)
          log('warn', { event: 'audio_anterior_nao_removido', route: req.path, error: orfaoNaoRemovido })
        }
      }
      await sessionsRepo.setAudio(req.userId, p.id, file, contentType)
      confirmado = true
      res.json({
        ok: true,
        audioUrl: `/api/sessions/${p.id}/audio`,
        ...(orfaoNaoRemovido
          ? { aviso: 'o áudio anterior não pôde ser removido e ainda ocupa espaço', code: 'orfao_nao_removido' }
          : {}),
      })
    }

    if (!temDisco()) {
      /* Toda saída deste ramo SOLTA o leitor do corpo (`largar`) antes do descarte: os ouvintes dele pausam
         o request a cada pedaço, e com eles registrados o `descartarRestoDoCorpo` travava até o prazo. */
      let corpo: Awaited<ReturnType<ReturnType<typeof receberCorpo>['paraStream']>> | undefined
      try {
        corpo = await receberCorpo(req, { limite: LIMITE_DO_AUDIO }).paraStream()
        if (!corpo.cabeca.length) {
          res.status(400).json({ error: 'corpo de áudio vazio' })
          return
        }
        const detectado = detectarAudio(corpo.cabeca)
        if (!detectado) {
          log('warn', { event: 'audio_upload_tipo_invalido', route: req.path, status: 400, requestId: req.requestId })
          corpo.largar()
          descartarRestoDoCorpo(req)
          res.status(400).json({
            error: `o conteúdo enviado não é um áudio reconhecido (${FORMATOS_DE_AUDIO_ACEITOS})`,
            code: 'audio_content_invalid',
          })
          return
        }
        const file = `${p.id}.${detectado.ext}`
        // `chunked`: o objeto estará no bucket antes de o tamanho existir — reserva o teto e acerta no fim.
        const reservadoPara = declarado ?? LIMITE_DO_AUDIO
        // Na recusa, `reservar` descarta o resto: o leitor é solto antes, senão ele pausaria o descarte.
        const solto = corpo
        if (declarado === null && !(await reservar(reservadoPara, () => solto.largar()))) return
        await armazenamentoDeMidia().gravarDeStream(file, corpo.fluxo, detectado.mime, declarado ?? undefined)
        const bytes = corpo.recebidos()
        if (contabiliza && bytes !== reservadoPara) {
          await ajustarArmazenamento(req.userId, bytes - reservadoPara)
          reservado += bytes - reservadoPara
        }
        await concluir(file, detectado.mime)
      } catch (err) {
        if (err instanceof CorpoGrandeDemais) {
          log('warn', { event: 'audio_upload_grande_demais', route: req.path, status: 413, requestId: req.requestId })
          responderAudioGrandeDemais(req, res)
          return
        }
        if (err instanceof CorpoInterrompido) {
          log('info', { event: 'audio_upload_interrompido', route: req.path, requestId: req.requestId })
          return
        }
        // O bucket (ou o teto) falhou com o corpo ainda chegando: descarta o resto para a resposta chegar.
        corpo?.largar()
        descartarRestoDoCorpo(req)
        throw err
      } finally {
        corpo?.largar()
      }
      return
    }

    await mkdir(dirDeRecepcao(), { recursive: true })
    temporario = path.join(dirDeRecepcao(), `${p.id}.${randomUUID()}.parcial`)
    let recebido: Awaited<ReturnType<typeof receberCorpoEmArquivo>>
    try {
      recebido = await receberCorpoEmArquivo(fonteDoCorpo(req), temporario, LIMITE_DO_AUDIO)
    } catch (err) {
      if (err instanceof CorpoGrandeDemais) {
        log('warn', { event: 'audio_upload_grande_demais', route: req.path, status: 413, requestId: req.requestId })
        responderAudioGrandeDemais(req, res)
        return
      }
      if (err instanceof CorpoInterrompido) {
        // Não há a quem responder: o cliente foi embora. O `finally` limpa reserva e temporário.
        log('info', { event: 'audio_upload_interrompido', route: req.path, requestId: req.requestId })
        return
      }
      throw err
    }
    if (!recebido.bytes) {
      res.status(400).json({ error: 'corpo de áudio vazio' })
      return
    }

    /*
     * F4-04: o tipo sai dos MAGIC BYTES, não do `Content-Type` (que o cliente escolhe). O que é
     * gravado em `sessions.meta` — e devolvido no GET — é o tipo DETECTADO; um ZIP anunciado como
     * `audio/webm` não chega ao armazenamento nem volta como áudio.
     */
    const detectado = detectarAudio(recebido.cabeca)
    if (!detectado) {
      log('warn', { event: 'audio_upload_tipo_invalido', route: req.path, status: 400, requestId: req.requestId })
      res.status(400).json({
        error: `o conteúdo enviado não é um áudio reconhecido (${FORMATOS_DE_AUDIO_ACEITOS})`,
        code: 'audio_content_invalid',
      })
      return
    }
    const contentType = detectado.mime
    const file = `${p.id}.${detectado.ext}`

    if (declarado === null) {
      // `chunked`: o tamanho só existe agora. A recusa custa o disco temporário, nunca a memória.
      if (!(await reservar(recebido.bytes))) return
    } else if (contabiliza && recebido.bytes !== declarado) {
      // O parser HTTP garante `Content-Length`; isto é defesa para quem chama o handler direto.
      await ajustarArmazenamento(req.userId, recebido.bytes - declarado)
      reservado += recebido.bytes - declarado
    }

    await armazenamentoDeMidia().gravarDeArquivo(file, temporario, contentType)
    await concluir(file, contentType)
  } catch (err) {
    // Teto mensal de operações do R2 (`server/lib/tetoDoR2.ts`): o serviço, não o pedido, está no limite.
    const teto = respostaDoTetoDoR2(err)
    if (teto) {
      res.status(teto.status).json(teto.body)
      return
    }
    res.status(500).json({
      error: erroDeRota(err, {
        status: 500,
        event: 'sessions_route_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  } finally {
    // Reserva sem arquivo é cota perdida; delta negativo (reupload menor) é devolvido ao contrário.
    if (!confirmado && reservado !== 0) await ajustarArmazenamento(req.userId, -reservado)
    // No disco local o temporário já virou o objeto (`rename`) e isto não acha nada; no S3 ele sai aqui.
    if (temporario) await rm(temporario, { force: true }).catch(() => {})
  }
})

/**
 * Serve o áudio gravado com suporte a Range (é o que faz o seek do `<audio>` funcionar — D1).
 *
 * A faixa é decidida AQUI (limites, 416, `Content-Range`) e só o transporte vai para o seam:
 * filesystem abre o arquivo já posicionado, S3 repassa o `Range` ao objeto. Os dois devolvem um
 * `Readable`, então a rota é a mesma nos dois back-ends.
 */
sessionsRouter.get('/:id/audio', async (req, res) => {
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  const session = await sessionsRepo.get(req.userId, p.id)
  if (!session) {
    res.status(404).end()
    return
  }
  const meta = readMeta(session.meta)
  if (!meta.audioFile) {
    res.status(404).json({ error: 'sessão sem áudio' })
    return
  }
  const nome = String(meta.audioFile)
  try {
    resolveInAudioDir(nome)
  } catch {
    res.status(400).json({ error: 'caminho de áudio inválido' })
    return
  }
  let size: number | null
  try {
    size = await armazenamentoDeMidia().tamanho(nome)
  } catch (err) {
    const teto = respostaDoTetoDoR2(err)
    if (!teto) throw err
    res.status(teto.status).json(teto.body)
    return
  }
  if (size === null) {
    res.status(404).json({ error: 'arquivo ausente' })
    return
  }
  const type = String(meta.audioType || 'audio/webm')
  const range = req.headers.range

  let start = 0
  let end = size - 1
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (m && !m[1] && m[2]) {
      // `bytes=-N`: os N últimos bytes (antes era lido como 0-N).
      start = Math.max(0, size - parseInt(m[2], 10))
    } else {
      start = m && m[1] ? parseInt(m[1], 10) : 0
      end = m && m[2] ? parseInt(m[2], 10) : size - 1
    }
    if (!m || (!m[1] && !m[2]) || start >= size || end >= size || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${size}`)
      res.end()
      return
    }
    res.status(206)
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
  }
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Content-Length', end - start + 1)
  res.setHeader('Content-Type', type)

  try {
    ;(await armazenamentoDeMidia().lerFaixa(nome, start, end)).pipe(res)
  } catch (err) {
    const teto = respostaDoTetoDoR2(err)
    if (teto && !res.headersSent) {
      // Os cabeçalhos do ÁUDIO já estavam postos (tipo, faixa, tamanho): o JSON de erro não os herda.
      for (const k of ['Content-Type', 'Content-Range', 'Content-Length', 'Accept-Ranges']) res.removeHeader(k)
      res.status(teto.status).json(teto.body)
      return
    }
    log('error', {
      event: 'audio_leitura_falhou',
      route: req.path,
      status: 500,
      error: String((err as Error)?.message || err).slice(0, 120),
      requestId: req.requestId,
    })
    if (!res.headersSent) res.status(500).json({ error: 'falha ao ler o áudio' })
    else res.end()
  }
})

// Atualiza campos escalares da sessão (renomear, ajustar duração/contagem).
sessionsRouter.patch('/:id', async (req, res) => {
  /* PARAMETRO VALIDADO como em toda rota que le `:id` — era leitura crua de `req.params`
     (auditoria de 2026-09-07, achado A28). */
  const alvo = parseOr400(idParamSchema, req.params, res)
  if (!alvo) return
  // P2-1: `kind`/`status` sem teto e números negativos passavam direto para o banco.
  const b = parseOr400(patchSessionSchema, req.body, res)
  if (!b) return
  try {
    const patch: Record<string, unknown> = {}
    if (typeof b.title === 'string') patch.title = b.title.trim().slice(0, 200)
    if (typeof b.kind === 'string') patch.kind = b.kind
    if (typeof b.status === 'string') patch.status = b.status
    if (typeof b.durationMs === 'number') patch.durationMs = b.durationMs
    if (typeof b.wordCount === 'number') patch.wordCount = b.wordCount
    const updated = await sessionsRepo.update(req.userId, alvo.id, patch)
    if (!updated) {
      res.status(404).json({ error: 'sessão não encontrada' })
      return
    }
    // Mesma razão do GET: a capa embutida não volta inteira a cada edição (achado A62).
    res.json({ ...updated, meta: aliviarMeta(updated.meta, alvo.id) })
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, {
        status: 400,
        event: 'sessions_route_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  }
})

// Substitui TODAS as falas da sessão (fluxo "retomar captura"). Recalcula `wordCount`.
sessionsRouter.put('/:id/utterances', async (req, res) => {
  /* PARAMETRO VALIDADO como em toda rota que le `:id` — era leitura crua de `req.params`
     (auditoria de 2026-09-07, achado A28). */
  const alvo = parseOr400(idParamSchema, req.params, res)
  if (!alvo) return
  // Aceita tanto `{ utterances: [...] }` (contrato do cliente) quanto um array cru (legado).
  const normalized = Array.isArray(req.body) ? { utterances: req.body } : req.body
  const payload = parseOr400(replaceUtterancesSchema, normalized, res)
  if (!payload) return
  try {
    const updated = await sessionsRepo.replaceUtterances(req.userId, alvo.id, payload.utterances)
    if (!updated) {
      res.status(404).json({ error: 'sessão não encontrada' })
      return
    }
    // Mesma razão do GET: a capa embutida não volta inteira a cada edição (achado A62).
    res.json({ ...updated, meta: aliviarMeta(updated.meta, alvo.id) })
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, {
        status: 400,
        event: 'sessions_route_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  }
})

/**
 * Acrescenta um LOTE de falas à sessão (a captura longa salva em pedaços — ver
 * `appendUtterancesSchema`). Reenviar o mesmo lote substitui a mesma faixa de `idx`.
 */
sessionsRouter.post('/:id/utterances', async (req, res) => {
  const alvo = parseOr400(idParamSchema, req.params, res)
  if (!alvo) return
  const payload = parseOr400(appendUtterancesSchema, req.body, res)
  if (!payload) return
  try {
    const updated = await sessionsRepo.appendUtterances(req.userId, alvo.id, payload.utterances)
    if (!updated) {
      res.status(404).json({ error: 'sessão não encontrada' })
      return
    }
    res.json({ ...updated, meta: aliviarMeta(updated.meta, alvo.id) })
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, {
        status: 400,
        event: 'sessions_route_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  }
})

// Edição pontual de uma fala: corrigir o que o STT ouviu errado ou a tradução.
sessionsRouter.patch('/utterances/:uid', async (req, res) => {
  // P2-1: o POST limitava a 10.000/120 via `utteranceSchema`; o PATCH não tinha teto algum.
  const b = parseOr400(patchUtteranceSchema, req.body, res)
  if (!b) return
  /* Fase 4: o `:uid` era lido cru — era o corpo que tinha schema, e o identificador que ia direto
     ao repositório. `idParamSchema` é o mesmo das rotas vizinhas; só o nome do parâmetro muda,
     então o valor é renomeado aqui em vez de duplicar o schema por causa de uma letra. */
  const p = parseOr400(idParamSchema, { id: req.params.uid }, res)
  if (!p) return
  try {
    const patch: Record<string, string> = {}
    for (const k of ['sourceText', 'translatedText', 'speakerName'] as const) {
      if (typeof b[k] === 'string') patch[k] = b[k] as string
    }
    if (!Object.keys(patch).length) {
      res.status(400).json({ error: 'nada para atualizar' })
      return
    }
    const updated = await utterancesRepo.update(req.userId, p.id, patch)
    if (!updated) {
      res.status(404).json({ error: 'fala não encontrada' })
      return
    }
    res.json(updated)
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, {
        status: 400,
        event: 'sessions_route_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  }
})

// Mescla campos no `meta` da sessão (pin/capa da Biblioteca). Só aceita chaves conhecidas.
// `imageUrl: null` ou string vazia limpa a capa; `pinned` vira booleano.
sessionsRouter.patch('/:id/meta', async (req, res) => {
  /* PARAMETRO VALIDADO como em toda rota que le `:id` — era leitura crua de `req.params`
     (auditoria de 2026-09-07, achado A28). */
  const alvo = parseOr400(idParamSchema, req.params, res)
  if (!alvo) return
  // P2-N5 / resto do P2-1: era `req.body` cru. `isSafeImageUrl` aceitava `data:image/` de
  // qualquer tamanho, então até ~5mb de base64 iam para a coluna `meta` de cada sessão.
  const body = parseOr400(patchMetaSchema, req.body, res)
  if (!body) return
  try {
    const patch: Record<string, unknown> = {}
    if (body.pinned !== undefined) patch.pinned = !!body.pinned
    if (body.imageUrl !== undefined) {
      const raw = body.imageUrl ? String(body.imageUrl) : null
      // S-13: rejeita esquema não permitido em vez de gravar uma URL de saída arbitrária.
      if (raw && !isSafeImageUrl(raw)) {
        res.status(400).json({ error: 'imageUrl inválida — só https: ou data:image/' })
        return
      }
      patch.imageUrl = raw
    }
    if (body.scenario !== undefined) patch.scenario = body.scenario
    const updated = await sessionsRepo.patchMeta(req.userId, alvo.id, patch)
    if (!updated) {
      res.status(404).json({ error: 'sessão não encontrada' })
      return
    }
    // Mesma razão do GET: a capa embutida não volta inteira a cada edição (achado A62).
    res.json({ ...updated, meta: aliviarMeta(updated.meta, alvo.id) })
  } catch (err) {
    res.status(400).json({
      error: erroDeRota(err, {
        status: 400,
        event: 'sessions_route_error',
        route: req.path,
        requestId: req.requestId,
      }),
    })
  }
})

/**
 * Soft delete da sessão + remoção do arquivo de áudio real.
 *
 * P1-9: havia duplo swallow (`.catch(() => {})` E `catch {}`) e a resposta era `{ok:true}`
 * de qualquer jeito — o arquivo ficava órfão no disco enquanto o usuário via "apagado". Para
 * um pedido de exclusão (LGPD/GDPR), confirmar o que não aconteceu é o pior dos mundos.
 *
 * A linha SEMPRE sai (é o dado principal, e o usuário pediu); o que muda é que a falha do
 * arquivo passa a ser REPORTADA, para o cliente poder repetir e o operador investigar.
 */
sessionsRouter.delete('/:id', async (req, res) => {
  const p = parseOr400(idParamSchema, req.params, res)
  if (!p) return
  // Apaga o áudio ANTES do soft delete (depois o `get` filtra por deletedAt e some).
  const session = await sessionsRepo.get(req.userId, p.id)
  let audioErro: string | null = null
  if (session) {
    const meta = readMeta(session.meta)
    if (meta.audioFile) {
      try {
        // O store já ignora "objeto não existe" — chegar ao catch é falha real
        // (permissão, lock do antivírus/OneDrive) ou caminho inválido.
        const nome = String(meta.audioFile)
        // Apagar não passa pelo teto do R2 (`semTeto`): o HEAD que mede a cota a devolver também não.
        const store = semTeto(armazenamentoDeMidia())
        const bytes = (await store.tamanho(nome)) ?? 0
        await store.remover(nome)
        await liberarArmazenamento(req.userId, bytes) // F4-03: só libera cota se o arquivo saiu
      } catch (err) {
        audioErro = String((err as Error)?.message || err).slice(0, 160)
      }
    }
  }
  /* Os clipes de áudio da CONTA dos cartões nascidos desta sessão saem com ela (openspec `cartao-com-audio-do-trecho` 3.2): é a voz
     que a pessoa pediu para apagar. Sem clipe na conta (o padrão), a consulta volta vazia e nada acontece. */
  if (session) {
    try {
      const falhas = await apagarClipesDaSessao(armazenamentoDeMidia(), req.userId, p.id)
      if (falhas) audioErro ??= `${falhas} clipe(s) de cartão não puderam ser apagados`
    } catch (err) {
      audioErro ??= String((err as Error)?.message || err).slice(0, 160)
    }
  }
  await sessionsRepo.remove(req.userId, p.id)
  if (audioErro) {
    res.status(500).json({ ok: false, error: `sessão removida, mas o áudio não pôde ser apagado: ${audioErro}` })
    return
  }
  res.json({ ok: true })
})

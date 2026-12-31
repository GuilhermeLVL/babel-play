/**
 * O FUNIL da camada de dados do cliente — a FOLHA por onde tudo sai (ou não sai) para a rede.
 *
 * ─── POR QUE ISTO É UM ARQUIVO SEPARADO DE `api.ts` ───
 *
 * 1) O CICLO. `api.ts` é a fachada: ele reexporta `./rotas/<domínio>.ts`. Enquanto o `apiFetch`
 *    morava lá, cada módulo de rota tinha de importá-lo DE VOLTA de `api.ts` — dez ciclos de
 *    importação (`api.ts → rotas/x.ts → api.ts`), e `npm run morto:ciclos` (madge) é portão de CI.
 *    Um ciclo só se quebra tirando o alvo do importe-de-volta do módulo que reexporta. Por isso o
 *    funil é uma FOLHA: `funil.ts` não importa nenhum `rotas/*`, e ninguém o reexporta de volta
 *    para dentro dele. Os `rotas/*` importam daqui; `api.ts` reexporta daqui e dos `rotas/*`.
 *
 * 2) A REGRA QUE CITA O CAMINHO. `audit/rules/ast-grep/fetch-fora-do-funil.yml` proíbe
 *    `fetch('/api/…')` em todo o `src/` e libera UM caminho literal — este arquivo, porque é onde
 *    a única chamada real de `fetch` vive. Mover o `fetch` daqui sem mexer no `ignores` da regra
 *    a transformaria numa regra que nunca dispara, que é pior do que não ter regra: o CI segue
 *    verde e ninguém sabe que a guarda caiu. Se a chamada mudar de arquivo, mude o `ignores`
 *    (e a `message`) no mesmo commit.
 *
 * O que fica aqui é só isso: `apiFetch` (o único ponto que decide entre a rede e o servidor em
 * memória do modo sem conta) e `lerErro` (o envelope de erro do servidor, deste lado).
 */
import { authHeaders } from '../lib/authHeaders'
import { ehRotaDeNuvemDoConvidado, garantirSessaoDeConvidado, nuvemDoConvidadoLigada, ofertaPelaResposta } from '../lib/convidado'
import { edicaoEstatica } from '../lib/edicaoEstatica'
import { aguardarIdentidade } from '../lib/identidade'
import { aguardarProtecao, rotaLiberadaNaRestricao } from '../lib/protecaoDoMenor'
import { cabecalhoDaSessaoDeCaptura } from '../lib/sessaoDeCaptura'
import { authRequired,supabase } from '../lib/supabase'
import { CABECALHO_DA_VERSAO, conferirVersaoDoServidor } from '../lib/versao'
import { avisarEscrita, leiturasDaTela, lerLembrando } from './memoriaDeLeituras'

/**
 * O SERVIDOR EM MEMÓRIA SOB DEMANDA (auditoria de performance do frontend, 26/09/2026).
 *
 * Ele só responde a quem está SEM conta, na edição estática ou numa conta de menor à espera do
 * responsável — e morava no chunk de entrada de TODO mundo: os handlers de `efemero/rotas/*`, o
 * `idb` e o que eles puxam do núcleo (FSRS, economia, métricas). Medido com
 * `scripts/perf/telas/composicao-bundle.mjs`. Agora o chunk chega pelo `import()` na primeira
 * chamada que precisa dele; `apiFetch` já era assíncrono, então quem chama não percebe. A promessa
 * é guardada: o módulo é pedido uma vez só.
 */
type ServidorEfemero = typeof import('./efemero/servidor')['servidorEfemero']
let servidorEmVoo: Promise<ServidorEfemero> | null = null
function carregarServidorEfemero(): Promise<ServidorEfemero> {
  servidorEmVoo ??= import('./efemero/servidor').then((m) => m.servidorEfemero)
  // Falha de rede ao baixar o chunk não pode envenenar as próximas chamadas.
  servidorEmVoo.catch(() => {
    servidorEmVoo = null
  })
  return servidorEmVoo
}
async function servidorEfemero(input: string, init: RequestInit): Promise<Response> {
  return (await carregarServidorEfemero())(input, init)
}

/**
 * SEM CASCATA PARA QUEM VAI USÁ-LO. Esperar a primeira chamada para pedir o chunk custava uma ida à
 * rede depois de o React montar (medido: +300 ms de LCP na Início da edição estática, CPU 4×). Quem
 * PROVAVELMENTE vai precisar dele começa a baixar já na carga deste módulo: a edição estática
 * (sempre; lá ele também vem como `modulepreload`, `scripts/vite/preCarregarEfemero.ts`) e o modo
 * público sem sessão do Supabase guardada (`sb-*-auth-token`), que é o visitante sem conta. Self-host
 * e quem tem sessão não baixam nada. Pura, para o teste.
 */
export function deveAdiantarServidorEfemero(p: { estatica: boolean; authRequired: boolean; chaves: string[] }): boolean {
  if (p.estatica) return true
  if (!p.authRequired) return false
  return !p.chaves.some((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
}
if (typeof window !== 'undefined') {
  let chaves: string[] = []
  try {
    chaves = Object.keys(window.localStorage)
  } catch {
    /* sem storage: sem sessão guardada */
  }
  if (deveAdiantarServidorEfemero({ estatica: edicaoEstatica(), authRequired, chaves }))
    void carregarServidorEfemero().catch(() => {})
}

// ───────────────────────────── fetch com teto de tempo (A-05) ─────────────────────────────
// Toda a camada de dados usava `fetch` SEM timeout: uma resposta que nunca chega deixava a UI presa
// em "carregando…" para sempre, sem caminho de recuperação a não ser recarregar. `apiFetch` injeta um
// AbortSignal.timeout; rotas longas (import/upload) passam `timeoutMs` maior no próprio init.
const DEFAULT_TIMEOUT_MS = 30_000
/** yt-dlp (300s no servidor), anki até 200MB, uploads grandes — teto folgado para não cortar import. */
export const IMPORT_TIMEOUT_MS = 600_000
type ApiInit = RequestInit & { timeoutMs?: number }

/**
 * O SINAL DE QUEM SAIU DA TELA, SEM PERDER O TETO DE TEMPO. `apiFetch` só põe o teto quando quem chama
 * não traz sinal: o pedido que passa o próprio `AbortController` (para cancelar ao desmontar) ficaria
 * sem prazo. Este junta os dois: aborta quando a tela sai OU quando o prazo estoura, o que vier primeiro.
 * Onde `AbortSignal.any` não existe (navegador antigo), faz o mesmo à mão.
 */
export function comTeto(signal: AbortSignal, timeoutMs = DEFAULT_TIMEOUT_MS): AbortSignal {
  const prazo = AbortSignal.timeout(timeoutMs)
  const juntar = (AbortSignal as unknown as { any?: (sinais: AbortSignal[]) => AbortSignal }).any
  if (typeof juntar === 'function') return juntar.call(AbortSignal, [signal, prazo])
  const os2 = new AbortController()
  const abortar = (de: AbortSignal) => () => os2.abort(de.reason)
  for (const s of [signal, prazo]) {
    if (s.aborted) os2.abort(s.reason)
    else s.addEventListener('abort', abortar(s), { once: true })
  }
  return os2.signal
}

/**
 * QUANTAS ESCRITAS JÁ SAÍRAM POR AQUI (fix/rotas-caras). Sobe no INÍCIO de toda chamada que não
 * seja GET/HEAD.
 *
 * Serve a quem compartilha uma leitura em voo entre várias telas (`fetchDeck`, `fetchSettings`):
 * uma leitura que começou ANTES de uma escrita pode não enxergá-la, então quem pede depois da
 * escrita não pode pegar carona nela. Comparar a geração no começo das duas é o que separa "a
 * mesma pergunta, ao mesmo tempo" de "a pergunta de novo, depois de mudar a resposta".
 */
let escritas = 0
export function geracaoDeEscritas(): number {
  return escritas
}

/**
 * HÁ SESSÃO PARA LEVAR À REDE? (fix/cliente-sem-sessao, 13/11/2026). No modo público o servidor
 * exige `Authorization` em toda `/api` que não seja pública, e cada 401 soma um ponto no limitador
 * de falhas de autenticação do IP (30 por 15 minutos). Uma chamada sem token é um 401 certo: quem
 * não tem token é respondido como sem conta. No self-host o servidor não exige token. Pura, para o teste.
 */
export function temSessao(p: { authRequired: boolean; token: string | null }): boolean {
  return !p.authRequired || !!p.token
}

/** O que o modo sem conta responde: o servidor em memória, e a oferta de conta quando a ação pede. */
async function comoSemConta(input: string, init: RequestInit): Promise<Response> {
  const local = await servidorEfemero(input, init)
  void ofertaPelaResposta(local, input)
  return local
}

/**
 * UM 401 TRATADO UMA VEZ SÓ. O arranque dispara uma dúzia de chamadas quase juntas; com uma sessão
 * que o servidor recusa (token revogado, conta apagada, sessão velha no aparelho), cada uma fazia o
 * seu refresh e o seu `signOut`, e as que saíam depois iam sem token: medido, 13 respostas 401 por
 * abertura, e na terceira abertura o IP inteiro levava 429. Agora o primeiro 401 abre UMA renovação,
 * quem recebe 401 junto espera a mesma, e quem começa enquanto ela corre espera o desfecho: sessão
 * nova segue para a rede; sessão encerrada cai no `temSessao` e vira sem conta.
 */
let renovacaoEmVoo: Promise<boolean> | null = null
let saidaEmVoo: Promise<void> | null = null

/** Só este aparelho (`scope: 'local'`): um 401 transitório não derruba os outros. */
function sairUmaVez(sb: NonNullable<typeof supabase>): Promise<void> {
  saidaEmVoo ??= sb.auth
    .signOut({ scope: 'local' })
    .then(() => {})
    .finally(() => {
      saidaEmVoo = null
    })
  return saidaEmVoo
}

/** Renova a sessão (uma vez para todas as chamadas que receberam 401 juntas). `true`: há token novo. */
function renovarUmaVez(sb: NonNullable<typeof supabase>): Promise<boolean> {
  renovacaoEmVoo ??= (async () => {
    // Outra chamada já encerrou a sessão: nada a renovar, e nenhum refresh à toa.
    if (!(await authHeaders()).Authorization) return false
    const { data } = await sb.auth.refreshSession()
    if (data?.session) return true
    await sairUmaVez(sb)
    return false
  })().finally(() => {
    renovacaoEmVoo = null
  })
  return renovacaoEmVoo
}

export async function apiFetch(input: string, init?: ApiInit): Promise<Response> {
  const metodo = (init?.method ?? 'GET').toUpperCase()
  if (metodo === 'GET') {
    /* A mesma leitura de há pouco, sem escrita no meio, responde na hora (`memoriaDeLeituras.ts`). O pedido compartilhado não
       leva o sinal de quem chamou: a tela que sai não derruba a leitura de quem pegou carona. */
    const { signal: _sinal, headers: _cabecalhos, ...resto } = init ?? {}
    return lerLembrando(input, init ?? {}, () => irAoServidor(input, resto)) ?? irAoServidor(input, init)
  }
  if (metodo === 'HEAD') return irAoServidor(input, init)
  avisarEscrita(input)
  try {
    return await irAoServidor(input, init)
  } finally {
    /* De novo no fim: uma leitura que correu junto com a escrita pode não a ter visto. */
    avisarEscrita(input)
  }
}

/** O ponteiro chegou perto de um destino do menu: os dados dele saem na frente do clique. Nunca falha para quem chama. Termina
    quando todos chegaram (`TelaMontada` espera por isso para soltar o que não é da tela). */
export async function adiantarDados(tela: string): Promise<void> {
  /* Antes de a identidade ser conhecida nada é lembrado, e a tela pediria tudo de novo. */
  await aguardarIdentidade()
  await Promise.allSettled(leiturasDaTela(tela).map((url) => apiFetch(url)))
}

async function irAoServidor(input: string, init?: ApiInit): Promise<Response> {
  const { timeoutMs, ...rest } = init ?? {}
  const metodo = (rest.method ?? 'GET').toUpperCase()
  if (metodo !== 'GET' && metodo !== 'HEAD') escritas++
  /* EDIÇÃO ESTÁTICA (Cloudflare Pages, sem servidor): não há para onde ir. Tudo é o servidor em
     memória — sem esperar identidade, sem convidado de nuvem, sem oferta (`lib/edicaoEstatica`). */
  if (edicaoEstatica()) return servidorEfemero(input, rest)
  // Sem conta, NADA sai para a rede: o servidor em memória responde (ver data/efemero). Este é o
  // único ponto de corte — toda a camada de dados passa por aqui.
  const identidade = await aguardarIdentidade()
  /* MODO CONVIDADO (Fase 7): sem conta, a IA de nuvem só sai para a rede com as flags
     `modo_convidado` + `nuvem_convidado` ligadas — e aí com a sessão ANÔNIMA do Supabase, criada
     aqui mesmo, no primeiro uso (`lib/convidado`). Todo o resto continua no servidor em memória. */
  const nuvemDoConvidado =
    identidade === 'anonimo' &&
    ehRotaDeNuvemDoConvidado(input, rest.method) &&
    nuvemDoConvidadoLigada() &&
    (await garantirSessaoDeConvidado())
  if (identidade === 'anonimo' && !nuvemDoConvidado) return comoSemConta(input, rest)
  /* CONTA DE MENOR SEM O RESPONSÁVEL (Fase 4 — ECA Digital art. 24): até o vínculo ser aceito, os
     dados ficam no aparelho, pelo MESMO servidor em memória do modo sem conta. A conta, o convite e
     a cobrança seguem para a rede. O servidor também recusa (403 `responsavel_pendente`) — aqui é a
     experiência, lá é a garantia. */
  if (identidade === 'conta' && !rotaLiberadaNaRestricao(input)) {
    const protecao = await aguardarProtecao()
    if (protecao?.restrita) return servidorEfemero(input, rest)
  }
  /* Outra chamada está tratando um 401 (refresh ou saída): espera o desfecho antes de mandar o mesmo
     token que o servidor acabou de recusar. */
  if (renovacaoEmVoo || saidaEmVoo) await Promise.allSettled([renovacaoEmVoo, saidaEmVoo])
  // Marco 1: injeta o Authorization quando há sessão (no-op no uso local sem login).
  let auth = await authHeaders()
  /* SEM TOKEN, SEM REDE. A identidade foi lida no começo da chamada; até aqui a sessão pode ter
     acabado (o refresh falhou e o `signOut` local rodou) ou nunca ter existido (chamada antes de o
     App armar a identidade). Mandar sem token era um 401 certo, e cada um conta como falha de
     autenticação no limitador do IP: responde como sem conta. O convidado com nuvem tem token. */
  if (!temSessao({ authRequired, token: auth.Authorization ?? null })) return comoSemConta(input, rest)
  const signal = rest.signal ?? AbortSignal.timeout(timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const send = (): Promise<Response> =>
    // A sessão de captura agrupa as chamadas de IA de uma aula no Langfuse (ver `lib/sessaoDeCaptura`).
    fetch(input, { ...rest, headers: { ...auth, ...cabecalhoDaSessaoDeCaptura(input), ...(rest.headers ?? {}) }, signal })
  let res = await send()
  // Sessão expirada (modo público): 1 refresh + retry; persistindo, encerra a sessão (→ sem conta).
  if (res.status === 401 && authRequired && supabase) {
    const sb = supabase
    if (await renovarUmaVez(sb)) {
      auth = await authHeaders()
      res = await send()
      if (res.status === 401) await sairUmaVez(sb)
    }
  }
  // P0-7b: o servidor diz a versão em toda resposta `/api`; diferente da do bundle, avisa (uma vez).
  conferirVersaoDoServidor(res.headers?.get?.(CABECALHO_DA_VERSAO) ?? null)
  // O convidado bateu num teto de nuvem (cota, limite por IP, exige conta): avisa a camada de ofertas.
  if (nuvemDoConvidado) void ofertaPelaResposta(res, input)
  return res
}

/**
 * O ENVELOPE DE ERRO DO SERVIDOR, do lado de cá (auditoria de 2026-09-07, achado A30).
 *
 * O servidor responde `{ error, code?, detalhes? }`. Antes, cada rota inventava a sua forma e o
 * cliente respondia a todas com `return null`: "saldo insuficiente, faltam 12 Seeds" e "preço
 * divergente do catálogo" viravam a mesma tela muda. O dado existia e não atravessava.
 */
export interface ErroDaApi {
  status: number
  error: string
  code?: string
  detalhes?: Record<string, unknown>
}

/** Lê o envelope de uma resposta que já se sabe ser de erro. Nunca lança. */
export async function lerErro(res: Response): Promise<ErroDaApi> {
  try {
    const corpo = await res.json() as Partial<ErroDaApi> & { error?: unknown }
    const texto = typeof corpo?.error === 'string' ? corpo.error : `o servidor respondeu ${res.status}`
    return { status: res.status, error: texto, code: corpo?.code, detalhes: corpo?.detalhes }
  } catch {
    return { status: res.status, error: `o servidor respondeu ${res.status}` }
  }
}

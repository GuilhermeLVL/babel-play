/**
 * CONFERÊNCIA DO TOKEN DO CLOUDFLARE TURNSTILE NO SERVIDOR (siteverify).
 *
 * Usada no `concluir` do anúncio premiado: na web a rede de anúncios não tem verificação servidor a servidor (o Ad
 * Manager só a oferece em apps), então um script imitava o aperto de mão `iniciar` → 15 s → `concluir`. Exigir um
 * token do Turnstile, emitido para a ação `premiado`, encarece essa automação (auditoria de segurança de 14/12/2026).
 *
 * - Sem `TURNSTILE_SECRET_KEY` a conferência está DESLIGADA (`desligada`): o servidor segue como antes, e o preflight
 *   de produção avisa.
 * - Com a chave, o token é obrigatório. Recusa quando falta, quando o Cloudflare diz que não vale (expirado, já usado,
 *   inválido) e quando a `action` não é a esperada (um token do captcha do convidado não serve aqui).
 * - Falha de rede ou resposta estranha do Cloudflare → `indisponivel`: quem chama decide; o premiado recusa (503),
 *   porque a recompensa não é urgente e fechar é o lado seguro.
 */
export const URL_DO_SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const TEMPO_MAXIMO_MS = 5_000
const TAMANHO_MAXIMO_DO_TOKEN = 2048

export type ResultadoDoTurnstile =
  | { tipo: 'ok' }
  | { tipo: 'desligada' }
  | { tipo: 'recusado'; motivo: string }
  | { tipo: 'indisponivel'; motivo: string }

export const chaveSecretaDoTurnstile = (): string | undefined => process.env.TURNSTILE_SECRET_KEY?.trim() || undefined

export async function conferirTurnstile(
  token: string | undefined,
  opcoes: { acao: string; ip?: string; segredo?: string; buscar?: typeof fetch },
): Promise<ResultadoDoTurnstile> {
  const segredo = opcoes.segredo ?? chaveSecretaDoTurnstile()
  if (!segredo) return { tipo: 'desligada' }
  if (!token) return { tipo: 'recusado', motivo: 'sem-token' }
  if (token.length > TAMANHO_MAXIMO_DO_TOKEN) return { tipo: 'recusado', motivo: 'token-grande' }

  const corpo = new URLSearchParams({ secret: segredo, response: token })
  if (opcoes.ip) corpo.set('remoteip', opcoes.ip)
  const relogio = new AbortController()
  const prazo = setTimeout(() => relogio.abort(), TEMPO_MAXIMO_MS)
  try {
    const r = await (opcoes.buscar ?? fetch)(URL_DO_SITEVERIFY, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: corpo.toString(),
      signal: relogio.signal,
    })
    if (!r.ok) return { tipo: 'indisponivel', motivo: `http-${r.status}` }
    const dados = (await r.json()) as { success?: unknown; action?: unknown; 'error-codes'?: unknown }
    if (dados.success !== true) {
      const codigos = Array.isArray(dados['error-codes']) ? dados['error-codes'].map(String) : []
      if (codigos.includes('internal-error')) return { tipo: 'indisponivel', motivo: 'internal-error' }
      if (codigos.some((c) => c.includes('secret'))) return { tipo: 'indisponivel', motivo: 'chave-secreta-invalida' }
      return { tipo: 'recusado', motivo: codigos[0] ?? 'invalido' }
    }
    if (dados.action !== opcoes.acao) return { tipo: 'recusado', motivo: 'acao-diferente' }
    return { tipo: 'ok' }
  } catch (err) {
    return { tipo: 'indisponivel', motivo: (err as Error)?.name === 'AbortError' ? 'tempo-esgotado' : 'rede' }
  } finally {
    clearTimeout(prazo)
  }
}

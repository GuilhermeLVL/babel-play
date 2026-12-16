/**
 * CONFIRMAÇÕES DA F1 — probes que CONFIRMAM defesas (coverage que deu limpo) e REFUTAM hipóteses da
 * F0. Cada `it` é um vetor; todos verdes = a defesa existe e vale pelo caminho HTTP real.
 *
 * Rode:
 *   npx vitest run --config security/evidence/F1/vitest.poc.config.ts security/evidence/F1/confirmacoes.poc.ts
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../../../tests/caracterizacao/_app'

async function ler(r: Response): Promise<{ status: number; corpo: any; texto: string }> {
  const texto = await r.text()
  let corpo: any
  try {
    corpo = JSON.parse(texto)
  } catch {
    /* texto cru */
  }
  return { status: r.status, corpo, texto }
}

const b64url = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')

describe('F1 · confirmações de defesa (coverage) e refutações de hipótese', () => {
  let s: AppDeTeste

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico', adultoPorPadrao: true })
  }, 60_000)
  afterAll(async () => {
    await s?.encerrar()
  })

  // ── JWT ────────────────────────────────────────────────────────────────────────────────────

  it('JWT alg=none é recusado (401), não vira sessão', async () => {
    const header = b64url({ alg: 'none', typ: 'JWT' })
    const payload = b64url({
      sub: 'atacante',
      aud: 'authenticated',
      iss: 'https://projeto-caracterizacao.supabase.co/auth/v1',
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
    const tokenNone = `${header}.${payload}.` // sem assinatura
    const r = await ler(await s.get('/api/me', tokenNone))
    expect(r.status, r.texto).toBe(401)
  })

  it('token forjado (assinatura aleatória) é recusado (401)', async () => {
    const header = b64url({ alg: 'ES256', typ: 'JWT' })
    const payload = b64url({ sub: 'atacante', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })
    const forjado = `${header}.${payload}.QUFBQUFBQUFBQUFBQUFBQQ`
    const r = await ler(await s.get('/api/me', forjado))
    expect(r.status, r.texto).toBe(401)
  })

  it('conta SUSPENSA é barrada (403) mesmo com JWT válido — revogação', async () => {
    const t = await s.token('a-suspender')
    expect((await ler(await s.get('/api/me', t))).status).toBe(200) // provisiona
    const { usersRepo } = await s.load('../../server/db/repositories/users')
    const { asUserId } = await s.load('../../server/lib/authContext')
    await usersRepo.setStatus(asUserId('a-suspender'), 'suspended')
    const r = await ler(await s.get('/api/me', t))
    expect(r.status, r.texto).toBe(403)
  })

  it('HIPÓTESE "token após logout": JWT é stateless — vale até expirar; não há revogação por logout no servidor', async () => {
    /* O logout é do cliente (apaga a sessão do Supabase). O servidor não tem lista de revogação;
       a única revogação server-side é a SUSPENSÃO (acima). Documentado, não é defeito: confirmamos
       que o mesmo token continua válido em chamadas repetidas (comportamento esperado de Bearer). */
    const t = await s.token('sessao-viva')
    expect((await ler(await s.get('/api/me', t))).status).toBe(200)
    expect((await ler(await s.get('/api/me', t))).status).toBe(200)
  })

  // ── Mass assignment ──────────────────────────────────────────────────────────────────────────

  it('PATCH /api/me NÃO permite escalar papel/plano/saldo (campos stripados)', async () => {
    const t = await s.token('comum', { aal: 'aal2' })
    expect((await ler(await s.get('/api/me', t))).status).toBe(200)
    const patch = await ler(
      await s.patch(
        '/api/me',
        { displayName: 'ok', role: 'admin', status: 'active', plan: 'pro', is_admin: true, seeds: 999999 },
        t,
      ),
    )
    expect(patch.status, patch.texto).toBe(200)
    // O corpo de volta não carrega papel escalado.
    expect(JSON.stringify(patch.corpo)).not.toMatch(/"role"\s*:\s*"admin"/)
    // E a prova operacional: a conta continua SEM acesso admin (requireRole barra).
    const admin = await ler(await s.get('/api/admin/users', t))
    expect(admin.status, 'PATCH de perfil escalou para admin!').toBe(403)
  })

  // ── Idade (ECA): declare-once ──────────────────────────────────────────────────────────────────

  it('HIPÓTESE "menor vira adulto": a data de nascimento NÃO troca depois de declarada (409)', async () => {
    const t = await s.token('crianca') // adultoPorPadrao já declarou 1990-01-01
    /* Tenta trocar para uma data de MENOR (hoje - 10 anos). A régua recusa a 2ª declaração. */
    const dezAnos = new Date(Date.now() - 10 * 365 * 86_400_000).toISOString().slice(0, 10)
    const r = await ler(await s.put('/api/me/idade', { nascimento: dezAnos }, t))
    expect(r.status, r.texto).toBe(409)
    expect(r.corpo?.code).toBe('nascimento_ja_informado')
  })

  // ── Modo convidado: escrita exige conta ────────────────────────────────────────────────────────

  it('CONVIDADO (token anônimo) NÃO escreve na economia (403 exige_conta)', async () => {
    const tg = await s.token('visitante', { is_anonymous: true })
    const r = await ler(await s.post('/api/metrics/seeds/creditar', { creditoId: 'maestria:memory:1' }, tg))
    expect(r.status, r.texto).toBe(403)
    expect(r.corpo?.code).toBe('exige_conta')
  })

  // ── Ranking público aceita score do cliente (POR DESENHO, sem vínculo com a economia) ───────────

  it('HIPÓTESE rank.ts aceita score do cliente: CONFIRMADO — placar público, score arbitrário dentro do teto; só a plausibilidade e (no público) conta de adulto o guardam, sem vínculo com a economia', async () => {
    // No modo público, PUBLICAR exige conta de ADULTO declarado (guarda ECA); a leitura é pública.
    // O score, porém, é 100% do cliente: um valor arbitrário alto (abaixo do teto) é aceito.
    const t = await s.token('jogador-rank') // adultoPorPadrao → adulto declarado
    expect((await ler(await s.get('/api/me', t))).status).toBe(200)
    const r = await ler(await s.chamar('POST', '/api/rank/memory', { token: t, body: { apelido: 'ZZZ', pontos: 4999, combo: 5 } }))
    expect(r.status, r.texto).toBe(200)
    // Acima do teto de plausibilidade (5000) é recusado (a única guarda do VALOR — proteger a TABELA, não a economia).
    const alto = await ler(await s.chamar('POST', '/api/rank/memory', { token: t, body: { apelido: 'ZZZ', pontos: 10 ** 12, combo: 5 } }))
    expect(alto.status).toBe(400)
    expect(alto.corpo?.code).toBe('pontuacao_implausivel')
  })
})

/**
 * MATRIZ ROTA × GUARDA (Fase 4 da rodada de saneamento).
 *
 * A pergunta que este arquivo responde é a que a auditoria de 2026-09-07 não conseguia responder
 * sem ler o `app.ts` inteiro de cabo a rabo: QUAL rota deste servidor está aberta, e QUAL rota de
 * escrita não tem teto. As duas respostas moram na ORDEM da montagem, não no arquivo do router — e
 * por isso a leitura é do `app._router.stack` em tempo de execução (ver `_matriz.ts` para o porquê
 * de a versão estática ter sido descartada).
 *
 * O teste cobra três coisas:
 *   1. toda rota PÚBLICA está na allowlist abaixo, com a razão escrita;
 *   2. toda rota PRIVADA de ESCRITA passa por um limitador (modo público), ou tem exceção escrita;
 *   3. a matriz sai em Markdown com `MATRIZ=1`, para o relatório.
 *
 * Rodar a tabela:  MATRIZ=1 npx vitest run tests/seguranca/matriz-de-rotas.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type AppDeTeste, subirApp } from '../caracterizacao/_app'
import { imprimirSePedido, lerMatriz, type Matriz } from './_matriz'

/**
 * AS ROTAS PÚBLICAS POR DESENHO — e o motivo de cada uma.
 *
 * A lista é NOMEADA aqui, e não derivada da montagem, porque o valor do teste está justamente em
 * ela discordar do código: uma rota que sai de trás do `authMiddleware` por descuido não vira
 * "comportamento novo", vira falha com o nome dela na mensagem.
 */
const PUBLICAS_POR_DESENHO: Record<string, string> = {
  'GET /api/health':
    'probe de deploy. Precisa responder antes de existir identidade — e responde só status do processo e conectividade do banco, sem dado de ninguém.',
  'GET /api/ready':
    'probe de PRONTIDÃO (Fase 5), pública pelo mesmo motivo do health: um orquestrador não tem token de ninguém. Responde se o processo consegue ATENDER — banco, migrações e armazenamento externo — e nomeia só a dependência, nunca o erro: nem caminho, nem driver, nem endpoint.',
  'POST /api/billing/webhook/asaas':
    'o Asaas não tem JWT de usuário nenhum. A autenticação é própria (header `asaas-access-token`, comparação em tempo constante) e sem o segredo configurado ela recusa tudo.',
  'POST /api/billing/saque/asaas':
    'a validação de saque do Asaas: ele não tem JWT de ninguém. Segredo PRÓPRIO no header `asaas-access-token` (comparação em tempo constante), fechada (501) sem ele, e só aprova o estorno Pix que o próprio Frasy pediu.',
  'GET /api/ops/saude':
    'o vigia agendado da saúde do negócio (workflow `saude-do-negocio.yml`) não tem JWT de ninguém. A autenticação é própria (`Authorization: Bearer` com `OPS_SAUDE_TOKEN`, comparação em tempo constante) e sem o segredo configurado ela recusa tudo (501). A resposta é só checagens e contagens, nenhum dado de pessoa.',
  'GET /api/rank/:jogo':
    'placar global, anônimo por desenho: sai apelido, pontos e combo, e precisa funcionar igual com e sem conta. Exigir token o quebraria no modo para o qual ele foi feito.',
  'POST /api/rank/:jogo':
    'o envio do mesmo placar. Montado antes do auth geral, mas no modo público ele passa por um auth PRÓPRIO + adulto declarado (perfil protegido, Fase 4 — ECA Digital): menor e idade desconhecida não publicam. No self-host segue sem identidade, com as guardas de fliperama (teto de pontos, apelido saneado, um envio por minuto por origem).',
  'POST /api/metricas/captura':
    'telemetria ANÔNIMA de qualidade da captura (latências, fator de tempo real, quedas de motor): funciona igual com e sem conta, e ficar antes do auth é o que garante que ela não conhece identidade. Corpo de 8 KB, balde próprio por IP no modo público, nada é gravado — só observado em histograma.',
  'POST /api/metricas/ofertas':
    'o funil de conversão das ofertas de planos (Fase 8): evento, gatilho, componente, plano atual/sugerido e variante — nenhum id de pessoa. Precisa funcionar sem conta (a conversão convidado → conta é a que mais importa) e ficar antes do auth garante que não conhece identidade. Mesmo corpo de 8 KB e balde por IP de `/api/metricas`; labels de alfabeto fechado; nada é gravado.',
  'POST /api/erros-do-cliente/falha':
    'o contador ANÔNIMO de falhas de preparo do visitante (change `modelos-confiaveis-e-offline`, opção "a" do dono): só `{tipo, aparelho, modelo}` de listas fechadas, com `.strict()`; quem mais precisa ser visto é quem não tem conta, e ficar antes do auth garante que a rota não conhece identidade. Corpo de 8 KB, balde próprio por HMAC do IP (o IP não é gravado); só incrementa `cliente_falha_total`.',
  'GET /api/abertura':
    'as chaves de emergência CHECKOUT_ENABLED/SIGNUP_ENABLED, lidas pela tela de login ANTES de existir sessão (para esconder "Criar conta" com o cadastro fechado). Responde só três booleanos (cadastro, checkout e a venda do anual, `ANUAL_ENABLED`), sem dado de ninguém.',
  'GET /api/flags':
    'feature flags (Fase 6b), lidas também por quem não tem conta (servidor em memória do modo anônimo, convidado da Fase 7). Token opcional só escolhe o plano; sai o resultado avaliado (ligada + payload), nunca regras, listas de ids ou percentual. Balde próprio por IP no modo público.',
}

/**
 * ESCRITA PRIVADA SEM LIMITADOR — as exceções, com razão.
 *
 * Está VAZIA, e isso é o resultado da Fase 4: `/api/admin` e `/api/audio` eram os dois mounts
 * privados fora de qualquer limitador, e entraram no `writeLimiter` do `app.ts`. Uma entrada nova
 * aqui é uma decisão registrada; a lista vazia é o estado que se quer manter.
 */
const ESCRITA_SEM_LIMITADOR: Record<string, string> = {}

/**
 * ROTA PÚBLICA SEM LIMITADOR — as exceções, com razão (auditoria de segurança 2026-09-26).
 *
 * Toda rota alcançável sem token é alcançável por qualquer um, em laço. A regra é ter balde; as
 * exceções abaixo são as que um balde por IP pioraria.
 */
const PUBLICA_SEM_LIMITADOR: Record<string, string> = {
  'GET /api/health':
    'liveness do HEALTHCHECK do Dockerfile e do uptime.yml. Um 429 aqui faria o orquestrador REINICIAR um processo vivo — e, atrás de proxy sem TRUST_PROXY, um estranho esgotaria o balde de todos. O custo é um `SELECT 1 FROM sessions LIMIT 1`.',
  'GET /api/ready':
    'readiness do Fly. Mesmo motivo do health (um 429 tiraria a máquina do balanceador); a proteção é o veredicto guardado por 5 s em `server/routes/health.ts`, que limita as sondas (banco, migrações, HEAD no R2) a uma por janela, venha quantas chamadas vierem.',
  'GET /api/abertura':
    'devolve dois booleanos lidos do ambiente — nem consulta faz. A tela de login cai em "aberto" se a resposta falhar, então um balde só acrescentaria um jeito de degradar o login.',
}

describe('matriz rota x guarda (lida do Express em tempo de execucao)', () => {
  let s: AppDeTeste
  let m: Matriz

  beforeAll(async () => {
    s = await subirApp({ modo: 'publico' })
    /* Um SEGUNDO app, só para ler a montagem: `subirApp` não devolve o objeto do Express, e mexer
       no harness para expô-lo mudaria uma peça de que 300 testes dependem. `criarApp()` é puro do
       ponto de vista da pilha — o que ele monta depende só do ambiente, que o `subirApp` já fixou
       em modo público. Este app não escuta em porta nenhuma. */
    const { criarApp } = await s.load('../../server/http/app')
    m = lerMatriz(criarApp({}))
    imprimirSePedido(m)
  })
  afterAll(async () => {
    await s.encerrar()
  })

  it('a leitura da pilha encontrou o authMiddleware e um numero plausivel de rotas', () => {
    /* Sem esta âncora, uma mudança no formato interno do Express faria a matriz vir vazia e TODAS
       as outras asserções passariam por vacuidade — o gate que nasce verde. */
    expect(m.ordemDoAuth, 'authMiddleware não encontrado na pilha').toBeGreaterThan(0)
    expect(m.rotas.length).toBeGreaterThan(50)
    expect(m.limitadores.length).toBeGreaterThan(0)
    expect(m.rotas.every((r) => r.caminho.startsWith('/api/'))).toBe(true)
  })

  it('toda rota publica esta na allowlist, com a razao escrita', () => {
    const publicas = m.rotas
      .filter((r) => !r.privada)
      .map((r) => r.chave)
      .sort()
    const naoPrevistas = publicas.filter((c) => !(c in PUBLICAS_POR_DESENHO))
    expect(naoPrevistas, 'rota alcançável sem token e fora da allowlist de `matriz-de-rotas.test.ts`').toEqual([])
    /* O outro sentido: uma entrada que virou privada (ou sumiu) tem de sair da lista, senão a
       allowlist vira um documento que descreve um servidor que não existe mais. */
    const orfas = Object.keys(PUBLICAS_POR_DESENHO).filter((c) => !publicas.includes(c))
    expect(orfas, 'na allowlist e não é mais pública: apague a entrada').toEqual([])
  })

  /**
   * SEC-F0-2 (auditoria F0): a leitura descia UM nível de router, e as rotas de um router montado dentro de
   * outro (`billingRouter.use('/uso-creditos', …)`, `ankiRouter.use(ankiImportsRouter)`,
   * `meRouter.use(minutosAoVivoRouter)`) ficavam fora deste portão e do gerador de `idor.test.ts`.
   */
  it('enxerga rotas de routers aninhados, com o caminho completo', () => {
    const chaves = m.rotas.map((r) => r.chave)
    for (const chave of [
      'POST /api/billing/uso-creditos/comprar',
      'POST /api/billing/uso-creditos/estornar',
      'POST /api/anki/imports/:id/notas',
      'PUT /api/anki/perfis/:hash',
      'POST /api/me/ganhos-de-minutos',
    ]) {
      expect(chaves, `${chave} fora da matriz: a leitura não desceu no router aninhado`).toContain(chave)
      const r = m.rotas.find((x) => x.chave === chave)!
      expect(r.privada, `${chave} deveria estar atrás do authMiddleware`).toBe(true)
    }
  })

  it('as razoes da allowlist sao razoes, e nao rotulos', () => {
    for (const [chave, razao] of Object.entries(PUBLICAS_POR_DESENHO)) {
      expect(razao.trim().length, `${chave} sem razão escrita`).toBeGreaterThan(40)
    }
  })

  it('toda rota privada de ESCRITA passa por um limitador', () => {
    const descobertas = m.rotas
      .filter((r) => r.privada && r.escrita && r.limitadores.length === 0)
      .map((r) => r.chave)
      .filter((c) => !(c in ESCRITA_SEM_LIMITADOR))
    expect(
      descobertas,
      'escrita autenticada sem teto: monte no writeLimiter em `server/http/app.ts` ou registre a exceção com a razão',
    ).toEqual([])
  })

  /* Auditoria de segurança 2026-09-26: o `writeLimiter` pula GET, e nenhuma LEITURA autenticada
     tinha teto — inclusive a exportação da conta e a busca de imagens (chamada de saída). */
  it('toda rota privada de LEITURA passa por um limitador que conta leitura', () => {
    const descobertas = m.rotas.filter((r) => r.privada && !r.escrita && r.limitadores.length === 0).map((r) => r.chave)
    expect(descobertas, 'leitura autenticada sem teto: ver `limitadorDeLeitura` em `server/http/app.ts`').toEqual([])
  })

  it('toda rota PUBLICA passa por um limitador, ou tem a excecao escrita', () => {
    const descobertas = m.rotas
      .filter((r) => !r.privada && r.limitadores.length === 0)
      .map((r) => r.chave)
      .filter((c) => !(c in PUBLICA_SEM_LIMITADOR))
    expect(descobertas, 'rota pública sem balde: monte um limitador por IP ou registre a exceção').toEqual([])
    for (const chave of Object.keys(PUBLICA_SEM_LIMITADOR)) {
      const r = m.rotas.find((x) => x.chave === chave)
      expect(r, `exceção para rota que não existe mais: ${chave}`).toBeTruthy()
      expect(r!.limitadores, `${chave} ganhou limitador: apague a exceção`).toEqual([])
    }
  })

  it('a exportacao da conta e a busca de imagens tem balde proprio, alem do geral', () => {
    for (const chave of ['GET /api/me/exportar', 'GET /api/images/search']) {
      const r = m.rotas.find((x) => x.chave === chave)
      expect(r, `${chave} sumiu da montagem`).toBeTruthy()
      expect(r!.limitadores.length, `${chave} sem o balde próprio`).toBeGreaterThanOrEqual(2)
    }
  })

  it('as excecoes registradas ainda existem e ainda estao sem limitador', () => {
    for (const chave of Object.keys(ESCRITA_SEM_LIMITADOR)) {
      const r = m.rotas.find((x) => x.chave === chave)
      expect(r, `exceção para rota que não existe mais: ${chave}`).toBeTruthy()
      expect(r!.limitadores, `${chave} ganhou limitador: apague a exceção`).toEqual([])
    }
  })

  /**
   * O ACHADO QUE ORIGINOU A CORREÇÃO, travado como regressão.
   *
   * `/api/admin` são nove rotas cross-tenant e `/api/audio` é capacidade local; os dois estavam
   * fora de todo limitador. Este caso falha se alguém os tirar do `writeLimiter` de novo.
   */
  it('/api/admin e /api/audio estao cobertos (era o furo da auditoria)', () => {
    const admin = m.rotas.filter((r) => r.caminho.startsWith('/api/admin') && r.escrita)
    expect(
      admin.length,
      'nenhuma rota de escrita em /api/admin foi encontrada — a leitura quebrou',
    ).toBeGreaterThanOrEqual(4)
    for (const r of admin) expect(r.limitadores, `${r.chave} sem limitador`).not.toEqual([])
    const coberturaDeAudio = m.limitadores.some((l) => l.prefixos.includes('/api/audio'))
    expect(coberturaDeAudio, '/api/audio fora de todo limitador').toBe(true)
  })
})

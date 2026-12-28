// @vitest-environment jsdom
/**
 * O PROVEDOR REAL DE ANÚNCIOS (Task 4 do estado 3, rulings R32 e R35): um `<iframe credentialless sandbox>`
 * para a página de anúncios no Worker próprio (`VITE_ANUNCIOS_ORIGEM`, nunca a origem do app). O app nunca
 * carrega script de rede de anúncios: quem carrega o GPT é a página de lá, e só com `consentimento=1`.
 *
 *  - sem consentimento → nenhum iframe e nenhum pedido de rede;
 *  - consentimento + flag → UM iframe `credentialless` com o `src` certo, "Patrocinado" e a porta
 *    "Sem anúncios";
 *  - perfil protegido → o anúncio comum sim, com o tratamento de idade na query (`tratamento=crianca|adolescente`);
 *    o premiado nunca (decisão do dono, 25/10/2026; antes era "nada" para tudo);
 *  - o tratamento de idade: adulto → `nenhum`; protegido → o do servidor, ou pela faixa, ou `crianca`;
 *  - navegador sem `credentialless` (Firefox) → o provedor se declara indisponível e nada aparece;
 *  - mensagem de outra origem é ignorada; `recompensa` da origem de anúncios credita UMA vez
 *    (`concluirPremiado`, o aperto de mão da Task 5) e mostra o resultado; a recusa mostra o motivo;
 *  - a recompensa é APLICADA no cliente: Seeds disparam `babel:metricas-mudaram` (o saldo é relido), e toda
 *    recompensa vai em `babel:recompensa-anuncio` (o `tema-24h` leva o `ateEm`); a tela confirma o que veio;
 *  - o `concluir` espera os 15 s da duração mínima desde o `iniciar` (o GPT pode avisar antes) e, num 409
 *    `cedo_demais`, tenta UMA vez de novo (relógios fingidos);
 *  - a CSP do app recusou o quadro (`securitypolicyviolation` em `frame-src`) → o espaço some;
 *  - flag desligada → o módulo do provedor nem é pedido (`ligarProvedorDeAnuncios` não roda).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { _reiniciarComunsDoDia } from '../src/lib/anuncios/comunsDoDia'

const DIA = 24 * 60 * 60_000
const ORIGEM = 'https://ads.frasy.com.br'

const mundo = vi.hoisted(() => ({
  flag: false,
  protegido: false,
  consentimento: false,
  contaCriadaEm: null as number | null,
  estado: null as null | { faixa: string | null; tratamentoDeAnuncio?: string },
}))

/* Nenhum premiado está no ar desde 27/12/2026 (davam Seeds). O do fim da rodada fica ligado AQUI para o aperto de mão seguir provado. */
vi.mock('../src/core/anuncios/premiado', async (original) => ({
  ...(await original<typeof import('../src/core/anuncios/premiado')>()),
  ESPACOS_PREMIADOS_ATIVOS: ['fim-premiado', 'loja-seeds'],
}))
vi.mock('../src/lib/flags', () => ({ useFlag: () => mundo.flag }))
vi.mock('../src/lib/flagsCache', () => ({ flagLigada: (chave: string) => chave === 'anuncios' && mundo.flag }))
vi.mock('../src/lib/entitlements', () => ({
  getEntitlements: () => ({ plan: 'free', semAnuncios: false, teste: null, contaCriadaEm: mundo.contaCriadaEm }),
  onPlanChange: () => () => undefined,
}))
vi.mock('../src/lib/protecaoDoMenor', () => ({
  perfilProtegido: () => mundo.protegido,
  estadoDaProtecao: () => mundo.estado,
  aoMudarProtecao: () => () => undefined,
}))
vi.mock('../src/lib/dispositivo/telaNovaDoQuest', () => ({ noHeadset: () => false }))
vi.mock('../src/lib/edicaoEstatica', () => ({ edicaoEstatica: () => false }))
vi.mock('../src/lib/sessaoDeCaptura', () => ({ capturaAtiva: () => false }))
vi.mock('../src/lib/preferencias', () => {
  const prefs = () => ({ consentimentos: { anuncios: mundo.consentimento }, registroDeConsentimentos: [] })
  return { usePreferencias: prefs, lerPreferencias: prefs, mudarConsentimento: vi.fn(async () => true) }
})
vi.mock('../src/components/Toast', () => ({
  toast: { ok: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
type Resposta = { ok: true; exibicaoId: string } | { ok: false; status: number; error: string; code?: string }
const iniciarPremiado = vi.hoisted(() =>
  vi.fn(async (_e: string): Promise<Resposta> => ({ ok: true, exibicaoId: 'exib-1' })),
)
const concluirPremiado = vi.hoisted(() =>
  vi.fn(
    async (_id: string): Promise<Record<string, unknown>> => ({
      ok: true,
      tipo: 'seeds',
      seeds: 10,
      jaCreditado: false,
      espaco: 'fim-premiado',
    }),
  ),
)
vi.mock('../src/data/rotas/anuncios', () => ({ iniciarPremiado, concluirPremiado }))
const ligarSpy = vi.hoisted(() => vi.fn(async () => false))
vi.mock('../src/lib/anuncios/ligar', async (original) => ({
  ...(await original<typeof import('../src/lib/anuncios/ligar')>()),
  ligarProvedorDeAnuncios: ligarSpy,
}))

const { default: EspacoDeAnuncio } = await import('../src/components/anuncios/EspacoDeAnuncio')
const { registrarProvedorDeAnuncios } = await import('../src/lib/anuncios/provedor')
const { criarProvedorPorIframe } = await import('../src/lib/anuncios/provedores/iframe')
const { ESPACOS_PREMIADOS_ATIVOS } = await import('../src/core/anuncios/premiado')
const { podeMostrar } = await import('../src/core/anuncios/politicaDeAnuncio')
const { demonstracaoDeAnuncios, montarPedidoDeAnuncio } = await import('../src/lib/anuncios/pedido')

let rede: ReturnType<typeof vi.fn>
const proto = HTMLIFrameElement.prototype as unknown as Record<string, unknown>

function quemPodeVer() {
  Object.assign(mundo, { flag: true, consentimento: true, contaCriadaEm: Date.now() - 10 * DIA })
}

const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'
const iframes = () => [...document.querySelectorAll('iframe')]
/** A página de anúncios avisa que o anúncio veio: o espaço sai do estado recolhido (sem salto de layout). */
const preencher = (f: HTMLIFrameElement) =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: ORIGEM,
        source: f.contentWindow,
        data: { tipo: 'frasy:anuncio', evento: 'preenchido' },
      }),
    )
  })

beforeEach(() => {
  _reiniciarComunsDoDia()
  Object.assign(mundo, { flag: false, protegido: false, consentimento: false, contaCriadaEm: null, estado: null })
  proto.credentialless = false // o Chrome expõe a propriedade; o Firefox não
  registrarProvedorDeAnuncios(criarProvedorPorIframe({ origem: ORIGEM }))
  rede = vi.fn(async () => new Response('{}', { status: 200 }))
  vi.stubGlobal('fetch', rede)
  iniciarPremiado.mockClear()
  concluirPremiado.mockClear()
  ligarSpy.mockClear()
  document.querySelectorAll('script').forEach((s) => s.remove())
})
afterEach(() => {
  cleanup()
  registrarProvedorDeAnuncios(null)
  delete proto.credentialless
  vi.unstubAllGlobals()
})

describe('o provedor real (iframe credentialless)', () => {
  it('sem consentimento: nenhum iframe, nenhum script e nenhum pedido de rede', async () => {
    quemPodeVer()
    mundo.consentimento = false
    render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(iframes()).toHaveLength(0)
    expect(document.querySelectorAll('script')).toHaveLength(0)
    expect(rede).not.toHaveBeenCalled()
  })

  it('flag desligada (com consentimento): nada', async () => {
    quemPodeVer()
    mundo.flag = false
    const { container } = render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(container.innerHTML).toBe('')
    expect(rede).not.toHaveBeenCalled()
  })

  it('consentimento + flag: UM iframe credentialless com o src certo, Patrocinado e a porta Sem anúncios', async () => {
    quemPodeVer()
    const sem = vi.fn()
    render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" aoSemAnuncios={sem} />)
    const lista = iframes()
    expect(lista).toHaveLength(1)
    const f = lista[0]
    expect(f.hasAttribute('credentialless')).toBe(true)
    expect(f.getAttribute('sandbox')).toBe(SANDBOX)
    expect(f.getAttribute('sandbox')).not.toMatch(/top-navigation|allow-forms/)
    const src = new URL(f.getAttribute('src')!)
    expect(src.origin).toBe(ORIGEM)
    expect(src.pathname).toBe('/espaco.html')
    expect(src.searchParams.get('espaco')).toBe('inicio-nativo')
    expect(src.searchParams.get('formato')).toBe('nativo')
    expect(src.searchParams.get('consentimento')).toBe('1')
    // a rede e a origem do app são do build da página (R35), não da query
    expect(src.searchParams.has('app')).toBe(false)
    expect(src.searchParams.has('rede')).toBe(false)
    expect(src.searchParams.get('tema')).toMatch(/^(claro|escuro)$/)
    expect(src.searchParams.get('idioma')).toBeTruthy()
    preencher(f)
    expect(screen.getByText('Patrocinado')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sem anúncios' }))
    expect(sem).toHaveBeenCalledTimes(1)
    // o app em si não carrega script nenhum da rede
    expect(document.querySelectorAll('script')).toHaveLength(0)
    expect(rede).not.toHaveBeenCalled()
  })

  it('adulto: o quadro leva `tratamento=nenhum` (não personalizado do mesmo jeito, pela página)', () => {
    quemPodeVer()
    render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    expect(new URL(iframes()[0].src).searchParams.get('tratamento')).toBe('nenhum')
  })

  it.each([
    ['sem estado do servidor (idade desconhecida)', null, 'crianca'],
    ['servidor diz criança (abaixo de 13)', { faixa: '12-15', tratamentoDeAnuncio: 'crianca' }, 'crianca'],
    ['servidor diz adolescente (13–17)', { faixa: '12-15', tratamentoDeAnuncio: 'adolescente' }, 'adolescente'],
    ['servidor antigo, faixa 16-17', { faixa: '16-17' }, 'adolescente'],
    ['servidor antigo, faixa 12-15 (inclui 12)', { faixa: '12-15' }, 'crianca'],
    ['servidor antigo, faixa menor-12', { faixa: 'menor-12' }, 'crianca'],
    ['incoerente: protegido com `nenhum`', { faixa: null, tratamentoDeAnuncio: 'nenhum' }, 'crianca'],
  ])(
    'perfil protegido, %s: nenhum anúncio (regra 5), com ou sem tratamento de idade',
    async (_n, estado, _esperado) => {
      quemPodeVer()
      mundo.protegido = true
      mundo.estado = estado
      const { container } = render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
      await act(async () => {
        await Promise.resolve()
      })
      expect(iframes()).toHaveLength(0)
      expect(container.innerHTML).toBe('')
      expect(rede).not.toHaveBeenCalled()
    },
  )

  it('perfil protegido: o premiado nunca aparece (só para adultos), nem o botão', async () => {
    quemPodeVer()
    mundo.protegido = true
    const { container } = render(<EspacoDeAnuncio espaco="fim-premiado" formato="premiado" />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(container.innerHTML).toBe('')
    expect(iniciarPremiado).not.toHaveBeenCalled()
    expect(rede).not.toHaveBeenCalled()
  })

  it('navegador sem credentialless (Firefox): o provedor fica indisponível e nada aparece', () => {
    quemPodeVer()
    delete proto.credentialless
    const { container } = render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    expect(container.innerHTML).toBe('')
  })

  it('flag desligada: o módulo do provedor real nem é pedido (sem chunk nem CSS)', async () => {
    registrarProvedorDeAnuncios(null)
    render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(ligarSpy).not.toHaveBeenCalled()
    mundo.flag = true
    cleanup()
    render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(ligarSpy).toHaveBeenCalled()
  })

  it('a CSP do app recusou o quadro (frame-src): o espaço some', () => {
    quemPodeVer()
    const { container } = render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    expect(iframes()).toHaveLength(1)
    const e = new Event('securitypolicyviolation') as Event & Record<string, string>
    Object.assign(e, { violatedDirective: 'frame-src', blockedURI: `${ORIGEM}/espaco.html` })
    act(() => {
      document.dispatchEvent(e)
    })
    expect(container.innerHTML).toBe('')
  })

  it('violação de outra diretiva não esconde o espaço', () => {
    quemPodeVer()
    render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    const e = new Event('securitypolicyviolation') as Event & Record<string, string>
    Object.assign(e, { violatedDirective: 'img-src', blockedURI: 'https://x.example/a.png' })
    act(() => {
      document.dispatchEvent(e)
    })
    expect(iframes()).toHaveLength(1)
  })

  it('o servidor recusa abrir a exibição: nenhum iframe e a tela diz o motivo', async () => {
    quemPodeVer()
    iniciarPremiado.mockResolvedValueOnce({ ok: false, status: 429, error: 'teto', code: 'teto_do_dia' })
    render(<EspacoDeAnuncio espaco="fim-premiado" formato="premiado" />)
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver um anúncio/ }))
    })
    expect(iframes()).toHaveLength(0)
    expect(screen.getByRole('status').textContent).toMatch(/recompensas de anúncio de hoje/)
  })

  it('o premiado é escolha: só o botão; o iframe só depois do clique, com a exibição do servidor', async () => {
    quemPodeVer()
    render(<EspacoDeAnuncio espaco="fim-premiado" formato="premiado" />)
    expect(iframes()).toHaveLength(0)
    expect(screen.getByText('Patrocinado')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Ver um anúncio/ }))
    })
    expect(iniciarPremiado).toHaveBeenCalledWith('fim-premiado')
    const [f] = iframes()
    expect(f.hasAttribute('credentialless')).toBe(true)
    expect(f.getAttribute('sandbox')).toBe(SANDBOX)
    expect(new URL(f.src).searchParams.get('exibicao')).toBe('exib-1')
    expect(new URL(f.src).searchParams.get('formato')).toBe('premiado')
  })

  describe('as mensagens da página de anúncios', () => {
    /* O `concluir` espera a duração mínima desde o `iniciar`: o relógio é fingido, e cada caso o avança. */
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    })
    afterEach(() => {
      vi.useRealTimers()
    })
    const avancar = (ms: number) =>
      act(async () => {
        await vi.advanceTimersByTimeAsync(ms)
      })

    async function abrirPremiado() {
      quemPodeVer()
      render(<EspacoDeAnuncio espaco="fim-premiado" formato="premiado" />)
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Ver um anúncio/ }))
      })
      return iframes()[0]
    }
    const mandar = (origin: string, data: unknown, source: Window | null) =>
      act(() => {
        window.dispatchEvent(new MessageEvent('message', { origin, data, source }))
      })

    it('de outra origem: ignorada', async () => {
      const f = await abrirPremiado()
      mandar(
        'https://malicioso.example',
        { tipo: 'frasy:anuncio', evento: 'recompensa', exibicaoId: 'exib-1' },
        f.contentWindow,
      )
      expect(concluirPremiado).not.toHaveBeenCalled()
    })

    const recompensa = (f: HTMLIFrameElement) =>
      act(async () => {
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: ORIGEM,
            data: { tipo: 'frasy:anuncio', evento: 'recompensa', exibicaoId: 'exib-1' },
            source: f.contentWindow,
          }),
        )
      })

    it('da origem de anúncios, recompensa: o servidor credita UMA vez com a exibição, e a tela diz', async () => {
      const f = await abrirPremiado()
      await avancar(15_000)
      await recompensa(f)
      await recompensa(f)
      await avancar(0)
      expect(concluirPremiado).toHaveBeenCalledTimes(1)
      expect(concluirPremiado).toHaveBeenCalledWith('exib-1')
      expect(screen.getByRole('status').textContent).toBe('Recompensa registrada: +10 Seeds.')
    })

    it('recusa do servidor (teto do dia): a tela diz o motivo', async () => {
      concluirPremiado.mockResolvedValueOnce({ ok: false, status: 429, error: 'teto', code: 'teto_do_dia' })
      const f = await abrirPremiado()
      await recompensa(f)
      await avancar(15_000)
      expect(concluirPremiado).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('status').textContent).toMatch(/recompensas de anúncio de hoje/)
    })

    it('recusa do servidor (cedo demais) duas vezes: tenta UMA vez de novo e a tela diz o motivo', async () => {
      const cedo = { ok: false, status: 409, error: 'cedo', code: 'cedo_demais' }
      concluirPremiado.mockResolvedValueOnce(cedo).mockResolvedValueOnce(cedo)
      const f = await abrirPremiado()
      await recompensa(f)
      await avancar(15_000)
      expect(concluirPremiado).toHaveBeenCalledTimes(1)
      await avancar(60_000)
      expect(concluirPremiado).toHaveBeenCalledTimes(2)
      expect(screen.getByRole('status').textContent).toMatch(/tempo mínimo/)
    })

    describe('a espera da duração mínima (15 s desde o iniciar)', () => {
      it('recompensa logo depois de abrir: o concluir só sai aos 15 s', async () => {
        const f = await abrirPremiado()
        await avancar(3_000)
        await recompensa(f)
        await avancar(11_999)
        expect(concluirPremiado).not.toHaveBeenCalled()
        await avancar(1)
        expect(concluirPremiado).toHaveBeenCalledTimes(1)
        expect(concluirPremiado).toHaveBeenCalledWith('exib-1')
      })

      it('recompensa depois dos 15 s: o concluir sai na hora', async () => {
        const f = await abrirPremiado()
        await avancar(20_000)
        await recompensa(f)
        await avancar(0)
        expect(concluirPremiado).toHaveBeenCalledTimes(1)
      })

      it('409 cedo_demais (o relógio do servidor discordou): uma nova tentativa depois, que credita', async () => {
        concluirPremiado.mockResolvedValueOnce({ ok: false, status: 409, error: 'cedo', code: 'cedo_demais' })
        const f = await abrirPremiado()
        await recompensa(f)
        await avancar(15_000)
        expect(concluirPremiado).toHaveBeenCalledTimes(1)
        await avancar(999)
        expect(concluirPremiado).toHaveBeenCalledTimes(1)
        await avancar(1)
        expect(concluirPremiado).toHaveBeenCalledTimes(2)
        expect(screen.getByRole('status').textContent).toBe('Recompensa registrada: +10 Seeds.')
      })
    })

    describe('a recompensa é aplicada no cliente', () => {
      function ouvir(nome: string) {
        const eventos: CustomEvent[] = []
        const f = (e: Event) => eventos.push(e as CustomEvent)
        window.addEventListener(nome, f)
        return { eventos, parar: () => window.removeEventListener(nome, f) }
      }

      it('Seeds: o saldo é relido (babel:metricas-mudaram) e a recompensa vai no evento', async () => {
        const metricas = ouvir('babel:metricas-mudaram')
        const recompensaDoAnuncio = ouvir('babel:recompensa-anuncio')
        try {
          const f = await abrirPremiado()
          await recompensa(f)
          expect(metricas.eventos).toHaveLength(0)
          await avancar(15_000)
          expect(metricas.eventos).toHaveLength(1)
          expect(recompensaDoAnuncio.eventos).toHaveLength(1)
          expect(recompensaDoAnuncio.eventos[0].detail).toMatchObject({ tipo: 'seeds', seeds: 10 })
        } finally {
          metricas.parar()
          recompensaDoAnuncio.parar()
        }
      })

      it('tema-24h: o evento leva o ateEm, as Seeds não são relidas, e a tela confirma', async () => {
        const ateEm = Date.now() + 24 * 3600_000
        concluirPremiado.mockResolvedValueOnce({
          ok: true,
          tipo: 'tema-24h',
          ateEm,
          jaCreditado: false,
          espaco: 'tema-24h',
        })
        const metricas = ouvir('babel:metricas-mudaram')
        const recompensaDoAnuncio = ouvir('babel:recompensa-anuncio')
        try {
          const f = await abrirPremiado()
          await recompensa(f)
          await avancar(15_000)
          expect(recompensaDoAnuncio.eventos).toHaveLength(1)
          expect(recompensaDoAnuncio.eventos[0].detail).toMatchObject({ tipo: 'tema-24h', ateEm })
          expect(metricas.eventos).toHaveLength(0)
          expect(screen.getByRole('status').textContent).toBe('Tema liberado por 24 horas.')
        } finally {
          metricas.parar()
          recompensaDoAnuncio.parar()
        }
      })
    })

    it('recompensa de outra exibição: ignorada', async () => {
      const f = await abrirPremiado()
      mandar(ORIGEM, { tipo: 'frasy:anuncio', evento: 'recompensa', exibicaoId: 'outra' }, f.contentWindow)
      expect(concluirPremiado).not.toHaveBeenCalled()
    })

    it('fechou: o iframe sai e o botão volta', async () => {
      const f = await abrirPremiado()
      mandar(ORIGEM, { tipo: 'frasy:anuncio', evento: 'fechou', exibicaoId: 'exib-1' }, f.contentWindow)
      expect(iframes()).toHaveLength(0)
      expect(screen.getByRole('button', { name: /Ver um anúncio/ })).toBeTruthy()
    })

    /* Sem salto de layout (CLS): até a página dizer que o anúncio VEIO, o espaço não reserva a altura do quadro nem
       mostra o topo "Patrocinado"; o quadro existe (para o `loading="lazy"` carregar), mas recolhido. */
    it('nativo: recolhido até a página avisar `preenchido`; aí abre com o topo', () => {
      quemPodeVer()
      const { container } = render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
      const aside = () => container.querySelector('aside.anuncio-rede')!
      expect(aside().getAttribute('data-estado')).toBe('aguardando')
      expect(aside().getAttribute('aria-hidden')).toBe('true')
      expect(iframes()).toHaveLength(1)
      const [f] = iframes()
      mandar(ORIGEM, { tipo: 'frasy:anuncio', evento: 'preenchido' }, f.contentWindow)
      expect(aside().getAttribute('data-estado')).toBe('preenchido')
      expect(aside().hasAttribute('aria-hidden')).toBe(false)
    })

    it('`preenchido` de outra origem não abre o espaço', () => {
      quemPodeVer()
      const { container } = render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
      const [f] = iframes()
      mandar('https://outra.example', { tipo: 'frasy:anuncio', evento: 'preenchido' }, f.contentWindow)
      expect(container.querySelector('aside.anuncio-rede')!.getAttribute('data-estado')).toBe('aguardando')
    })

    it('nativo vazio: o espaço some', () => {
      quemPodeVer()
      const { container } = render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
      const [f] = iframes()
      mandar(ORIGEM, { tipo: 'frasy:anuncio', evento: 'vazio' }, f.contentWindow)
      expect(container.innerHTML).toBe('')
    })
  })
})

describe('build com VITE_ANUNCIOS_DEMONSTRACAO=1 e o provedor REAL registrado: as trocas da demonstração não valem', () => {
  beforeEach(() => vi.stubEnv('VITE_ANUNCIOS_DEMONSTRACAO', '1'))
  afterEach(() => vi.unstubAllEnvs())

  it('sem consentimento: a política diz sem_consentimento, e a folha de consentimento abre', async () => {
    quemPodeVer()
    mundo.consentimento = false
    expect(demonstracaoDeAnuncios()).toBe(true)
    expect(podeMostrar(montarPedidoDeAnuncio('inicio-nativo', 'nativo')).motivo).toBe('sem_consentimento')
    const { container } = render(<EspacoDeAnuncio espaco="inicio-nativo" formato="nativo" pausa="fim_de_rodada" />)
    await act(async () => {
      await Promise.resolve()
    })
    expect(container.querySelector('.consentimento-de-anuncios')).not.toBeNull()
    expect(iframes()).toHaveLength(0)
  })

  it('a regra dos três dias vale (conta de um dia: conta_nova)', () => {
    quemPodeVer()
    mundo.contaCriadaEm = Date.now() - DIA
    expect(podeMostrar(montarPedidoDeAnuncio('inicio-nativo', 'nativo')).motivo).toBe('conta_nova')
  })

  it('flag desligada continua desligada', () => {
    quemPodeVer()
    mundo.flag = false
    expect(podeMostrar(montarPedidoDeAnuncio('inicio-nativo', 'nativo')).motivo).toBe('flag_desligada')
  })

  it('com o provedor de DEMONSTRAÇÃO registrado, as trocas valem como antes (flag, idade e consentimento)', () => {
    registrarProvedorDeAnuncios({ id: 'demonstracao', Espaco: () => null })
    Object.assign(mundo, { flag: false, consentimento: false, contaCriadaEm: null })
    expect(podeMostrar(montarPedidoDeAnuncio('inicio-nativo', 'nativo'))).toEqual({ pode: true, motivo: 'pode' })
  })
})

describe('R39: premiados que o servidor ainda não abre não aparecem no provedor real', () => {
  it.each(['nuvem-30', 'tema-24h', 'ajuda-premiada'] as const)(
    '%s: nada (nem botão, nem quadro, nem pedido ao servidor)',
    async (espaco) => {
      quemPodeVer()
      const { container } = render(<EspacoDeAnuncio espaco={espaco} formato="premiado" />)
      await act(async () => {
        await Promise.resolve()
      })
      expect(container.innerHTML).toBe('')
      expect(iframes()).toHaveLength(0)
      expect(iniciarPremiado).not.toHaveBeenCalled()
      expect(rede).not.toHaveBeenCalled()
    },
  )

  it.each(ESPACOS_PREMIADOS_ATIVOS)('%s (ativo): o botão do premiado aparece', (espaco) => {
    quemPodeVer()
    render(<EspacoDeAnuncio espaco={espaco} formato="premiado" />)
    expect(screen.getByRole('button', { name: /Ver um anúncio/ })).toBeTruthy()
  })
})

describe('o intersticial e a âncora no provedor real: sempre com saída', () => {
  /* Cada intersticial mostrado grava a hora; o próximo teste começa fora do intervalo. */
  beforeEach(() => localStorage.removeItem('babel.anuncios.ultimoIntersticial'))

  it.each(['intersticial', 'ancora'] as const)('%s: "Fechar" no topo chama aoFechar', (espaco) => {
    quemPodeVer()
    const aoFechar = vi.fn()
    render(
      <EspacoDeAnuncio
        espaco={espaco}
        formato={espaco === 'ancora' ? 'nativo' : 'intersticial'}
        pausa="fim_de_rodada"
        aoFechar={aoFechar}
      />,
    )
    expect(iframes()).toHaveLength(1)
    preencher(iframes()[0]) // a âncora fica invisível até o anúncio vir; o intersticial já abre preenchido
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  it('a âncora é uma faixa baixa (320 × 50)', () => {
    quemPodeVer()
    render(<EspacoDeAnuncio espaco="ancora" formato="nativo" pausa="fim_de_rodada" aoFechar={() => undefined} />)
    const [f] = iframes()
    expect([f.getAttribute('width'), f.getAttribute('height')]).toEqual(['320', '50'])
  })

  it('quadro vazio: o espaço some e aoFechar é chamado (ninguém fica parado na frente do nada)', async () => {
    quemPodeVer()
    const aoFechar = vi.fn()
    const { container } = render(
      <EspacoDeAnuncio espaco="intersticial" formato="intersticial" pausa="fim_de_rodada" aoFechar={aoFechar} />,
    )
    const [f] = iframes()
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: ORIGEM,
          source: f.contentWindow,
          data: { tipo: 'frasy:anuncio', evento: 'vazio' },
        }),
      )
    })
    expect(container.innerHTML).toBe('')
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })
})

describe('ligar.ts: o provedor real só existe num build com a origem de anúncios, e nunca a do app', () => {
  it('configDosAnuncios exige origem https (ou localhost) e recusa a origem do próprio app (R35)', async () => {
    const { configDosAnuncios } = await import('../src/lib/anuncios/ligar')
    const app = 'https://frasy.com.br'
    expect(configDosAnuncios({}, app)).toBeNull()
    expect(configDosAnuncios({ VITE_ANUNCIOS_ORIGEM: 'http://ads.frasy.com.br' }, app)).toBeNull()
    expect(configDosAnuncios({ VITE_ANUNCIOS_ORIGEM: `${ORIGEM}/x/` }, app)).toEqual({ origem: ORIGEM })
    expect(configDosAnuncios({ VITE_ANUNCIOS_ORIGEM: 'https://frasy.com.br/anuncios/' }, app)).toBeNull()
    // o padrão compara com a origem da página em que o app está
    expect(configDosAnuncios({ VITE_ANUNCIOS_ORIGEM: window.location.origin })).toBeNull()
  })

  it('sem a variável no build, nada é registrado', async () => {
    registrarProvedorDeAnuncios(null)
    const { ligarProvedorDeAnuncios } =
      await vi.importActual<typeof import('../src/lib/anuncios/ligar')>('../src/lib/anuncios/ligar')
    const { provedorDeAnuncios } = await import('../src/lib/anuncios/provedor')
    expect(await ligarProvedorDeAnuncios()).toBe(false)
    expect(provedorDeAnuncios()).toBeNull()
  })
})

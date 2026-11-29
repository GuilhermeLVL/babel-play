// @vitest-environment jsdom
/**
 * ARMAZÉNS DO APARELHO QUE SÃO DA CONTA (pendências da auditoria `docs/auditoria/2026-11-25-dados-locais-por-conta.md`):
 * Meus livros, memória de tradução, desenhos, cosméticos da galeria, marcadores de gamificação, foto e avatar.
 * Cada conjunto é conferido em: conta -> conta, recarga com outra conta, sair, "esquecer este navegador" e o visitante
 * que entra numa conta (fica pendente até a pessoa escolher "trazer" ou "apagar").
 */
import 'fake-indexeddb/auto'

import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/lib/supabase', () => ({
  supabase: { auth: { signOut: vi.fn(async () => ({})) } },
  authRequired: true,
  carregarSupabase: async () => ({ auth: { signOut: vi.fn(async () => ({})) } }),
}))

import { limparTudo } from '../src/data/efemero/store'
import {
  _lerMarcador,
  apagarDadosDoVisitante,
  CHAVE_DO_DONO,
  CONJUNTOS,
  EVENTO_DE_ARMAZENS_LIMPOS,
  temDadosDoVisitante,
  trazerDadosDoVisitante,
  visitantePendente,
} from '../src/lib/armazensDoAparelhoDaConta'
import {
  _aguardarGuarda,
  _reiniciarGuardaDosArmazensLocais,
  iniciarGuardaDosArmazensLocais,
} from '../src/lib/guardaDosArmazensLocais'
import { _reiniciarIdentidade, definirDonoDaConta, definirIdentidade } from '../src/lib/identidade'
import { guardarMeuLivro, lerMeusLivros } from '../src/lib/livros/meusLivros'

/* Espera a guarda terminar de fato (antes: 40 ms fixos, que sob carga não bastavam e deixavam a conferência ler o
   armazém antes da limpeza acabar). O `setTimeout(0)` deixa os eventos e as transações já enfileirados correrem. */
const espera = async () => {
  await new Promise((r) => setTimeout(r, 0))
  await _aguardarGuarda()
  await new Promise((r) => setTimeout(r, 0))
}
const entrar = (id: string) => {
  definirDonoDaConta(id)
  definirIdentidade('conta')
}
const sair = () => {
  definirDonoDaConta(null)
  definirIdentidade('anonimo')
}

const guardarNoBanco = (nome: string, loja: string): Promise<void> =>
  new Promise((ok, falha) => {
    const r = indexedDB.open(nome, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(loja)
    r.onsuccess = () => {
      const tx = r.result.transaction(loja, 'readwrite')
      tx.objectStore(loja).put({ x: 1 }, 'k')
      tx.oncomplete = () => {
        r.result.close()
        ok()
      }
      tx.onerror = () => falha(tx.error)
    }
    r.onerror = () => falha(r.error)
  })

const linhasNoBanco = async (nome: string, loja: string): Promise<number> => {
  /* Não abre o que não existe: abrir criaria o banco vazio e sujaria o que o teste confere. */
  if (!(await indexedDB.databases()).some((d) => d.name === nome)) return 0
  return new Promise((ok) => {
    const r = indexedDB.open(nome)
    r.onerror = () => ok(-1)
    r.onsuccess = () => {
      const db = r.result
      if (!db.objectStoreNames.contains(loja)) {
        db.close()
        return ok(0)
      }
      const c = db.transaction(loja).objectStore(loja).count()
      c.onsuccess = () => {
        db.close()
        ok(c.result)
      }
    }
  })
}

const nomesDeBancos = async () => (await indexedDB.databases()).map((d) => d.name)

/** Um exemplo de cada conjunto: o que gravar e como saber se ainda está lá. */
interface Caso {
  conjunto: string
  gravar(): Promise<void>
  existe(): Promise<boolean>
  banco?: string
}

const casos: Caso[] = [
  {
    conjunto: 'meus-livros',
    gravar: async () => {
      guardarMeuLivro({ id: 'meu-1', titulo: 'Segredo da A', origem: 'arquivo' })
      localStorage.setItem('leitor:posicao:meu-1', '{}')
      await guardarNoBanco('frasy-livros', 'conteudo')
    },
    existe: async () =>
      lerMeusLivros().length > 0 ||
      localStorage.getItem('frasy.livros.meus.v1') !== null ||
      localStorage.getItem('leitor:posicao:meu-1') !== null ||
      (await linhasNoBanco('frasy-livros', 'conteudo')) > 0,
    banco: 'frasy-livros',
  },
  {
    conjunto: 'memória de tradução',
    gravar: () => guardarNoBanco('babel-memoria-de-traducao', 'traducoes'),
    existe: async () => (await linhasNoBanco('babel-memoria-de-traducao', 'traducoes')) > 0,
    banco: 'babel-memoria-de-traducao',
  },
  {
    conjunto: 'desenhos por sessão',
    gravar: async () => {
      localStorage.setItem('babel.desenho.sessao:s1', '{}')
      await guardarNoBanco('babel-desenhos', 'sessoes')
    },
    existe: async () =>
      localStorage.getItem('babel.desenho.sessao:s1') !== null ||
      (await linhasNoBanco('babel-desenhos', 'sessoes')) > 0,
    banco: 'babel-desenhos',
  },
  {
    conjunto: 'cosméticos da galeria',
    gravar: async () => {
      localStorage.setItem('babel.perfis', '["x"]')
      localStorage.setItem('babel.croma_equipado', 'ouro')
    },
    existe: async () =>
      localStorage.getItem('babel.perfis') !== null || localStorage.getItem('babel.croma_equipado') !== null,
  },
  {
    conjunto: 'marcadores de gamificação',
    gravar: async () => {
      localStorage.setItem('babel.conquistas', '["a"]')
      localStorage.setItem('babel.recompensas_vistas', '["r"]')
    },
    existe: async () =>
      localStorage.getItem('babel.conquistas') !== null || localStorage.getItem('babel.recompensas_vistas') !== null,
  },
  {
    conjunto: 'foto e avatar',
    gravar: async () => {
      localStorage.setItem('babel.fotoDoPerfil.A', 'data:image/jpeg;base64,AA')
      localStorage.setItem('frasy.avatar.miniatura.A', 'data:image/png;base64,AA')
      await guardarNoBanco('frasy-avatar', 'receitas')
    },
    existe: async () =>
      localStorage.getItem('babel.fotoDoPerfil.A') !== null ||
      localStorage.getItem('frasy.avatar.miniatura.A') !== null ||
      (await linhasNoBanco('frasy-avatar', 'receitas')) > 0,
    banco: 'frasy-avatar',
  },
  {
    conjunto: 'minutos da medição de uso',
    gravar: async () => {
      localStorage.setItem('babel.medicao.ao-vivo', '{"2026-11-27":1800000}')
    },
    existe: async () => localStorage.getItem('babel.medicao.ao-vivo') !== null,
  },
  {
    conjunto: 'contador de Ao vivo e ganhos do dia',
    gravar: async () => {
      localStorage.setItem('babel.minutos-ao-vivo', '{"dia":"2026-11-28","usadoMs":600000}')
    },
    existe: async () => localStorage.getItem('babel.minutos-ao-vivo') !== null,
  },
  {
    conjunto: 'letra da legenda flutuante v2',
    gravar: async () => {
      localStorage.setItem('frasy.legendaFlutuanteV2', '{"escala":1.2}')
    },
    existe: async () => localStorage.getItem('frasy.legendaFlutuanteV2') !== null,
  },
]

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
  localStorage.clear()
  _reiniciarIdentidade()
  _reiniciarGuardaDosArmazensLocais()
})
afterEach(() => {
  _reiniciarGuardaDosArmazensLocais()
  _reiniciarIdentidade()
})

describe('os conjuntos cobrem o que a auditoria deixou pendente', () => {
  it('cada armazém pendente tem um conjunto', () => {
    expect(CONJUNTOS.map((c) => c.nome).sort()).toEqual(
      [
        'anotacoes-da-leitura',
        'estudo-e-ranking',
        'cosmeticos-da-galeria',
        'desenhos',
        'foto-e-avatar',
        'marcadores-de-gamificacao',
        'medicao-de-uso',
        'minutos-ao-vivo',
        'meus-livros',
        'memoria-de-traducao',
        'legenda-flutuante-v2',
      ].sort(),
    )
  })
})

describe.each(casos)('$conjunto', (c) => {
  it('conta -> conta: a B não vê o que a A guardou', async () => {
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    await c.gravar()
    expect(await c.existe()).toBe(true)
    definirDonoDaConta('B')
    await espera()
    expect(await c.existe()).toBe(false)
    expect(_lerMarcador()).toBe('B')
  })

  it('recarga com outra conta: o que a A deixou sai na partida, sem ninguém abrir a tela', async () => {
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    await c.gravar()
    // recarrega: o disco fica, o módulo de identidade e a guarda nascem de novo
    _reiniciarIdentidade()
    _reiniciarGuardaDosArmazensLocais()
    entrar('B')
    iniciarGuardaDosArmazensLocais()
    await espera()
    expect(await c.existe()).toBe(false)
  })

  it('recarga com a MESMA conta: o que é dela continua', async () => {
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    await c.gravar()
    _reiniciarIdentidade()
    _reiniciarGuardaDosArmazensLocais()
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    expect(await c.existe()).toBe(true)
  })

  it('sair apaga; entrar de novo não traz nada', async () => {
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    await c.gravar()
    sair()
    await espera()
    expect(await c.existe()).toBe(false)
    entrar('A')
    await espera()
    expect(await c.existe()).toBe(false)
  })

  it('"esquecer este navegador" destrói o banco e as chaves, mesmo com o conjunto de outra conta', async () => {
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    await c.gravar()
    await limparTudo()
    expect(await c.existe()).toBe(false)
    if (c.banco) expect(await nomesDeBancos()).not.toContain(c.banco)
  })
})

describe('a guarda não cria banco onde ninguém gravou nada', () => {
  it('iniciar, trocar de conta e sair não deixam nenhum banco IndexedDB', async () => {
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    definirDonoDaConta('B')
    await espera()
    sair()
    await espera()
    expect(await nomesDeBancos()).toEqual([])
  })
})

describe('dado de antes da regra (sem marcador)', () => {
  it('é adotado por quem está aqui na primeira abertura, e depois a regra vale', async () => {
    localStorage.setItem('babel.perfis', '["x"]')
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    expect(localStorage.getItem('babel.perfis')).not.toBeNull()
    expect(_lerMarcador()).toBe('A')
    definirDonoDaConta('B')
    await espera()
    expect(localStorage.getItem('babel.perfis')).toBeNull()
  })

  it('sem dono conhecido (identidade carregando) a guarda não mexe em nada', async () => {
    localStorage.setItem(CHAVE_DO_DONO, 'A')
    localStorage.setItem('babel.perfis', '["x"]')
    definirIdentidade('conta') // conta sem id informado ainda: não se sabe de quem é
    iniciarGuardaDosArmazensLocais()
    await espera()
    expect(localStorage.getItem('babel.perfis')).not.toBeNull()
  })
})

describe('o visitante que entra numa conta: fica pendente até a pessoa escolher', () => {
  const comoVisitante = async () => {
    definirIdentidade('anonimo')
    iniciarGuardaDosArmazensLocais()
    await espera()
    localStorage.setItem('babel.perfis', '["do visitante"]')
    guardarMeuLivro({ id: 'meu-v', titulo: 'Livro do visitante', origem: 'arquivo' })
    await guardarNoBanco('frasy-livros', 'conteudo')
    expect(_lerMarcador()).toBe('anonimo')
  }

  it('ao entrar, nada é apagado nem adotado sozinho, e o aviso aparece', async () => {
    await comoVisitante()
    entrar('A')
    await espera()
    expect(localStorage.getItem('babel.perfis')).not.toBeNull()
    expect(_lerMarcador()).toBe('anonimo')
    expect(visitantePendente()).toBe(true)
    expect(await temDadosDoVisitante()).toBe(true)
  })

  it('"trazer para esta conta": passa a ser da conta e some quando ela sai', async () => {
    await comoVisitante()
    entrar('A')
    await espera()
    trazerDadosDoVisitante()
    expect(_lerMarcador()).toBe('A')
    expect(visitantePendente()).toBe(false)
    expect(localStorage.getItem('babel.perfis')).not.toBeNull()
    sair()
    await espera()
    expect(localStorage.getItem('babel.perfis')).toBeNull()
    expect(await linhasNoBanco('frasy-livros', 'conteudo')).toBe(0)
  })

  it('"apagar": tudo o que o visitante deixou sai, inclusive o conteúdo dos livros, e a lista na tela', async () => {
    await comoVisitante()
    expect(lerMeusLivros()).toHaveLength(1)
    entrar('A')
    await espera()
    const limpou = vi.fn()
    window.addEventListener(EVENTO_DE_ARMAZENS_LIMPOS, limpou)
    await apagarDadosDoVisitante()
    window.removeEventListener(EVENTO_DE_ARMAZENS_LIMPOS, limpou)
    expect(limpou).toHaveBeenCalled()
    expect(localStorage.getItem('babel.perfis')).toBeNull()
    expect(lerMeusLivros()).toHaveLength(0)
    expect(await linhasNoBanco('frasy-livros', 'conteudo')).toBe(0)
    expect(await temDadosDoVisitante()).toBe(false)
    expect(_lerMarcador()).toBe('A')
  })

  it('"agora não": a conta sai com a escolha pendente e o conjunto inteiro sai (fail-closed)', async () => {
    await comoVisitante()
    entrar('A')
    await espera()
    sair()
    await espera()
    expect(_lerMarcador()).toBe('anonimo')
    expect(localStorage.getItem('babel.perfis')).toBeNull()
    expect(await linhasNoBanco('frasy-livros', 'conteudo')).toBe(0)
  })

  it('a foto e o avatar da conta (por usuário) saem ao sair, mesmo com o visitante pendente', async () => {
    await comoVisitante()
    entrar('A')
    await espera()
    localStorage.setItem('babel.fotoDoPerfil.A', 'data:image/jpeg;base64,AA')
    sair()
    await espera()
    expect(localStorage.getItem('babel.fotoDoPerfil.A')).toBeNull()
  })

  it('sem nada do visitante, não há aviso', async () => {
    definirIdentidade('anonimo')
    iniciarGuardaDosArmazensLocais()
    await espera()
    entrar('A')
    await espera()
    expect(await temDadosDoVisitante()).toBe(false)
  })

  it('o visitante que só abriu o app: a conta adota, e o que ela grava depois não faz o aviso aparecer', async () => {
    definirIdentidade('anonimo')
    iniciarGuardaDosArmazensLocais()
    await espera()
    localStorage.setItem('babel.presenca_dia', '2026-11-25')
    localStorage.setItem('babel.nivel_visto', '1')
    entrar('A')
    await espera()
    expect(_lerMarcador()).toBe('A')
    localStorage.setItem('babel.conquistas', '[]')
    expect(visitantePendente()).toBe(false)
    expect(await temDadosDoVisitante()).toBe(false)
  })
})

describe('o que a conta grava com a escolha do visitante pendente não fica para a próxima pessoa', () => {
  const comoVisitanteEConta = async () => {
    definirIdentidade('anonimo')
    iniciarGuardaDosArmazensLocais()
    await espera()
    localStorage.setItem('babel.perfis', '["do visitante"]')
    await guardarNoBanco('frasy-livros', 'conteudo')
    entrar('A')
    await espera()
    expect(visitantePendente()).toBe(true)
  }

  it('A grava sem escolher, sai, e a B não vê nada da A (nem o visitante fica misturado)', async () => {
    await comoVisitanteEConta()
    localStorage.setItem('babel.conquistas', '["segredo da A"]')
    localStorage.setItem('leitor:recentes', '["livro-da-A"]')
    localStorage.setItem('frasy.avatar.receita.A', '{"da":"A"}')
    sair()
    await espera()
    entrar('B')
    await espera()
    expect(localStorage.getItem('babel.conquistas')).toBeNull()
    expect(localStorage.getItem('leitor:recentes')).toBeNull()
    expect(localStorage.getItem('frasy.avatar.receita.A')).toBeNull()
    expect(localStorage.getItem('babel.perfis')).toBeNull()
    expect(await linhasNoBanco('frasy-livros', 'conteudo')).toBe(0)
  })

  it('o que a A grava num banco (linha nova) também sai quando ela sai', async () => {
    await comoVisitanteEConta()
    await guardarNoBanco('babel-memoria-de-traducao', 'traducoes')
    sair()
    await espera()
    expect(await linhasNoBanco('babel-memoria-de-traducao', 'traducoes')).toBe(0)
    expect(await linhasNoBanco('frasy-livros', 'conteudo')).toBe(0)
  })

  it('troca de conta com a escolha pendente: a B não vê o que a A gravou', async () => {
    await comoVisitanteEConta()
    localStorage.setItem('babel.conquistas', '["segredo da A"]')
    definirDonoDaConta('B')
    await espera()
    expect(localStorage.getItem('babel.conquistas')).toBeNull()
  })

  it('a A grava SEM mudar a contagem (sobrescreve um registro): o dado dela também não vaza', async () => {
    await comoVisitanteEConta()
    await new Promise<void>((ok, falha) => {
      const r = indexedDB.open('frasy-livros')
      r.onsuccess = () => {
        const tx = r.result.transaction('conteudo', 'readwrite')
        tx.objectStore('conteudo').put({ x: 'segredo da A' }, 'k')
        tx.oncomplete = () => {
          r.result.close()
          ok()
        }
        tx.onerror = () => falha(tx.error)
      }
    })
    localStorage.setItem('babel.perfis', '["segredo da A"]')
    sair()
    await espera()
    entrar('B')
    await espera()
    expect(localStorage.getItem('babel.perfis')).toBeNull()
    expect(await linhasNoBanco('frasy-livros', 'conteudo')).toBe(0)
  })

  it('"Guardar na conta": nada se perde, e o conjunto sai só quando a conta sai (como antes)', async () => {
    await comoVisitanteEConta()
    localStorage.setItem('babel.conquistas', '["da A"]')
    trazerDadosDoVisitante()
    expect(_lerMarcador()).toBe('A')
    await espera()
    expect(localStorage.getItem('babel.perfis')).not.toBeNull()
    expect(localStorage.getItem('babel.conquistas')).not.toBeNull()
    expect(await linhasNoBanco('frasy-livros', 'conteudo')).toBeGreaterThan(0)
    sair()
    await espera()
    expect(localStorage.getItem('babel.perfis')).toBeNull()
  })
})

describe('chaves por conta do avatar e do leitor', () => {
  it.each([
    'frasy.avatar.receita.u1',
    'frasy.avatar.sinais.marcacoes',
    'leitor:recentes',
    'leitor:narracao:sessao:s1',
    'leitor:migrou:s1',
    'readingAnnotations:x',
    'babel.apelido',
    'babel.rank_enviado',
    'frasy.leituraAtiva.lidos',
    'frasy.anki.perfis.v1',
    'revisao.cenasJuntadas',
    'curadoria.mantidas',
    'babel.vistas.baralho',
    'babel.precisoes.jogo1',
    'ichat_avaliacoes',
    'frasy.leituraAtiva.rascunho.t1.escrita',
  ])('%s sai quando outra conta entra', async (chave) => {
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    localStorage.setItem(chave, 'x')
    definirDonoDaConta('B')
    await espera()
    expect(localStorage.getItem(chave)).toBeNull()
  })

  it.each(['frasy.avatar.modo.livro.ligado', 'frasy.avatar.interprete.tamanho', 'leitor:perfil'])(
    '%s é preferência do aparelho e fica',
    async (chave) => {
      entrar('A')
      iniciarGuardaDosArmazensLocais()
      await espera()
      localStorage.setItem(chave, 'x')
      definirDonoDaConta('B')
      await espera()
      expect(localStorage.getItem(chave)).toBe('x')
    },
  )
})

describe('"Meus livros": a lista na memória se esquece quando o conjunto é apagado', () => {
  it('sair esvazia a lista que a tela lê', async () => {
    entrar('A')
    iniciarGuardaDosArmazensLocais()
    await espera()
    guardarMeuLivro({ id: 'meu-1', titulo: 'Segredo da A', origem: 'arquivo' })
    expect(lerMeusLivros()).toHaveLength(1)
    sair()
    await espera()
    expect(lerMeusLivros()).toHaveLength(0)
  })
})

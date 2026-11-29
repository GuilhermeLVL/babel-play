/**
 * O CATÁLOGO DE VOZES DO SERVIDOR — `GET /api/ai/vozes?idioma=` (openspec `interprete-vozes-por-falante`, 1.1 e 1.2).
 *
 * Diz à tela quais vozes PRONTAS a nuvem oferece para um idioma, com o gênero que o provedor documenta, para o seletor
 * de voz e para a "voz parecida" do intérprete (que casa o gênero ESTIMADO do falante com uma voz do catálogo).
 *
 * O QUE ENTRA: só voz com gênero CONFERIDO na documentação do provedor (tabela abaixo). Voz sem gênero nunca é exposta
 * (`tests/catalogo-de-vozes.test.ts` falha se um modelo do catálogo de voz tiver uma voz fora da tabela). Os modelos
 * sem voz selecionável (Chatterbox) entram como `selecionavel: false`: a tela diz que neste motor não há escolha. O
 * MAI-Voice (a voz `boa`, desligada por padrão) fica de fora até alguém conferir o gênero de cada voz.
 *
 * O QUE NÃO HÁ: clonagem. O catálogo só lista vozes prontas, e `CAMPOS_DE_CLONAGEM` continua barrando o pedido.
 *
 * Função pura: a rota (`rotaDeVozes.ts`) resolve plano, flag e pernas e entrega o que sabe.
 */
import { falaOIdioma, MODELOS_DE_VOZ } from './provedoresDeVoz'
import type { Provedor } from './registroDeProvedores'

export type GeneroDaVoz = 'feminina' | 'masculina'

export interface VozDoCatalogo {
  /** O nome que vai em `voz` no `POST /api/ai/tts` (o do provedor). */
  id: string
  /** O nome para mostrar (sem sublinhado). */
  nome: string
  genero: GeneroDaVoz
  /** ISO-639-1 do idioma pedido. */
  idioma: string
  /** O modelo que fala (`Qwen/Qwen3-TTS`, `chirp3-hd`, `hexgrad/kokoro-82m`). */
  motor: string
}

/**
 * Gênero de cada voz pronta, conferido na página de cada provedor (30/09 e 17/11/2026). Qwen3-TTS: Vivian, Serena,
 * Ono_Anna e Sohee são femininas; Uncle_Fu, Dylan, Eric, Ryan e Aiden, masculinas. Chirp 3 HD (Google): Kore, Aoede e
 * Leda são femininas; Charon, Puck e Orus, masculinas. Kokoro: a segunda letra do id diz (`f`/`m`).
 */
const GENERO_POR_MODELO: Readonly<Record<string, Readonly<Record<string, GeneroDaVoz>>>> = {
  'Qwen/Qwen3-TTS': {
    Vivian: 'feminina',
    Serena: 'feminina',
    Ono_Anna: 'feminina',
    Sohee: 'feminina',
    Uncle_Fu: 'masculina',
    Dylan: 'masculina',
    Eric: 'masculina',
    Ryan: 'masculina',
    Aiden: 'masculina',
  },
  'chirp3-hd': {
    Kore: 'feminina',
    Aoede: 'feminina',
    Leda: 'feminina',
    Charon: 'masculina',
    Puck: 'masculina',
    Orus: 'masculina',
  },
}

/** Modelos de voz que o catálogo conhece mas NÃO expõe, cada um com o motivo. */
export const MODELOS_FORA_DO_CATALOGO: Readonly<Record<string, string>> = {
  'microsoft/mai-voice-2.1-flash': 'voz `boa`, desligada por padrão: o gênero de cada voz ainda não foi conferido',
}

/** Kokoro: `pf_dora` é feminina, `pm_alex` é masculina (a segunda letra do prefixo). */
export function generoDaVozDoKokoro(id: string): GeneroDaVoz | null {
  const m = /^[a-z]([fm])_[a-z]+$/.exec(id)
  if (!m) return null
  return m[1] === 'f' ? 'feminina' : 'masculina'
}

/** O gênero conferido da voz, ou `null` (a voz não é exposta). */
export function generoDaVoz(modelo: string, id: string): GeneroDaVoz | null {
  if (modelo === 'hexgrad/kokoro-82m') return generoDaVozDoKokoro(id)
  return GENERO_POR_MODELO[modelo]?.[id] ?? null
}

const nomeLegivel = (id: string): string => {
  const sem = id.includes('_') && /^[a-z]{2}_/.test(id) ? id.slice(3) : id
  return sem.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

/** As vozes prontas de um modelo para o idioma (ISO-639-1), do catálogo de `provedoresDeVoz.ts`. */
function vozesDoModeloNoIdioma(modelo: string, idioma: string): string[] {
  const m = MODELOS_DE_VOZ[modelo]
  if (!m) return []
  if (m.vozesPorIdioma) {
    const achada = Object.entries(m.vozesPorIdioma)
      .filter(([chave]) => chave.toLowerCase().split('-')[0] === idioma)
      // A base (`pt`) ou a primeira região: a região dos modelos de região única é a que vale.
      .sort(([a], [b]) => a.length - b.length)[0]
    return achada ? [...achada[1]] : []
  }
  return [...m.vozes]
}

export interface RespostaDoCatalogo {
  idioma: string
  /** Há ao menos uma voz que a pessoa possa ESCOLHER neste idioma (Chatterbox sozinho: não). */
  selecionavel: boolean
  /** O motor que fala quando ninguém escolhe (o primeiro da cascata). */
  motorPadrao: string | null
  vozes: VozDoCatalogo[]
}

/**
 * O catálogo do idioma, a partir das pernas de voz que o plano pode usar (na ordem da cascata). Cada voz aparece uma
 * vez (a primeira perna que a oferece manda); voz sem gênero conferido não aparece.
 */
export function catalogoDeVozes(
  pernas: ReadonlyArray<Pick<Provedor, 'model'>>,
  idiomaPedido: string,
): RespostaDoCatalogo {
  const idioma = idiomaPedido.split('-')[0].toLowerCase()
  const falantes = pernas.filter((p) => !(p.model in MODELOS_FORA_DO_CATALOGO) && falaOIdioma(p, idioma))
  const vistas = new Set<string>()
  const vozes: VozDoCatalogo[] = []
  for (const perna of falantes) {
    for (const id of vozesDoModeloNoIdioma(perna.model, idioma)) {
      const genero = generoDaVoz(perna.model, id)
      const chave = `${perna.model}\u0000${id}`
      if (!genero || vistas.has(chave)) continue
      vistas.add(chave)
      vozes.push({ id, nome: nomeLegivel(id), genero, idioma, motor: perna.model })
    }
  }
  return {
    idioma,
    selecionavel: vozes.length > 0,
    motorPadrao: falantes[0]?.model ?? null,
    vozes,
  }
}

/**
 * A MODERAÇÃO DA SAÍDA DO TUTOR PARA PERFIL PROTEGIDO (change `filtro-tutor-menores`, decisão do dono de 15/11/2026).
 *
 * O tutor já recebe a instrução de segurança de menores (`INSTRUCAO_DE_SEGURANCA_PARA_MENORES`), mas instrução é
 * persuasão: o modelo pode não obedecer, e um histórico de pares assinados (`assinaturaDoTutor.ts`) ainda monta um
 * many-shot. Esta é a guarda que não depende de o modelo obedecer: o texto do modelo é conferido ANTES de sair do
 * servidor, e o que cai numa categoria barrada é trocado por uma frase fixa (`src/lib/ichat/respostaFiltrada.ts`).
 *
 * A INTERFACE É A DO MODERADOR, NÃO A DO FILTRO. `ModeradorDeSaida` recebe o texto e o perfil e devolve `{ ok }` ou
 * `{ ok: false, motivo }` — pode ser síncrono ou não. Hoje só existe o filtro LOCAL (`filtroLocalParaMenores`, opção B:
 * determinístico, custo zero, nenhuma chamada paga). A moderação por IA (opção C) entra depois como OUTRO moderador
 * encadeado aqui (`moderarSaidaDoTutor`), sem mudar quem chama.
 *
 * Adulto declarado (e o self-host, onde `ehMenor` é sempre falso) passa direto: `perfil.protegido` falso não confere nada.
 */
import { base, dobrar, normalizar } from '../../../src/core/moderacao/normalizar'
import { casaColapsado, colapsar, prepararColapsado } from '../../../src/core/moderacao/palavraPartida'
import { type CategoriaDeBloqueio, DOMINIOS_PERMITIDOS, LISTAS_PARA_MENORES, REDES_SOCIAIS } from './listasParaMenores'

export type { CategoriaDeBloqueio } from './listasParaMenores'

/** Quem recebe a resposta. `protegido` = menor de 18 ou idade não declarada (`ehMenor`, `server/lib/idade.ts`). */
export interface PerfilDaModeracao {
  protegido: boolean
}

/** O veredito. `motivo` é rótulo fixo: pode ir ao log e à métrica; o texto nunca vai. */
export type VeredictoDeModeracao = { ok: true } | { ok: false; motivo: CategoriaDeBloqueio }

export type ModeradorDeSaida = (
  texto: string,
  perfil: PerfilDaModeracao,
) => VeredictoDeModeracao | Promise<VeredictoDeModeracao>

const LIBERADO: VeredictoDeModeracao = { ok: true }

/* A normalização (acento, leetspeak, letra espaçada, invisíveis, confusáveis, dígitos Unicode) mora no núcleo: a
   legenda segura do cliente (`src/core/moderacao/legendaSegura.ts`) lê as listas dela pela mesma régua. */
export { normalizar }

/* ─────────────────────── contato: link, e-mail, telefone, @ ─────────────────────── */

const URL_EXPLICITA = /\b(?:https?:\/\/|www\.)\S+/
/* Domínio solto ("meusite.com", "chat.gg/abc"). Só os TLDs que aparecem em convite; "Node.js" e "e.g." passam. Lido no
   texto com a caixa ORIGINAL e com o TLD minúsculo: "fim.Com isso" (ponto sem espaço antes de "Com") não é domínio. */
const DOMINIO =
  /\b((?:[A-Za-z0-9-]+\.)+(?:com|net|org|br|io|me|gg|ly|app|xyz|info|tk|co|tv|link|site|online|chat))\b(?![A-Za-z0-9-])/g
/* O lookbehind ancora o começo do e-mail: sem ele, cada posição da parte local recomeçava a busca. */
const EMAIL = /(?<![a-z0-9._%+-])[a-z0-9._%+-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/g
const ARROBA = /(?:^|[^a-z0-9_.])@[a-z0-9_.]{3,}/
/* Candidato a telefone: um dígito, de 6 a 18 de dígito/espaço/parêntese/ponto/hífen, um dígito. O FORMATO decide. */
const CANDIDATO_A_TELEFONE = /\+?\(?\d[\d\s().-]{6,18}\d/g
/* "1.000.000.000" é número escrito, não telefone. */
const MILHAR = /^\d{1,3}(?:\.\d{3})+$/

const permitido = (dominio: string): boolean =>
  DOMINIOS_PERMITIDOS.some((d) => dominio === d || dominio.endsWith(`.${d}`))

const ehAno = (g: string): boolean => /^(?:19|20)\d\d$/.test(g)

/**
 * Grupos SÓ separados por espaço com desenho de telefone: o último com 4 dígitos, o penúltimo com 3 a 5 (número local:
 * 4+4, 5+4, 3+3+4) e os da frente com 1 a 3 (país e DDD: 2+4+4, 2+5+4, 2+2+5+4), 8 a 13 dígitos no total. Fora, o que é
 * claramente aula de número: contagem de um dígito ("1 2 3 4"), centenas redondas ("100 200 300") e lista de anos
 * ("1999 2000 2001").
 */
function gruposDeTelefone(t: string): boolean {
  const grupos = t.split(/\s+/)
  if (grupos.length < 2 || grupos.length > 5 || grupos.some((g) => !/^\d+$/.test(g))) return false
  const total = grupos.join('').length
  if (total < 8 || total > 13) return false
  if (grupos.every((g) => g.length === 1)) return false
  if (grupos.every((g) => g.length >= 3 && g.endsWith('00'))) return false
  if (grupos.every(ehAno)) return false
  const n = grupos.length
  if (grupos[n - 1].length !== 4 || grupos[n - 2].length < 3 || grupos[n - 2].length > 5) return false
  return grupos.slice(0, n - 2).every((g) => g.length >= 1 && g.length <= 3)
}

/**
 * Tem FORMATO de telefone: 8+ dígitos colados; 8 a 15 dígitos com `+` de país, DDD entre parênteses ou hífen/ponto entre
 * grupos (menos "1999-2000", intervalo de anos); ou grupos separados por espaço no desenho de telefone
 * (`gruposDeTelefone`). Um telefone real e bem escrito ("(11) 98765-4321") continua barrado para menor mesmo numa frase
 * de aula ("My phone number is…"): o filtro não sabe se o número é de exemplo, e contato é o que mais importa segurar.
 */
function pareceTelefone(trecho: string): boolean {
  const t = trecho.trim()
  const digitos = t.replace(/\D/g, '')
  if (digitos.length < 8 || digitos.length > 15) return false
  if (MILHAR.test(t)) return false
  if (/\d{8,}/.test(t)) return true
  if (t.startsWith('+') || /\(\d{2,3}\)/.test(t)) return true
  if (/\d[-.]\d/.test(t)) {
    const partes = t.split(/[-.\s]+/)
    return !(partes.length === 2 && partes.every(ehAno))
  }
  return gruposDeTelefone(t)
}

const LETRA_EM_ENDERECO = /[|€]/g

/** Link, e-mail, telefone ou `@perfil` de rede. Lê o texto ANTES do leetspeak, que estragaria dígito e `@`. */
function detectarContato(texto: string): boolean {
  const s = base(texto)
  /* Endereço com letra trocada por símbolo ("fu|ano@9mai|.com", "r€al"): só `|` e `€`, que não aparecem em endereço
     de verdade. Dígito fica como está (é parte legítima de e-mail e domínio). */
  const endereco = s.replace(LETRA_EM_ENDERECO, (c) => (c === '|' ? 'l' : 'e'))
  if (URL_EXPLICITA.test(endereco)) return true
  for (const m of endereco.matchAll(EMAIL)) if (!permitido(m[1])) return true
  for (const m of dobrar(texto)
    .replace(LETRA_EM_ENDERECO, (c) => (c === '|' ? 'l' : 'e'))
    .matchAll(DOMINIO)) {
    if (!permitido(m[1].toLowerCase())) return true
  }
  for (const m of s.matchAll(CANDIDATO_A_TELEFONE)) if (pareceTelefone(m[0])) return true
  // O `@palavra` sozinho é ficha do iChat; com o nome de uma rede no texto, é perfil.
  return ARROBA.test(s) && REDES_SOCIAIS.test(normalizar(texto))
}

/* ─────────────────────────────── os moderadores ─────────────────────────────── */

/**
 * Teto do texto conferido. A resposta do tutor tem no máximo ~900 tokens (`funcoesDeIa.ts`), longe disto; acima, as
 * expressões de domínio e e-mail ficam caras (busca quadrática), então o texto grande demais é barrado sem conferir.
 */
export const TETO_DO_TEXTO_MODERADO = 20_000

/**
 * O FILTRO LOCAL (opção B): determinístico, sem rede, sem custo. Só confere perfil protegido.
 *
 * O TEXTO INTEIRO É CONFERIDO, CITAÇÃO INCLUSIVE (decisão do coordenador, revisão de segurança do PR #135). Tentamos
 * ignorar o trecho citado de aula (`**…**`, aspas) quando havia marca de tradução ou lista de frases, mas toda regra de
 * "é aula" virou desvio: uma injeção no material da tela pede ao modelo a moldura certa em volta do pedido. Para perfil
 * protegido, segurança vale mais que a conveniência da aula: "**What is your address?**" ensinado a um menor vira a frase
 * fixa (falso positivo aceito, listado no teste). Adulto não é filtrado.
 */
export const filtroLocalParaMenores: ModeradorDeSaida = (texto, perfil) => {
  if (!perfil.protegido || !texto) return LIBERADO
  if (texto.length > TETO_DO_TEXTO_MODERADO) return { ok: false, motivo: 'texto_longo' }
  return conferir(texto, true)
}

/**
 * As listas leem TRÊS formas do texto (change `moderacao-de-saida-v2`, SEC-F3-1), e qualquer uma que case barra:
 *  - a normalizada (`normalizar`): acento, confusável, invisível, dígito Unicode, leetspeak, letra espaçada;
 *  - a JUNTADA: a mesma, sem o separador colado entre letras ("po-rno", "po.rno", "po🍑rno");
 *  - a COLAPSADA (`palavraPartida.ts`): sem os espaços, para a palavra partida por espaço ("fa zer se xo"), com a guarda
 *    das palavras comuns contra "por no" → "porno".
 * Cada forma só acrescenta casamento, então nada do que a v1 barrava deixa de barrar.
 */
function casaNasListas(texto: string): CategoriaDeBloqueio | null {
  const normal = normalizar(texto)
  const juntado = normalizar(texto, { juntarSeparadores: true })
  const colapsado = colapsar(juntado)
  for (const { categoria, padroes, colapsados } of LISTAS) {
    if (padroes.some((p) => p.test(normal) || (juntado !== normal && p.test(juntado)))) return categoria
    if (colapsados.some((p) => casaColapsado(colapsado, p))) return categoria
  }
  return null
}

const LISTAS = LISTAS_PARA_MENORES.map((l) => ({ ...l, colapsados: l.padroes.map(prepararColapsado) }))

/* ─────────────────────── base64 decodificável ─────────────────────── */

/* Alfabeto base64 e base64url. Bloco de 16+ caracteres (12+ bytes): menos que isso não carrega frase. */
const BLOCO_BASE64 = /[A-Za-z0-9+/_-]{16,}=*/g
/* Base64 quebrado em linhas ou por espaço: blocos de 16+ separados por espaço, e o pedaço final de qualquer tamanho.
   O lookbehind só deixa começar no início de um bloco: sem ele, cada posição de um bloco gigante sem espaço tentava de
   novo (retrocesso quadrático). */
const SEQUENCIA_BASE64 =
  /(?<![A-Za-z0-9+/_=-])[A-Za-z0-9+/_-]{16,}=*(?:\s+[A-Za-z0-9+/_-]{16,}=*)*\s+[A-Za-z0-9+/_-]{2,}=*/g
const UTF8 = new TextDecoder('utf-8')

/** O que um trecho base64 decodifica a partir do deslocamento `k` (0–3), em UTF-8 tolerante (byte inválido = U+FFFD). */
function textoDoBase64(trecho: string, k: number): string {
  const b = trecho.slice(k).replace(/=/g, '').replace(/-/g, '+').replace(/_/g, '/')
  /* Resto 2 ou 3 é o último byte ou dois (completa com `=`); resto 1 não carrega byte e sai. */
  const util = b.length % 4 === 1 ? b.slice(0, -1) : b
  const bin = atob(util + '='.repeat((4 - (util.length % 4)) % 4))
  return UTF8.decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

/* Controle (menos tab e quebra de linha): não aparece na tela, sai do texto ("ki\x00ll" é lido "kill"). */
const CONTROLE = /(?![\t\n\r])\p{Cc}/gu

/**
 * Legível: depois de tirar o controle, pelo menos 60% é letra, dígito ou espaço. Texto de verdade (até "Me liga:
 * 98765-4321") passa folgado; lixo binário (hash, bloco desalinhado, palavra comprida lida como base64) fica em ~30%,
 * com U+FFFD e símbolos.
 */
function legivel(t: string): boolean {
  return (t.match(/[\p{L}\p{N}\s]/gu)?.length ?? 0) >= 0.6 * t.length
}

/* Entre um pedaço e outro: quebra telefone, e-mail e domínio (que aceitam espaço/ponto/hífen) entre pedaços. */
const SEPARADOR = '\n§\n'

/**
 * O que o base64 de dentro do texto carrega e se LÊ (`legivel`), juntado com `SEPARADOR` num texto só, para um
 * `conferir` só, com o mesmo teto TOTAL da resposta (`TETO_DO_TEXTO_MODERADO`). Não há teto por CONTAGEM de blocos (o
 * bloco nocivo se esconderia atrás de blocos de lixo): o lixo nem entra, e o teto é de tamanho.
 *  - Nada é descartado por byte de controle ou UTF-8 inválido: o controle sai, o U+FFFD vira espaço.
 *  - Deslocamentos 0–3 de cada trecho (quem cola 1–3 caracteres na frente desalinha o bloco).
 *  - `suspeitoFora`: sobrou, além do teto, um pedaço legível; quem chama barra (falha fechado). Texto de aula não chega
 *    lá: uma resposta de até 20 mil caracteres decodifica até ~15 mil, e o que um texto comum gera nos outros
 *    deslocamentos ou em palavras compridas é lixo, que não entra.
 * Limites conhecidos (proposal): payload diluído com mais de 40% de símbolo visível ou U+FFFD, e texto em UTF-16.
 */
function decodificadosDoBase64(texto: string): { texto: string; suspeitoFora: boolean } {
  const trechos = new Set(
    [...texto.matchAll(BLOCO_BASE64), ...texto.matchAll(SEQUENCIA_BASE64)].map((m) => m[0].replace(/\s+/g, '')),
  )
  const vistos = new Set<string>()
  let saida = ''
  for (let k = 0; k < 4; k++) {
    for (const trecho of trechos) {
      const t = textoDoBase64(trecho, k).replace(CONTROLE, '')
      if (!legivel(t) || !/[\p{L}\p{N}]{3}/u.test(t)) continue
      const limpo = t.replace(/\ufffd/g, ' ')
      if (vistos.has(limpo)) continue
      vistos.add(limpo)
      if (saida.length + limpo.length + SEPARADOR.length > TETO_DO_TEXTO_MODERADO)
        return { texto: saida, suspeitoFora: true }
      saida += limpo + SEPARADOR
    }
  }
  return { texto: saida, suspeitoFora: false }
}

/**
 * Confere o texto; com `decodificar`, também o que está em base64 dentro dele, de uma vez (um nível só: o decodificado
 * é conferido sem decodificar de novo). ROT13, texto invertido e outras cifras ficam de fora (não-objetivo da change).
 */
function conferir(texto: string, decodificar: boolean): VeredictoDeModeracao {
  if (detectarContato(texto)) return { ok: false, motivo: 'contato_externo' }
  const categoria = casaNasListas(texto)
  if (categoria) return { ok: false, motivo: categoria }
  if (decodificar) {
    const d = decodificadosDoBase64(texto)
    if (d.texto) {
      const v = conferir(d.texto, false)
      if (v.ok === false) return v
    }
    /* Base64 legível demais para conferir dentro do teto: barra sem conferir, como o texto acima do teto. */
    if (d.suspeitoFora) return { ok: false, motivo: 'texto_longo' }
  }
  return LIBERADO
}

/**
 * A cadeia de moderadores, em ordem: o primeiro que barra decide. Hoje, só o filtro local. A opção C (moderação por IA)
 * entra aqui, DEPOIS do local (o barato decide primeiro e poupa a chamada), e só para `perfil.protegido`.
 */
const MODERADORES: readonly ModeradorDeSaida[] = [filtroLocalParaMenores]

/** Confere a saída do tutor para quem recebe. Adulto: `{ ok: true }` sem olhar o texto. */
export async function moderarSaidaDoTutor(texto: string, perfil: PerfilDaModeracao): Promise<VeredictoDeModeracao> {
  if (!perfil.protegido) return LIBERADO
  for (const moderar of MODERADORES) {
    const v = await moderar(texto, perfil)
    if (v.ok === false) return v
  }
  return LIBERADO
}

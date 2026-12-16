/**
 * Importação de artigo web (lado SERVIDOR) — o navegador não pode buscar sites arbitrários
 * (CORS), então o servidor busca o HTML e extrai o corpo principal com o Readability do Firefox.
 *
 * Honesto: se não houver texto principal extraível, lançamos erro claro (não devolvemos o HTML
 * cru nem inventamos conteúdo). Guard anti-SSRF simples: só http(s) público, nada de rede interna.
 */
import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'

import { assertPublicUrl, despachanteSeguro, fetchSeguro, type InitSeguro } from '../ai/ssrf'

// Teto do HTML aceito (anti-DoS do DOM/Readability com páginas-bomba).
const MAX_HTML_BYTES = 4 * 1024 * 1024
const MAX_REDIRECTS = 5

/**
 * TETOS DE DOM (SEC-F2-2). O teto de bytes sozinho não bastava: uma página de 7 KB com 1.500 `<div>` aninhados prendia o
 * processo ~20 s, porque o custo do `linkedom` cresce com a profundidade e o do `Readability` com a soma das
 * profundidades (ele lê o texto de cada nó, que é a subárvore inteira, e repete a passada até 4 vezes quando o texto
 * achado é curto, que é o que uma página hostil faz). Os dois rodam síncronos, sem como interromper no meio, então os
 * tetos vêm ANTES:
 *  - tags no HTML cru (`MAX_TAGS_NO_HTML`), contadas antes do `parseHTML`: o DOM não tem mais elementos do que isso,
 *    e é o que limita a profundidade que o `linkedom` chega a montar (30 mil níveis ≈ 300 ms de parse);
 *  - elementos, profundidade e PESO (a soma da profundidade de cada elemento, que é o que o `Readability` paga): medidos no DOM já
 *    montado, numa passada iterativa que para no primeiro estouro, antes do `Readability`; `maxElemsToParse` do
 *    `Readability` fica como segunda trava.
 * Calibragem (Mac de dev): o pior caso hostil dentro dos tetos custa ~200–300 ms no `Readability`, qualquer que seja a
 * forma; um artigo de enciclopédia longo sintético (60 seções × 10 parágrafos com links e notas, 446 KB, ~11.600
 * elementos, 14 níveis, peso ~130 mil) passa e custa ~165 ms. Página real raramente passa de 40 níveis. O dobro
 * daquele artigo é recusado: é o preço de o pior caso não prender o processo (no Worker, CPU cobrada).
 * Estourar responde 400, como as outras falhas de importação.
 */
export const MAX_ELEMENTOS_DO_DOM = 15_000
export const MAX_TAGS_NO_HTML = 2 * MAX_ELEMENTOS_DO_DOM
export const MAX_PROFUNDIDADE_DO_DOM = 64
export const MAX_PESO_DO_DOM = 150_000
const PAGINA_COMPLEXA_DEMAIS = 'página complexa demais para importar (estrutura grande ou aninhada demais)'

/**
 * Tags de abertura (`<` seguido de letra) no HTML cru; para de contar assim que passa de `max`. Conta também o que
 * está dentro de `<script>`, `<style>` e comentários (`a<b` num script): pular essas regiões exigiria reproduzir as
 * regras do `htmlparser2` (`<!-->` fecha o comentário, `<style/>` não abre texto cru…), e errar para menos abriria a
 * brecha que este teto fecha. Por isso o teto do HTML cru é o dobro do de elementos do DOM.
 */
function tagsDeAberturaAcimaDe(html: string, max: number): boolean {
  const re = /<[a-z]/gi
  let n = 0
  while (re.exec(html)) if (++n > max) return true
  return false
}

/**
 * Se a árvore abaixo de `raiz` passa do número de elementos, da profundidade ou do peso (soma das profundidades) máximos. Iterativa: sem
 * recursão, sem pilha a estourar; para no primeiro estouro.
 *
 * A raiz é o DOCUMENTO, não o `documentElement`: o `linkedom` aceita fragmento sem `<html>`, e aí o documento tem
 * VÁRIOS elementos no topo (`<p>a</p><div><div>…` deixa o `<p>` como `documentElement` e a cadeia de `<div>` ao
 * lado dele). Subir por `parentNode` (o pai de um elemento do topo é o documento, que não é `parentElement`) faz
 * todos os irmãos do topo entrarem no mesmo orçamento.
 */
function domPesadoDemais(raiz: ParentNode, maxElementos: number, maxProfundidade: number, maxPeso: number): boolean {
  let no: ParentNode | null = raiz
  let prof = 0
  let peso = 0
  let elementos = 0
  while (no) {
    const filho: Element | null = no.firstElementChild
    if (filho) {
      if (++elementos > maxElementos) return true
      if (++prof > maxProfundidade) return true
      if ((peso += prof) > maxPeso) return true
      no = filho
      continue
    }
    let atual: Element | null = no === raiz ? null : (no as Element)
    while (atual && !atual.nextElementSibling) {
      const pai: ParentNode | null = atual.parentNode as ParentNode | null
      prof--
      atual = !pai || pai === raiz ? null : (pai as Element)
    }
    if (!atual) return false
    no = atual.nextElementSibling
    if (++elementos > maxElementos) return true
    if ((peso += prof) > maxPeso) return true
  }
  return false
}

/**
 * Busca a página validando CADA salto de redirect contra a guarda anti-SSRF completa
 * (`server/ai/ssrf.ts`, que resolve TODOS os IPs). A versão anterior deste arquivo tinha uma
 * guarda própria mais fraca (1 IP só, redirects seguidos às cegas) — achado da auditoria:
 * um alvo público com 302 → rede interna/metadata era seguido sem revalidação.
 */
async function fetchPublicHtml(rawUrl: string): Promise<{ res: globalThis.Response; finalUrl: string }> {
  let current = rawUrl
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicUrl(current)
    const res = await fetchSeguro(current, {
      headers: {
        // Alguns sites bloqueiam sem UA de navegador; identificamos honestamente o app.
        'user-agent': 'Mozilla/5.0 (compatible; Frasy/0.1; +https://localhost) article-import',
        accept: 'text/html,application/xhtml+xml',
      },
      redirect: 'manual',
      // P1-10: sem timeout, um alvo slow-loris segurava o request para sempre — e o laço
      // faz até MAX_REDIRECTS saltos, então o tempo total era ilimitado. Por HOP.
      signal: AbortSignal.timeout(15_000),
      // Auditoria de segurança 2026-09-26: o IP é conferido na CONEXÃO (DNS rebinding), ver ssrf.ts.
      dispatcher: despachanteSeguro,
    } as InitSeguro)
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location')
      if (!loc) throw new Error(`redirect sem destino (HTTP ${res.status})`)
      current = new URL(loc, current).href
      continue
    }
    return { res, finalUrl: current }
  }
  throw new Error('redirects demais — a página não estabiliza')
}

/**
 * Lê o corpo com teto REAL, abortando no meio (P1-10).
 *
 * O teto de 4MB era checado assim: primeiro o `content-length` DECLARADO — que um servidor
 * hostil simplesmente omite — e depois `html.length`, ou seja, DEPOIS de `res.text()` já ter
 * puxado tudo para a memória. Um alvo malicioso streamando sem parar enchia o heap antes de
 * qualquer checagem. Aqui o corte acontece durante a leitura.
 */
async function lerComTeto(res: globalThis.Response, maxBytes: number): Promise<Uint8Array> {
  if (!res.body) return new Uint8Array(0)
  const reader = res.body.getReader()
  const partes: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) throw new Error('página grande demais para importar (> 4MB)')
      partes.push(value)
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  const junto = new Uint8Array(total)
  let pos = 0
  for (const p of partes) {
    junto.set(p, pos)
    pos += p.byteLength
  }
  return junto
}

/** Acha `charset=<label>` num texto (cabeçalho Content-Type ou atributo do `<meta>`). */
const CHARSET = /charset\s*=\s*["']?\s*([^\s"';>/]+)/i

/**
 * Decodifica o HTML no charset que a página declara: `charset=` do Content-Type; senão `<meta charset>` ou
 * `<meta http-equiv="content-type">` nos primeiros 2.048 bytes (lidos como latin1, que preserva o ASCII);
 * senão utf-8. Label desconhecido cai em utf-8. O BOM é respeitado pelo `TextDecoder` padrão.
 */
export function decodificarHtml(bytes: Uint8Array, contentType: string | null): string {
  const doCabecalho = contentType ? CHARSET.exec(contentType)?.[1] : undefined
  let label = doCabecalho
  if (!label) {
    const cabeca = new TextDecoder('latin1').decode(bytes.subarray(0, 2048))
    for (const meta of cabeca.match(/<meta\b[^>]*>/gi) ?? []) {
      label = CHARSET.exec(meta)?.[1]
      if (label) break
    }
  }
  try {
    return new TextDecoder(label ?? 'utf-8').decode(bytes)
  } catch (err) {
    if (!(err instanceof RangeError)) throw err
    return new TextDecoder('utf-8').decode(bytes)
  }
}

export async function extractArticle(rawUrl: string): Promise<{ title: string; text: string; lang?: string }> {
  const { res, finalUrl } = await fetchPublicHtml(rawUrl)
  const url = new URL(finalUrl)
  if (!res.ok) throw new Error(`falha ao buscar a página (HTTP ${res.status})`)
  const declaredLen = Number(res.headers.get('content-length') || 0)
  if (declaredLen > MAX_HTML_BYTES) throw new Error('página grande demais para importar (> 4MB)')
  const html = decodificarHtml(await lerComTeto(res, MAX_HTML_BYTES), res.headers.get('content-type'))
  if (tagsDeAberturaAcimaDe(html, MAX_TAGS_NO_HTML)) throw new Error(PAGINA_COMPLEXA_DEMAIS)
  const { document: doc } = parseHTML(html)
  if (domPesadoDemais(doc as unknown as ParentNode, MAX_ELEMENTOS_DO_DOM, MAX_PROFUNDIDADE_DO_DOM, MAX_PESO_DO_DOM)) {
    throw new Error(PAGINA_COMPLEXA_DEMAIS)
  }
  /* O linkedom não define `baseURI`/`documentURI` e o Readability os usa para resolver links relativos. */
  for (const chave of ['baseURI', 'documentURI']) Object.defineProperty(doc, chave, { value: url.href })
  const htmlLang = doc.documentElement.getAttribute('lang') || undefined
  let article: ReturnType<Readability['parse']>
  try {
    article = new Readability(doc as unknown as Document, { maxElemsToParse: MAX_ELEMENTOS_DO_DOM }).parse()
  } catch (err) {
    // O `Readability` lança "Aborting parsing document; N elements found" acima de `maxElemsToParse`.
    if (err instanceof Error && /elements found/.test(err.message))
      throw new Error(PAGINA_COMPLEXA_DEMAIS, { cause: err })
    throw err
  }
  const text = article?.textContent?.trim()
  if (!text) throw new Error('não consegui extrair o texto principal desta página')
  return {
    title: (article?.title || doc.title || url.href).trim(),
    text,
    lang: htmlLang ? htmlLang.split('-')[0] : undefined,
  }
}

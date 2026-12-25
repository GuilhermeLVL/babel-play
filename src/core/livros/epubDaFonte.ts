/**
 * "BAIXAR EPUB" DO CATÁLOGO: só a Standard Ebooks (CC0) oferece o arquivo, e como LINK DIRETO à fonte (o Frasy
 * não copia nem hospeda). Gutenberg e Wikisource ficam de fora: a tradução tem direito próprio e o prazo é de
 * 70 anos (LDA arts. 14 e 41). Sem `URL` (o núcleo não tem DOM): o host é conferido por padrão de texto.
 */
const PADRAO = /^https:\/\/standardebooks\.org\/ebooks\/[A-Za-z0-9_./-]+\.epub(\?[A-Za-z0-9_=&.-]*)?$/;

export function epubParaBaixar(livro: { fonte: string; formatos: { epub?: string } }): string | null {
  const url = livro.formatos.epub;
  if (livro.fonte !== 'standard-ebooks' || !url || !PADRAO.test(url)) return null;
  const base = url.split('?')[0];
  return `${base}?source=download`;
}

const PEDIDO = /^https:\/\/standardebooks\.org(\/[^?#]*)/;

/** Os quatro primeiros bytes de todo EPUB (é um zip). Uma página HTML com status 200 não passa. */
export const ehZip = (cabeca: Uint8Array): boolean =>
  cabeca[0] === 0x50 && cabeca[1] === 0x4b && cabeca[2] === 0x03 && cabeca[3] === 0x04;

/**
 * A PÁGINA "SEU DOWNLOAD COMEÇOU" DA STANDARD EBOOKS. Desde dezembro de 2026 o endereço do EPUB (mesmo com
 * `?source=download`) responde primeiro essa página, e o arquivo vem do `<meta http-equiv="refresh">` dela, que o
 * navegador segue sozinho quando a pessoa clica no link. Devolve esse endereço, e só ele: mesmo host e mesmo
 * arquivo do pedido. Qualquer outra coisa é `null` (nunca se segue uma página para fora da fonte).
 */
export function arquivoDaPaginaDeDownload(html: string, pedido: string): string | null {
  const meta = /<meta\b[^>]*http-equiv=["']?refresh["']?[^>]*>/i.exec(html)?.[0];
  const conteudo = meta && /content=(["'])(.*?)\1/i.exec(meta)?.[2];
  const destino = conteudo && /url=\s*(.+)$/i.exec(conteudo)?.[1]?.trim().replace(/&amp;/g, '&');
  if (!destino) return null;
  const caminho = PEDIDO.exec(pedido)?.[1];
  if (!caminho) return null;
  const semHost = destino.startsWith('/')
    ? destino
    : (/^https:\/\/standardebooks\.org(\/.*)$/.exec(destino)?.[1] ?? '');
  return semHost.split('?')[0] === caminho && semHost !== caminho ? `https://standardebooks.org${semHost}` : null;
}

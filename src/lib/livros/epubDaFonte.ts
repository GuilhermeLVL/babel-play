/**
 * O DOWNLOAD DE UM EPUB DA FONTE, com a conferência que faltava: a resposta 200 pode ser uma página, e não o livro.
 * Sem ela, a página "seu download começou" da Standard Ebooks era guardada na estante como se fosse o EPUB, e o
 * leitor dizia que o arquivo estava corrompido ou protegido (25/12/2026).
 */
import { arquivoDaPaginaDeDownload, ehZip } from '../../core/livros/epubDaFonte';

/** Teto da página de download: maior que isso não é ela. */
const TETO_DA_PAGINA = 200_000;

export async function blobEhEpub(blob: Blob): Promise<boolean> {
  return ehZip(new Uint8Array(await blob.slice(0, 4).arrayBuffer()));
}

/** Baixa com `pedir`; se vier a página de download da fonte, segue uma vez para o arquivo. `null` = não veio um EPUB. */
export async function epubDaFonte(url: string, pedir: (url: string) => Promise<Blob>): Promise<Blob | null> {
  const primeiro = await pedir(url);
  if (await blobEhEpub(primeiro)) return primeiro;
  if (primeiro.size > TETO_DA_PAGINA) return null;
  const arquivo = arquivoDaPaginaDeDownload(await primeiro.text(), url);
  if (!arquivo) return null;
  const segundo = await pedir(arquivo);
  return (await blobEhEpub(segundo)) ? segundo : null;
}

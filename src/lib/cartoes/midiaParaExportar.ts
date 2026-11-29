/**
 * A MÍDIA LOCAL DO CARTÃO QUE VIAJA NO `.apkg` (openspec `cartao-com-captura-de-tela` 4.1 e `cartao-com-audio-do-trecho` 4.1).
 *
 * A cena e o clipe moram SÓ no aparelho (IndexedDB). Eles só entram no arquivo de exportação se a pessoa marcou
 * "Levar as imagens" e/ou "Levar o áudio" (os dois começam DESMARCADOS) e se a função está ativa para ela
 * (`cenaDoCartaoAtiva` / `audioDoCartaoAtivo`: flag ligada, fora do perfil protegido no caso da cena). Nada daqui fala com a
 * rede: o `.apkg` nasce no navegador e a mídia sai do armazém local direto para o ZIP.
 */
import { type CartaoParaExportar, extensaoDaMidia, type MidiaDoCartao } from '../anki/montarApkg';
import { abrirClipeDoCartao, audioDoCartaoAtivo } from './audioDoCartao';
import { abrirCenaDoCartao, cenaDoCartaoAtiva } from './cenaDoCartao';

export interface EscolhaDeMidia {
  imagens: boolean;
  audios: boolean;
}

/** Que mídia vale oferecer na tela de exportar? (Só a da função ativa para esta pessoa.) */
export function midiaExportavelAtiva(): EscolhaDeMidia {
  return { imagens: cenaDoCartaoAtiva(), audios: audioDoCartaoAtivo() };
}

async function comoMidia(blob: Blob | null, natureza: 'imagem' | 'audio'): Promise<MidiaDoCartao | undefined> {
  if (!blob) return undefined;
  const extensao = extensaoDaMidia(blob.type, natureza);
  if (!extensao) return undefined;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), extensao };
}

/**
 * Preenche `imagem` e `clipe` de cada cartão a partir dos armazéns locais, SÓ do que foi marcado. Cartão sem mídia (ou com
 * armazém indisponível) segue sem ela: nunca falha a exportação por causa de um anexo. Nada marcado: devolve os cartões
 * como vieram, sem abrir nenhum armazém.
 */
export async function anexarMidiaLocal(
  cartoes: ReadonlyArray<CartaoParaExportar & { id: string }>,
  escolha: EscolhaDeMidia,
): Promise<CartaoParaExportar[]> {
  const ativa = midiaExportavelAtiva();
  const imagens = escolha.imagens && ativa.imagens;
  const audios = escolha.audios && ativa.audios;
  return Promise.all(
    cartoes.map(async ({ id, ...cartao }) => {
      if (!imagens && !audios) return cartao;
      const [imagem, clipe] = await Promise.all([
        imagens ? abrirCenaDoCartao(id).catch(() => null) : null,
        audios ? abrirClipeDoCartao(id).catch(() => null) : null,
      ]);
      const [im, cl] = await Promise.all([comoMidia(imagem, 'imagem'), comoMidia(clipe, 'audio')]);
      return { ...cartao, ...(im ? { imagem: im } : {}), ...(cl ? { clipe: cl } : {}) };
    }),
  );
}

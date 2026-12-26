/** Se o painel das palavras do Ao vivo está à vista. Preferência do aparelho: aberto até a pessoa recolher. */
const CHAVE = 'sinal:vivo:palavras';

export function lerPalavrasAVista(): boolean {
  try {
    return localStorage.getItem(CHAVE) !== '0';
  } catch {
    return true;
  }
}

export function gravarPalavrasAVista(aVista: boolean): void {
  try {
    localStorage.setItem(CHAVE, aVista ? '1' : '0');
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}

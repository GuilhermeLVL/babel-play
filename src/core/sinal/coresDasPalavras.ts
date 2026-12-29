/**
 * AS CORES DE VERDADE (openspec `desenhos-que-se-entendem`). A gravura tem duas tintas, e a segunda segue o destaque do tema: serve
 * para tudo, menos para ensinar "red". Estes desenhos (a mancha de tinta, um arquivo por cor) trocam o destaque do tema pela cor que
 * a palavra diz, em qualquer tema. O contorno continua na tinta do texto, então o branco aparece no claro e o preto no escuro.
 */
export const COR_DO_DESENHO: Readonly<Record<number, string>> = {
  1495: '#d9292b' /* vermelho */,
  1496: '#2463d8' /* azul */,
  1497: '#2f9e44' /* verde */,
  1498: '#f5c71e' /* amarelo */,
  1499: '#0c0c0e' /* preto */,
  1500: '#ffffff' /* branco */,
  1501: '#7a4a28' /* marrom */,
  1502: '#f17fb2' /* rosa */,
  1503: '#7f3da9' /* roxo */,
  1504: '#8c9096' /* cinza */,
};

/** A cor que o desenho ensina, ou `undefined` se ele segue o tema. Aceita o nome do desenho ("palavra:1495"). */
export function corDeVerdade(nome: string): string | undefined {
  return nome.startsWith('palavra:') ? COR_DO_DESENHO[Number(nome.slice(8))] : undefined;
}

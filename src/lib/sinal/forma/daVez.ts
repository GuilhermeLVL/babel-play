/** Marca no documento que a flag `cena_viva` está ligada neste aparelho. Quem diz é o `PalcoSinal`. */
export function ligarTemasEmForma(sim: boolean): void {
  /* as letras, os cartões e os cantos próprios (`styles/temasEmForma.css`) valem só com o motor novo de pé */
  if (sim) document.documentElement.dataset.emForma = '';
  else delete document.documentElement.dataset.emForma;
}

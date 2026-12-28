/**
 * Quanto a interface cresce num monitor grande ou numa TV. As medidas são da JANELA, e não da tela: metade de um monitor de
 * 27" é uma janela comum. Os dois lados contam, para uma janela larga e baixa não perder altura.
 */
export function crescimentoDaTela(largura: number, altura: number): number {
  if (largura >= 2200 && altura >= 1100) return 1.35;
  if (largura >= 1800 && altura >= 900) return 1.15;
  return 1;
}

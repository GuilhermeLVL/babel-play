/**
 * AS CENAS PINTADAS: os temas cuja forma nasce de uma ilustração, e não de uma conta. Cada um tem dois arquivos em `public/sinal/cenas/`
 * (`scripts/sinal/cenas/`): um para o escuro, em que o grão é luz, e um para o papel, em que ele é tinta. O que ela faz enquanto ninguém mexe está em
 * `formas/<tema>.glsl`.
 */
export const PINTADAS: ReadonlySet<string> = new Set([
  'agua',
  'areia',
  'babel',
  'brasa',
  'chuva',
  'cinema',
  'fliperama',
  'jardim',
  'mochi',
  'neon',
  'ninfeia',
  'noite',
  'notion',
  'onda',
  'origami',
  'papel',
  'radio',
  'vagalume',
  'vercel',
  'vinil',
]);
export const temCena = (tema: string): boolean => PINTADAS.has(tema);

const endereco = (tema: string, claro: boolean) =>
  `${import.meta.env.BASE_URL}sinal/cenas/${tema}-${claro ? 'claro' : 'escuro'}.webp`;

/** Começa a baixar a cena, para ela já estar aqui na hora de pintar. */
export const buscarCena = (tema: string, claro: boolean): void => {
  if (temCena(tema)) new Image().src = endereco(tema, claro);
};

/** A imagem em pixels. `h` é só a altura do desenho: embaixo dela vêm os dois mapas de meio tamanho. */
export async function cenaPintada(
  tema: string,
  claro: boolean,
): Promise<{ d: Uint8ClampedArray<ArrayBuffer>; w: number; h: number }> {
  const m = new Image();
  m.src = endereco(tema, claro);
  await m.decode();
  const c = document.createElement('canvas');
  c.width = m.naturalWidth;
  c.height = m.naturalHeight;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) throw new Error('sinal: sem canvas para a cena');
  x.drawImage(m, 0, 0);
  return { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: Math.round((c.height * 2) / 3) };
}

// Monta os protótipos da legenda flutuante: docs/prototipos/legenda-pip-{a,b,c}.html.
// Cada HTML é autocontido: CSS, JS e as fontes (Archivo e Inter, subconjunto latin, em data: URL)
// ficam dentro do arquivo. O <style id="estilo-legenda"> é copiado inteiro para a janela flutuante.
// Uso: node docs/prototipos/legenda-pip-src/montar.mjs   (precisa do node_modules com @fontsource-variable)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raizRepo = join(aqui, '..', '..', '..');
const ler = (n) => readFileSync(join(aqui, n), 'utf8');
const fonte = (pacote, arquivo) =>
  readFileSync(join(raizRepo, 'node_modules', '@fontsource-variable', pacote, 'files', arquivo)).toString('base64');

const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const fontes = `/* Fontes do Frasy (Archivo e Inter, latin) embutidas: a janela flutuante não carrega nada depois. */
@font-face{font-family:'Archivo';font-style:normal;font-display:block;font-weight:100 900;src:url(data:font/woff2;base64,${fonte('archivo', 'archivo-latin-wght-normal.woff2')}) format('woff2');unicode-range:${LATIN}}
@font-face{font-family:'Inter';font-style:normal;font-display:block;font-weight:100 900;src:url(data:font/woff2;base64,${fonte('inter', 'inter-latin-wght-normal.woff2')}) format('woff2');unicode-range:${LATIN}}
`;

const CONCEITOS = {
  a: {
    titulo: 'Legenda flutuante, protótipo A: faixa de cinema',
    descricao:
      'Só a frase de agora, grande e centrada, com a tradução embaixo. Os controles aparecem quando o mouse passa ou o foco entra. Quatro jeitos de ler (cinema, conversa, jogo e aula) seguem o que está tocando e podem ser trocados no menu.',
  },
  b: {
    titulo: 'Legenda flutuante, protótipo B: conversa',
    descricao:
      'O histórico rola como um chat, separado por quem fala. Dá para voltar alguns segundos, salvar palavras e frases e, quando a pergunta é para você numa chamada, ver ideias curtas de resposta.',
  },
  c: {
    titulo: 'Legenda flutuante, protótipo C: cartão que se adapta',
    descricao:
      'O mesmo cartão muda de forma com a janela: tira deitada, quadrado ou coluna alta. Um trilho com as últimas frases deixa voltar no tempo, e as palavras novas da sessão ficam à mão para salvar.',
  },
};

const pagina = ler('pagina.html');
const base = ler('base.css');
const css = ler('pagina.css');
const sim = ler('simulador.js');
const casca = ler('casca.js');
// "</script" dentro do JS fecharia a tag; não deve existir, mas confere.
for (const [n, t] of Object.entries({ sim, casca })) if (/<\/script/i.test(t)) throw new Error(`${n} tem </script>`);

const so = process.argv.slice(2);
for (const [id, c] of Object.entries(CONCEITOS)) {
  if (so.length && !so.includes(id)) continue;
  const corpo = pagina
    .replace('{{TITULO}}', c.titulo)
    .replace('{{DESCRICAO}}', c.descricao)
    .replace(/\{\{ATUAL_([ABC])\}\}/g, (_, l) => (l.toLowerCase() === id ? 'aria-current="page"' : ''));
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${c.titulo} | Frasy</title>
<!-- GERADO por docs/prototipos/legenda-pip-src/montar.mjs — não edite à mão. -->
<style id="estilo-pagina">
${css}
</style>
<style id="estilo-legenda">
${fontes}
${base}
${ler(`${id}.css`)}
</style>
</head>
<body>
${corpo}
<script>
${sim}
</script>
<script>
${ler(`${id}.js`)}
</script>
<script>
${casca}
</script>
</body>
</html>
`;
  writeFileSync(join(aqui, '..', `legenda-pip-${id}.html`), html);
  console.log(`legenda-pip-${id}.html: ${(html.length / 1024).toFixed(0)} KB`);
}

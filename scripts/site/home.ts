/**
 * A HOME (`/`) no desenho do Sinal, o mesmo do app: um campo de partículas que acompanha a rolagem e conta o que o Frasy faz
 * (ouve, traduz, conversa, guarda, joga, conta histórias, revisa). O desenho é `src/site/inicio.js`, empacotado pelo build.
 *
 * TODO O TEXTO está aqui, no HTML: sem JavaScript ou sem WebGL 2 a página é texto corrido, curta e legível. As seções só
 * esticam para a rolagem (`.vivo`, posta pelo script) quando há desenho para acompanhar.
 *
 * SÓ PROMETE O QUE EXISTE: os números saem do código (`MINIGAMES`, a Trilha, os desenhos de `public/sinal/`), e nada aqui diz
 * que o som nunca sai do aparelho: a nuvem existe, com consentimento (`tests/site-publico.test.ts` confere).
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';

import { MINIGAMES } from '../../src/core/minigames/types';
import type { Guia } from './guias';
import { listaDeGuias } from './paginas';

const RAIZ = process.cwd();
const quantosArquivos = (pasta: string, fim: string): number =>
  readdirSync(path.join(RAIZ, 'public', pasta)).filter((f) => f.endsWith(fim)).length;

const JOGOS = Object.keys(MINIGAMES).length;
/** Os idiomas da Trilha (sem o português, que é o de quem lê). */
const IDIOMAS = quantosArquivos('trilha', '.json');
/** Arredondado para baixo, à centena: "Mais de 1.200 desenhos". */
const DESENHOS = (Math.floor(quantosArquivos('sinal/desenhos', '.webp') / 100) * 100).toLocaleString('pt-BR');

const LIVRO_DA_HISTORIA = '/app/livros/se-lewis-carroll-alices-adventures-in-wonderland-john-tenniel';

type Secao = { id: string; nome: string; titulo: string; texto: string; extra?: string };

const SECOES: Secao[] = [
  {
    id: 'ouve',
    nome: 'Ouvir',
    titulo: 'Ele ouve o que você ouve.',
    texto: 'Série, reunião, aula ou jogo: o som do computador entra direto. Na rua, o microfone assume.',
  },
  {
    id: 'traduz',
    nome: 'Traduzir',
    titulo: 'O original fica neutro. O seu idioma ganha <em>cor.</em>',
    texto: 'A tradução acompanha a voz e considera a frase inteira, não a palavra solta.',
  },
  {
    id: 'conversa',
    nome: 'Conversar',
    titulo: 'Duas pessoas, dois idiomas, uma conversa.',
    texto: 'Cada uma fala no seu, no mesmo celular. O Frasy traduz e lê em voz alta para a outra.',
  },
  {
    id: 'guarda',
    nome: 'Guardar',
    titulo: 'Toque numa palavra e ela <em>fica.</em>',
    texto: 'O resto da conversa pode ir embora. A palavra ganha a frase de onde veio e um desenho para lembrar.',
  },
  {
    id: 'jogos',
    nome: 'Jogar',
    titulo: 'Adivinhe antes de terminar de <em>formar.</em>',
    texto: `São ${JOGOS} jogos feitos com as palavras e as frases que você ouviu: memória, corredor, frase embaralhada, ditado e mais.`,
  },
  {
    id: 'historia',
    nome: 'Histórias',
    titulo: 'Livros que se montam na sua frente.',
    texto: '',
    extra:
      '<p id="livro"><span lang="en">Alice was beginning to get very tired of sitting by her sister on the bank.</span>' +
      '<small>Alice estava ficando muito cansada de ficar sentada ao lado da irmã na beira do rio.</small></p>' +
      `<a class="botao" href="${LIVRO_DA_HISTORIA}">Ver a história da Alice</a>`,
  },
  {
    id: 'revisa',
    nome: 'Revisar',
    titulo: 'E volta antes de você esquecer.',
    texto: 'Errei, difícil, bom ou fácil: a sua resposta decide quando a palavra reaparece.',
    extra: '<div id="dias" aria-hidden="true"></div>',
  },
  {
    id: 'aqui',
    nome: 'Privacidade',
    titulo: 'Feito no seu aparelho.',
    texto:
      'A legenda e a tradução são feitas pelo próprio navegador. Se algo precisar da internet, o Frasy pede antes. Veja <a href="/privacidade">como cuidamos dos seus dados</a>.',
  },
  {
    id: 'estilo',
    nome: 'Temas',
    titulo: 'Do seu jeito, até na física.',
    texto: 'Cada tema muda a cor, a letra e o modo como o som se move. Todos têm versão clara e escura.',
  },
];

const secao = (s: Secao): string =>
  `<section id="${s.id}" data-nome="${s.nome}" aria-labelledby="t-${s.id}"><div class="fixo">` +
  `<h2 id="t-${s.id}">${s.titulo}</h2>${s.texto ? `<p>${s.texto}</p>` : ''}${s.extra ?? ''}</div></section>`;

const TUDO: [string, string][] = [
  [
    'Histórias em episódios',
    'Um narrador lê o texto original, as partículas desenham a cena e a tradução acompanha. São episódios de poucos minutos, com um jogo no fim de cada um. O livro da Alice está inteiro, nos doze capítulos.',
  ],
  [
    'Livros no seu nível',
    'Clássicos em domínio público para ler de graça, ou um livro seu. Toque numa palavra e veja o que ela quer dizer.',
  ],
  [
    `${JOGOS} jogos com as suas frases`,
    'Memória, corredor, frase embaralhada, corrida contra o tempo. Tudo feito do que você ouviu.',
  ],
  [
    `Mais de ${DESENHOS} desenhos próprios`,
    'As palavras do dia a dia ganham um desenho do Frasy, que aparece na legenda, no cartão e no jogo.',
  ],
  [
    'Cartões e Anki',
    'As palavras já viram cartões, com a frase de onde vieram. Se você usa o Anki, dá para trazer os seus.',
  ],
  [
    `${IDIOMAS} idiomas para aprender`,
    'Inglês, espanhol, francês, italiano, alemão, japonês, coreano, russo, mandarim e outros, com as palavras de cada nível.',
  ],
  ['Legendas flutuantes', 'Uma janela que fica por cima dos outros programas, com o original e a tradução.'],
  ['Transcrição navegável', 'Cada gravação vira texto que você relê, ouve trecho a trecho e exporta.'],
  ['Progresso que dá para ver', 'Quantos minutos você ouviu, quantas palavras ficaram e o que revisar hoje.'],
  [
    'Perfil protegido para menores de 18 anos',
    'Quem tem menos de 18 anos não compra nada e não recebe ofertas. Qualquer pagamento é decidido pelo responsável, na conta dele.',
  ],
];

export function corpoDaHome(guias: Guia[]): string {
  const recentes = guias.slice(0, 3);
  return `
<canvas id="gl" aria-hidden="true"></canvas>
<div class="veu" aria-hidden="true"></div>
<section id="ini" data-nome="Início"><div class="fixo"><div id="lingua" aria-hidden="true"></div>
<div class="linha"><div><h1>Todo som tem uma frase dentro.</h1>
<p>O Frasy legenda e traduz ao vivo o que estiver tocando no seu computador ou perto do seu celular. Aprenda idiomas com o que você já assiste e escuta.</p></div>
<div class="chamada"><a class="botao" href="/app">Abrir o Frasy · grátis</a><small>Sem cartão e sem instalar nada.</small></div></div></div></section>
${SECOES.map(secao).join('\n')}
<section id="tudo" data-nome="Tudo o que faz" aria-labelledby="t-tudo">
<h2 id="t-tudo">O que mais sai de um som.</h2>
<ul>${TUDO.map(([t, p]) => `<li><h3>${t}</h3><p>${p}</p></li>`).join('')}</ul>
${
  recentes.length
    ? `<h2 class="dos-guias" id="guias-recentes">Guias para estudar melhor.</h2>${listaDeGuias(recentes)}<p><a href="/guias">Ver todos os guias</a></p>`
    : ''
}
</section>
<section id="fim" data-nome="Experimente" aria-labelledby="t-fim"><div class="fixo"><h2 id="t-fim">Diga alguma coisa.</h2>
<form id="diga"><input id="frase" maxlength="34" autocomplete="off" placeholder="Escreva uma frase curta" aria-label="Escreva uma frase curta"><button class="botao">Desenhar</button></form>
<p>Ou deixe outra pessoa falar: <a href="/app">abra o Frasy</a>, é grátis e não precisa de cartão.</p></div></section>
<button id="cor" type="button" hidden aria-label="Trocar entre claro e escuro"><i aria-hidden="true"></i></button>
<div id="trilho" hidden><canvas aria-hidden="true"></canvas><input type="range" min="0" max="1000" value="0" aria-label="Posição na página"><output aria-hidden="true"></output></div>
`;
}

/** Quanto cada seção estica quando há desenho, em alturas de tela: é o tempo que a cena tem para se formar. */
const ALTURAS: [string, number][] = [
  ['ini', 130],
  ['ouve', 300],
  ['traduz', 290],
  ['conversa', 290],
  ['guarda', 380],
  ['jogos', 400],
  ['historia', 620],
  ['revisa', 230],
  ['aqui', 210],
  ['estilo', 560],
  ['fim', 150],
];

export const CSS_DA_HOME = `
@font-face{font-family:Newsreader;font-weight:200 800;font-display:swap;src:url(/fontes/newsreader.woff2) format("woff2")}
@font-face{font-family:"Geist Mono";font-weight:100 900;font-display:swap;src:url(/fontes/geist-mono.woff2) format("woff2")}
@font-face{font-family:Silkscreen;font-weight:400 700;font-display:swap;src:url(/fontes/silkscreen.woff2) format("woff2")}
@property --papel{syntax:"<color>";inherits:true;initial-value:#F1EFE9}
@property --tinta{syntax:"<color>";inherits:true;initial-value:#161512}
@property --destaque{syntax:"<color>";inherits:true;initial-value:#BF3A0D}
:root{--lado:max(3.4vw,18px);--suave:color-mix(in srgb,var(--tinta) 70%,var(--papel));--borda-fraca:color-mix(in srgb,var(--tinta) 17%,transparent);--borda:color-mix(in srgb,var(--tinta) 34%,transparent);--superficie:color-mix(in srgb,var(--tinta) 6%,var(--papel));--superficie-2:color-mix(in srgb,var(--tinta) 10%,var(--papel));--acento-texto:var(--destaque);--acento:var(--destaque);--acao:var(--tinta);--acao-tinta:var(--papel);transition:--papel .6s,--tinta .6s,--destaque .6s}
body{overflow-x:clip}
#conteudo.inteiro{padding:0}
.topo{position:fixed;z-index:6;inset:0 0 auto}
.topo::before{content:"";position:absolute;inset:0 0 -14px;z-index:-1;background:linear-gradient(color-mix(in srgb,var(--papel) 94%,transparent) 45%,transparent)}
.topo .largura{max-width:none;padding-left:var(--lado);padding-right:calc(var(--lado) + 52px);min-height:68px}
#gl{position:fixed;inset:0;z-index:0;width:100%;height:100%;display:block}
.veu{position:fixed;z-index:1;inset:auto 0 0;height:58%;pointer-events:none;background:linear-gradient(transparent,color-mix(in srgb,var(--papel) 90%,transparent) 72%)}
main>section{position:relative;z-index:2;padding:12vh var(--lado) 0}
main>section em{font-style:normal;color:var(--destaque)}
.fixo h1{font-size:clamp(38px,5.6vw,78px);max-width:12ch;margin:0}
.fixo h2{font-size:clamp(32px,4.4vw,60px);max-width:15ch;margin:0}
.fixo p{color:var(--suave);max-width:46ch;margin:16px 0 0;font-size:clamp(16px,1.35vw,19px)}
.fixo>.botao{margin-top:22px}
.linha{display:flex;flex-wrap:wrap;gap:22px 40px;align-items:flex-end;justify-content:space-between;width:100%}
.chamada{display:grid;gap:8px;justify-items:start}
.chamada small{color:var(--suave);font-size:14px}
.chamada .botao{min-height:54px;padding:0 26px;font-size:17px}
#lingua{position:absolute;top:max(13vh,84px);left:0;right:0;text-align:center;color:var(--suave);font-size:15px;transition:opacity .4s}
#livro{min-height:4.6em}
#livro span{display:block;color:var(--tinta);font-size:clamp(18px,1.6vw,23px);line-height:1.35}
#livro small{display:block;margin-top:6px;font-size:clamp(15px,1.2vw,17px)}
.dia{position:absolute;translate:-50% 0;font-size:14px;font-weight:500;white-space:nowrap;text-align:center}
.dia.primeiro{translate:0;text-align:left}
.dia small{display:block;color:var(--suave);font-size:13px;font-weight:400}
.vivo main>section{pointer-events:none;padding:0}
.vivo main>section :is(a,button,input){pointer-events:auto}
.vivo .fixo{position:sticky;top:0;height:100vh;height:100svh;padding:0 var(--lado) 92px;display:flex;flex-direction:column;justify-content:flex-end;align-items:flex-start}
${ALTURAS.map(([id, h]) => `.vivo #${id}{height:${h}vh}`).join('')}
@media (min-width:701px) and (min-aspect-ratio:1/1){.vivo #historia .fixo h2{font-size:clamp(30px,3.8vw,60px)}.vivo #historia .fixo p{max-width:min(46ch,36vw)}}
@media (min-width:701px){.vivo #historia .fixo{isolation:isolate}.vivo #historia .fixo::before{content:"";position:absolute;z-index:-1;left:0;bottom:0;width:54%;height:72%;pointer-events:none;background:radial-gradient(farthest-side at 0 100%,var(--papel) 45%,color-mix(in srgb,var(--papel) 60%,transparent) 72%,transparent)}}
.vivo main>#tudo{pointer-events:auto}
main>#tudo,.vivo main>#tudo{background:var(--papel);padding:14vh var(--lado)}
#tudo h2{font-size:clamp(32px,4.4vw,60px);max-width:14ch;margin:0 0 clamp(30px,6vh,64px)}
#tudo .dos-guias{margin-top:14vh}
#tudo>ul:not(.lista-guias){list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:clamp(24px,5vw,80px)}
#tudo>ul:not(.lista-guias)>li{border-top:1px solid var(--borda-fraca);padding:22px 0 30px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:8px 24px}
#tudo h3{font-size:clamp(19px,1.7vw,24px);margin:0}
#tudo li p{color:var(--suave);margin:0}
#diga{display:flex;gap:10px;width:min(100%,560px);margin-top:24px}
#diga input{flex:1;min-width:0;min-height:52px;padding:0 4px;font:500 18px/1.2 var(--texto);color:var(--tinta);background:color-mix(in srgb,var(--papel) 80%,transparent);border:0;border-bottom:2px solid var(--tinta);border-radius:0}
#diga input::placeholder{color:var(--suave)}
html:not(.vivo) #diga{display:none}
#cor{position:fixed;z-index:7;top:12px;right:var(--lado);display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;background:none;color:inherit;cursor:pointer}
#cor[hidden],#trilho[hidden]{display:none}
#cor i{width:20px;height:20px;border-radius:50%;box-shadow:inset 0 0 0 1.5px var(--tinta);background:linear-gradient(90deg,var(--tinta) 50%,var(--destaque) 50%)}
#trilho{position:fixed;z-index:5;left:var(--lado);right:var(--lado);bottom:16px;height:44px}
#trilho::before{content:"";position:absolute;inset:-26px -100vw -16px;background:linear-gradient(transparent,var(--papel) 55%);pointer-events:none}
#trilho canvas{position:absolute;inset:7px 0;width:100%;height:30px}
#trilho input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
#trilho:focus-within{outline:2px solid var(--destaque);outline-offset:4px}
#trilho output{position:absolute;bottom:46px;translate:-50%;padding:3px 9px;border-radius:4px;background:var(--tinta);color:var(--papel);font-size:13px;font-weight:500;white-space:nowrap;opacity:0;transition:opacity .15s;pointer-events:none}
#trilho:hover output{opacity:1}
.rodape{position:relative;z-index:2;background:var(--papel);padding-bottom:96px}
.rodape .largura{max-width:none;padding:0 var(--lado)}
@media (hover:none){#trilho output{display:none}}
@media (max-width:900px){#tudo>ul:not(.lista-guias){grid-template-columns:1fr}}
@media (max-width:640px){
.topo nav{display:none}
.topo .largura{padding-top:8px;padding-right:calc(var(--lado) + 46px)}
.topo .botao{padding:0 10px}
#cor{top:8px}
#tudo>ul:not(.lista-guias)>li{grid-template-columns:1fr}}
`;

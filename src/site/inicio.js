/**
 * A HOME DO SITE NO DESENHO DO SINAL: um campo só de partículas que, conforme a pessoa rola, vira onda, frase, tradução, duas
 * vozes, palavra guardada, jogos, a história da Alice e a curva da memória. É o protótipo "Frasy Sinal", com o motor do app.
 *
 * Todo o texto já está no HTML (`scripts/site/home.ts`): este arquivo só desenha. Sem WebGL 2 nada disto liga, e a página fica
 * com o texto corrido. O build o empacota sozinho (`scripts/site/empacotar.ts`), fora do bundle do app.
 */
import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DynamicDrawUsage,
  EdgesGeometry,
  Euler,
  ExtrudeGeometry,
  FloatType,
  HalfFloatType,
  LatheGeometry,
  LinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';

import { simularMemoria } from '../core/learning/curvaDaMemoria';
import { montaCena } from '../lib/historia/motor/boneco';
import { criarMotor } from '../lib/historia/motor/motor';
import { materiaPara } from '../lib/sinal/gosto';
import { acrescentarFormas } from '../lib/sinal/palco/formas';

/* Só o que o motor usa: passar o módulo inteiro traria o three todo. */
const THREE = {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DynamicDrawUsage,
  EdgesGeometry,
  Euler,
  ExtrudeGeometry,
  FloatType,
  HalfFloatType,
  LatheGeometry,
  LinearFilter,
  Matrix3,
  Matrix4,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
};

const $ = (s) => document.querySelector(s);
const raiz = document.documentElement;
const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
const escuroDoSistema = matchMedia('(prefers-color-scheme: dark)');

/* ── os temas do app que a página mostra: [nome, letra, claro, escuro] com [fundo, traço, destaque] ── */
const TEMAS = {
  sinal: ['Sinal', 'Geist', ['#f1efe9', '#161512', '#bf3a0d'], ['#0c0c0b', '#efece4', '#ff6633']],
  agua: ['Água', 'Geist', ['#e0f1f5', '#0d2a36', '#07677f'], ['#07181f', '#dcf0f5', '#54c8e0']],
  fliperama: ['Fliperama', 'Silkscreen', ['#e8ecf7', '#10152b', '#bf0f2b'], ['#0b0e18', '#e9eefc', '#ff6472']],
  papel: ['Papel e tinta', 'Newsreader', ['#eeebe2', '#1d2230', '#1f4f93'], ['#14171f', '#ece8dc', '#86aeea']],
  neon: ['Neon noturno', 'Geist', ['#f5eff8', '#1d1228', '#a81370'], ['#100b16', '#f1e9f7', '#ff62b8']],
  observatorio: ['Observatório', 'Geist Mono', ['#e9ebf4', '#151a33', '#3a45a8'], ['#0a0d1c', '#dfe4f7', '#f2c14e']],
};
const VITRINE = [
  ['sinal', 'escuro'],
  ['agua', 'claro'],
  ['fliperama', 'escuro'],
  ['papel', 'claro'],
  ['neon', 'escuro'],
  ['observatorio', 'escuro'],
];
const LETRAS = ['Newsreader', 'Silkscreen', 'Geist Mono'];
const GOSTO = { materia: -1, fluidez: 1, tamanho: 1 };

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
/** O que o motor lê a cada quadro. */
const tema = { hex, c: TEMAS.sinal[2], claro: true, fonte: 'Geist', ...materiaPara('sinal', GOSTO) };
/** `null` = a cor do sistema. */
let modo = null;
let espiada = null;
const claroAgora = () => (modo ? modo === 'claro' : !escuroDoSistema.matches);
function pintar() {
  const [id, m] = espiada ?? ['sinal', claroAgora() ? 'claro' : 'escuro'];
  const [, fonte, claro, escuro] = TEMAS[id];
  const cores = m === 'claro' ? claro : escuro;
  Object.assign(tema, { c: cores, claro: m === 'claro', fonte }, materiaPara(id, GOSTO));
  raiz.style.setProperty('--papel', cores[0]);
  raiz.style.setProperty('--tinta', cores[1]);
  raiz.style.setProperty('--destaque', cores[2]);
  raiz.style.colorScheme = m === 'claro' ? 'light' : 'dark';
}
function espiar(id, m) {
  const chave = id ? id + m : '';
  if (chave === (espiada?.join('') ?? '')) return;
  espiada = id ? [id, m] : null;
  pintar();
}

const LINGUAS = [
  ['Can you hear me?', 'Inglês'],
  ['¿Me escuchas?', 'Espanhol'],
  ['聞こえますか？', 'Japonês'],
  ['Tu m’entends ?', 'Francês'],
  ['Hörst du mich?', 'Alemão'],
];
const EM_PORTUGUES = 'Você está me ouvindo?';
/** As cenas do capítulo 1 da Alice, com a frase do livro e a tradução. */
const HISTORIA = [
  [
    'c0',
    'Alice was beginning to get very tired of sitting by her sister on the bank.',
    'Alice estava ficando muito cansada de ficar sentada ao lado da irmã na beira do rio.',
  ],
  [
    'c1',
    'Suddenly a White Rabbit with pink eyes ran close by her.',
    'De repente, um Coelho Branco de olhos cor-de-rosa passou correndo bem perto dela.',
  ],
  [
    'c3',
    'Down, down, down. Would the fall never come to an end?',
    'Para baixo, para baixo, para baixo. Será que a queda nunca ia acabar?',
  ],
  [
    'c6',
    'She looked along the passage into the loveliest garden you ever saw.',
    'Ela viu, no fim da passagem, o jardim mais lindo que você já viu.',
  ],
];
/** Os desenhos de quatro jogos, pelo lugar deles em `sinal/desenhos.webp` (a ordem de `lib/sinal/desenhos.ts`). */
const JOGOS = [0, 2, 6, 27];
const REVISOES = [1, 4, 14];
const TRECHOS = ['ini', 'ouve', 'traduz', 'conversa', 'guarda', 'jogos', 'historia', 'revisa', 'aqui', 'estilo', 'fim'];

const imagens = new Map();
const imagem = (src) => {
  if (!imagens.has(src))
    imagens.set(
      src,
      new Promise((ok, erro) => {
        const m = new Image();
        m.onload = () => ok(m);
        m.onerror = () => erro(new Error(src));
        m.src = src;
      }),
    );
  return imagens.get(src);
};

/* ── a barra de rolagem em forma de onda ── */
function barraDeRolagem() {
  const caixa = $('#trilho');
  const cv = caixa.querySelector('canvas');
  const faixa = caixa.querySelector('input');
  const nome = caixa.querySelector('output');
  const max = () => Math.max(1, raiz.scrollHeight - innerHeight);
  let dedo = -1;
  const desenhar = () => {
    const r = cv.getBoundingClientRect();
    const d = Math.min(devicePixelRatio || 1, 2);
    if (!r.width) return;
    if (cv.width !== Math.round(r.width * d)) {
      cv.width = Math.round(r.width * d);
      cv.height = Math.round(r.height * d);
    }
    const x = cv.getContext('2d');
    x.setTransform(d, 0, 0, d, 0, 0);
    x.clearRect(0, 0, r.width, r.height);
    const p = scrollY / max();
    const n = Math.floor(r.width / 4);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const a =
        0.16 +
        0.84 *
          Math.abs(Math.sin(u * 23 + 2.3) * Math.sin(u * 61 + 1.1) * 0.7 + Math.sin(u * 137) * 0.3) *
          (0.55 + 0.45 * Math.sin(u * 9));
      const h = Math.max(2, a * r.height * (dedo >= 0 && Math.abs(u - dedo) < 0.02 ? 1.25 : 1));
      x.globalAlpha = u <= p ? 1 : 0.32;
      x.fillStyle = u <= p ? tema.c[2] : tema.c[1];
      x.fillRect(i * 4, (r.height - h) / 2, 2, h);
    }
    faixa.value = String(Math.round(p * 1000));
  };
  faixa.oninput = () => scrollTo({ top: (Number(faixa.value) / 1000) * max(), behavior: 'instant' });
  caixa.onpointermove = (e) => {
    const r = cv.getBoundingClientRect();
    dedo = (e.clientX - r.left) / r.width;
    let atual = '';
    for (const s of document.querySelectorAll('main > [data-nome]'))
      if (s.offsetTop - innerHeight * 0.5 <= dedo * max()) atual = s.dataset.nome;
    nome.textContent = atual;
    nome.style.left = `${Math.max(5, Math.min(95, dedo * 100))}%`;
    desenhar();
  };
  caixa.onpointerleave = () => {
    dedo = -1;
    desenhar();
  };
  addEventListener('scroll', desenhar, { passive: true });
  addEventListener('resize', desenhar);
  caixa.hidden = false;
  desenhar();
  return desenhar;
}

async function ligar() {
  pintar();
  await Promise.race([
    Promise.all([
      document.fonts.load('600 80px Geist'),
      ...LETRAS.map((f) => document.fonts.load(`600 60px "${f}"`).catch(() => undefined)),
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  const cv = $('#gl');
  const base = criarMotor(THREE, cv, tema, { parado });
  if (!base) return;
  const S = acrescentarFormas(base, THREE, tema);
  S.maos = true;
  S.fundo = 'a, button, input, label';
  /* A página só estica (e o texto só gruda) quando há desenho para acompanhar. */
  raiz.classList.add('vivo');
  const pintarBarra = barraDeRolagem();

  const NEUTRA = { y: 0, z: 10, rx: 0 };
  const CAMERAS = { ouve: { y: 0.75, z: 9.2, rx: 0.02 }, revisa: { rx: -0.04 } };
  const prontos = {};
  let heroi = null;
  let cenas = null;
  let trilha = [];
  let largura = 0;

  /** Os trechos de rolagem: [de, para, começo, fim, câmera de, câmera para]. */
  function trilhar() {
    trilha = [];
    const v = innerHeight;
    let antes = null;
    let camAntes = NEUTRA;
    for (const id of TRECHOS) {
      const el = document.getElementById(id);
      const t = el.offsetTop;
      const h = el.offsetHeight;
      const lista = id === 'ini' ? [null] : cenas[id];
      const cam = { ...NEUTRA, ...CAMERAS[id] };
      if (id !== 'ini') trilha.push([antes, lista[0], t - v * 0.72, t - v * 0.02, camAntes, cam]);
      if (lista.length === 2) trilha.push([lista[0], lista[1], t + (h - v) * 0.28, t + (h - v) * 0.78, cam, cam]);
      else
        for (let i = 1; i < lista.length; i++) {
          const u = (h - v) / lista.length;
          trilha.push([lista[i - 1], lista[i], t + u * (i - 0.34), t + u * (i + 0.34), cam, cam]);
        }
      antes = lista.at(-1);
      camAntes = cam;
    }
  }

  /** "It was completely overlooked": a palavra sai da frase, cresce e as outras caem no chão. */
  function palavraQueFica(y) {
    const frase = S.phone
      ? [[['Nobody', 0]], [['noticed it was', 0]], [['overlooked.', 1]]]
      : [
          [
            ['It was completely ', 0],
            ['overlooked.', 1],
          ],
        ];
    const s1 = S.text('', { y, lines: frase });
    const s0 = { ...s1, c: new Float32Array(S.N) };
    const s2 = { ...s1, p: new Float32Array(s1.p), c: new Float32Array(S.N).fill(1) };
    const grande = S.sample([[['overlooked', 0]]]);
    let n = 0;
    for (let i = 0; i < S.N; i++) n += s1.c[i];
    const k = (S.VW * (S.phone ? 0.92 : 0.8)) / (grande.W - 60);
    let j = 0;
    for (let i = 0; i < S.N; i++) {
      const o = i * 4;
      if (s1.c[i] || i % 3) {
        const u = s1.c[i] ? (j++ + Math.random()) / n : Math.random();
        const q = Math.min(grande.n - 1, Math.floor(u * grande.n)) * 3;
        s2.p[o] = (grande.o[q] + Math.random() * 2) * k;
        s2.p[o + 1] = (grande.o[q + 1] + Math.random() * 2) * k + y;
        s2.p[o + 2] = (Math.random() - 0.5) * 0.1;
      } else {
        s2.p[o] = s1.p[o] * 1.5 + (Math.random() - 0.5) * 2;
        s2.p[o + 1] = -S.VH * 0.42 - Math.random() * Math.random() * 1.4;
        s2.p[o + 2] = -Math.random() * 6;
        s2.c[i] = 0;
      }
    }
    return [s0, s2];
  }

  function marcarOsDias(y) {
    $('#dias').innerHTML = [
      [0, 'Hoje', 'ouviu'],
      [1, '1 dia', '1ª revisão'],
      [4, '4 dias', '2ª revisão'],
      [14, '2 semanas', '3ª revisão'],
    ]
      .filter((_, i) => !(S.phone && i === 1))
      .map(([dia, a, b]) => {
        const x = (0.5 + (Math.sqrt(dia / 30) - 0.5) * (S.phone ? 0.9 : 0.84)) * 100;
        return `<span class="dia${dia ? '' : ' primeiro'}" style="left:${x}%;top:${(0.5 - (y - 0.12) / S.VH) * 100}%">${a}<small>${b}</small></span>`;
      })
      .join('');
  }

  /** Um objeto do app (`public/sinal/objetos`); `null` enquanto a gravura dele não chegou. */
  const objeto = (nome, y, s) =>
    prontos.objetos ? S.volume(prontos.objetos[nome], { y, s, id: `objeto:${nome}` }) : null;

  function montar() {
    S.size();
    largura = innerWidth;
    const y = S.VH * (S.phone ? 0.13 : 0.17);
    const onda = S.wave({ y: -1.5, amp: 0.95 });
    heroi = {
      onda,
      pt: S.text(EM_PORTUGUES, { y, hot: 1 }),
      linguas: LINGUAS.map(([frase]) => S.text(frase, { y })),
    };
    const chao = S.phone ? -0.2 : 0.02;
    /* Uma palavra ouvida uma vez só: some depressa, e é isso que as revisões mudam. */
    const agora = 1e12;
    const curva = simularMemoria({ stability: 0.45, difficulty: 6, lastReview: agora }, REVISOES, agora);
    cenas = {
      ouve: [
        objeto('fone', y, S.phone ? 0.7 : 0.96) ?? onda,
        S.wave({ y: -1.05, z0: 4.5, z1: -15, amp: 1.55, rise: 0.12, w: 1.5, hot: 0.03, env: 1.5 }),
      ],
      traduz: [S.text('Where did everybody go?', { y }), S.text('Para onde foi todo mundo?', { y, hot: 1 })],
      conversa: [S.duo(1, { y: y + (S.phone ? 0.2 : 0) }), S.duo(-1, { y: y + (S.phone ? 0.2 : 0) })],
      guarda: [...palavraQueFica(y), objeto('lupa', y, S.phone ? 0.74 : 1) ?? onda],
      jogos: prontos.jogos ?? [onda],
      historia: prontos.historia ?? [onda],
      revisa: [
        S.memoria(
          { ...curva, salto: Math.sqrt(REVISOES[0] / 30) },
          S.phone
            ? { x0: -S.VW * 0.45, x1: S.VW * 0.45, y: chao, h: 1.9 }
            : { x0: -S.VW * 0.42, x1: S.VW * 0.42, y: chao, h: 2.35 },
        ),
      ],
      aqui: [objeto('notebook', y, S.phone ? 0.62 : 0.94) ?? onda],
      estilo: VITRINE.map(([id]) => S.text(TEMAS[id][0], { y, hot: 1, font: TEMAS[id][1], h: 0.3 })),
      fim: [S.line({ y, amp: 0.75, hot: 0.08 })],
    };
    marcarOsDias(chao);
    trilhar();
  }

  /** Os desenhos dos jogos e as cenas do livro montam depois que a página já abriu. */
  async function montarDesenhos() {
    const y = S.VH * (S.phone ? 0.16 : 0.15);
    const w = innerWidth;
    try {
      const nomes = ['fone', 'lupa', 'notebook'];
      const gravuras = await Promise.all(nomes.map((n) => imagem(`/sinal/objetos/${n}.webp`)));
      prontos.objetos = Object.fromEntries(nomes.map((n, i) => [n, gravuras[i]]));
      if (cenas) montar();
    } catch {
      /* sem a gravura, a onda fica no lugar */
    }
    try {
      const folha = await imagem('/sinal/desenhos.webp');
      const jogos = JOGOS.map((i) =>
        S.tinta(folha, (i % 9) * 196, Math.floor(i / 9) * 196, 196, 196, { w: 0.5, h: S.phone ? 0.3 : 0.44, y }),
      );
      if (jogos.every(Boolean)) prontos.jogos = jogos;
      const ctx = { S, THREE, parado, imagem: () => imagem('/historias/alice-1/cenas.webp') };
      const historia = [];
      for (const [nome] of HISTORIA) {
        historia.push(await montaCena(ctx, nome, { w: S.phone ? 0.92 : 0.5, h: S.phone ? 0.36 : 0.54, y }));
        await new Promise((r) => setTimeout(r, 60));
      }
      if (historia.every(Boolean) && w === innerWidth) prontos.historia = historia;
    } catch {
      /* sem a imagem, a onda fica no lugar */
    }
    if (!cenas) return;
    cenas.jogos = prontos.jogos ?? cenas.jogos;
    cenas.historia = prontos.historia ?? cenas.historia;
    trilhar();
  }

  montar();
  setTimeout(montarDesenhos, 700);
  let espera = 0;
  addEventListener('resize', () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      if (innerWidth !== largura) {
        S.A = S.B = null;
        delete prontos.jogos;
        delete prontos.historia;
        montar();
        setTimeout(montarDesenhos, 300);
        atual = heroi.onda;
        S.go(atual);
      } else {
        S.size();
        trilhar();
      }
    }, 200);
  });

  /* ── o topo: a onda, a frase em outro idioma, a tradução ── */
  let atual = heroi.onda;
  let lingua = 0;
  let passo = 0;
  let relogio = 1.1;
  let noTopo = true;
  let digitado = null;
  let legenda = -1;
  const rotulo = $('#lingua');
  let trocaDoRotulo = 0;
  const rotular = (s) => {
    rotulo.style.opacity = 0;
    clearTimeout(trocaDoRotulo);
    trocaDoRotulo = setTimeout(
      () => {
        rotulo.textContent = s;
        rotulo.style.opacity = 1;
      },
      s ? 1050 : 0,
    );
  };
  S.go(atual);
  const seguir = () => {
    passo = (passo + 1) % 3;
    if (passo === 1) {
      atual = heroi.linguas[lingua];
      rotular(LINGUAS[lingua][1]);
    } else if (passo === 2) {
      atual = heroi.pt;
      rotular('Português');
    } else {
      atual = heroi.onda;
      lingua = (lingua + 1) % LINGUAS.length;
      rotular('');
    }
    S.go(atual, passo ? 1900 : 1500, NEUTRA);
    relogio = [2.2, 3.5, 4.6][passo];
  };
  if (parado) {
    atual = heroi.pt;
    S.go(atual, 1);
  }

  $('#diga').onsubmit = (e) => {
    e.preventDefault();
    const frase = $('#frase').value.trim();
    if (!frase) return;
    digitado = S.text(frase, { y: S.VH * (S.phone ? 0.13 : 0.17), hot: 1 });
    S.go(digitado, 1900);
  };

  const trocaDeCor = $('#cor');
  trocaDeCor.hidden = false;
  trocaDeCor.onclick = () => {
    modo = claroAgora() ? 'escuro' : 'claro';
    pintar();
    pintarBarra();
  };
  escuroDoSistema.addEventListener('change', () => {
    pintar();
    pintarBarra();
  });

  /* As partículas vão até o botão que a pessoa aponta. */
  for (const b of document.querySelectorAll('.botao')) {
    b.addEventListener('pointerenter', () => {
      const r = b.getBoundingClientRect();
      S.atrai(S.wx(r.left + r.width / 2), S.wy(r.top + r.height / 2), 0.5);
    });
    b.addEventListener('pointerleave', () => S.atrai());
  }

  let rolagem = scrollY;
  let ponteiro = 0.5;
  addEventListener('pointermove', (e) => (ponteiro = e.clientX / innerWidth), { passive: true });
  const veu = $('.veu');
  const fixos = [...document.querySelectorAll('.fixo')].map((f) => [f, f.parentElement]);
  const frases = $('#livro');
  const estilo = $('#estilo');
  const fimDoDesenho = $('#tudo');
  const limite = (v) => Math.min(1, Math.max(0, v));
  /** Quanto o desenho pode girar com o ponteiro: tudo num objeto, pouco num desenho a tinta. */
  const giro = (q) => (q.rig ? 0.09 : q.obj === 'tinta' ? 0.4 : q.obj ? 1 : 0);

  S.run((t, dt) => {
    const y = scrollY;
    const v = innerHeight;
    const dy = Math.max(-160, Math.min(160, y - rolagem));
    rolagem = y;
    if (dy && !parado) S.push(0, dy * 0.012, 0);
    /* Coberto pelo bloco de texto do fim: a placa de vídeo descansa. */
    const r0 = fimDoDesenho.getBoundingClientRect();
    if (r0.top <= 0 && r0.bottom >= v) return;

    const passoDoEstilo = (y - estilo.offsetTop) / ((estilo.offsetHeight - v) / VITRINE.length);
    if (passoDoEstilo > -0.35 && passoDoEstilo < VITRINE.length - 0.1)
      espiar(...VITRINE[Math.max(0, Math.min(VITRINE.length - 1, Math.round(passoDoEstilo - 0.5)))]);
    else espiar();

    S.level = 0.22 + 0.3 * Math.abs(Math.sin(t * 1.9) * Math.sin(t * 0.73 + 1)) + 0.18 * Math.abs(Math.sin(t * 4.3));
    for (const [f, secao] of fixos) {
      const r = secao.getBoundingClientRect();
      const chega = secao.id === 'ini' ? 1 : limite(1 - (r.top - v * 0.05) / (v * 0.45));
      const sai = secao.id === 'fim' ? 1 : limite((r.bottom - v * 0.62) / (v * 0.36));
      const o = Math.min(chega, sai);
      f.style.opacity = o;
      f.style.visibility = o < 0.02 ? 'hidden' : '';
    }

    if (y <= trilha[0][2]) {
      if (!noTopo) {
        noTopo = true;
        veu.style.opacity = 1;
        S.scrub(atual, atual, 1);
        Object.assign(S.cam, NEUTRA);
        S.cam.ry = 0;
        S.forca = 0.45;
        relogio = 1.4;
      }
      relogio -= dt;
      if (relogio < 0 && !parado) seguir();
      S.off(0, 0);
      S.firme = false;
      S.rijo = 0;
      S.zoom = 1;
      S.viva = false;
      return;
    }
    noTopo = false;
    let k = trilha[0];
    for (const q of trilha) if (y >= q[2]) k = q;
    const de = k[0] ?? atual;
    const p = limite((y - k[2]) / (k[3] - k[2]));
    if (k === trilha.at(-1)) {
      if (p >= 1 && digitado) return;
      if (p < 1) digitado = null;
    }
    S.scrub(de, k[1], p);
    const cena = (prontos.historia ?? []).indexOf(p < 0.5 ? de : k[1]);
    if (cena >= 0 && cena !== legenda) {
      legenda = cena;
      frases.querySelector('[lang=en]').textContent = HISTORIA[cena][1];
      frases.querySelector('small').textContent = HISTORIA[cena][2];
    }
    S.giro.on = false;
    const e = p * p * (3 - 2 * p);
    const peso = giro(de) * (1 - e) + giro(k[1]) * e;
    const comPecas = !!(de.rig || k[1].rig);
    const aTinta = comPecas || de.obj === 'tinta' || k[1].obj === 'tinta';
    S.firme = aTinta;
    S.rijo = aTinta ? 90 : 0;
    S.viva = comPecas;
    const naHistoria = S.phone ? 0 : (de.rig ? 1 - e : 0) + (k[1].rig ? e : 0);
    /* no computador a cena fica ao lado do texto, então o véu do rodapé sai de cima dela */
    S.off(S.VW * 0.25 * naHistoria, 0);
    veu.style.opacity = 1 - naHistoria;
    S.zoom = aTinta ? 1 + 0.6 * (giro(de) < 1 && de.obj ? 1 - e : 0) + 0.6 * (giro(k[1]) < 1 && k[1].obj ? e : 0) : 1;
    S.cam.ry = parado ? 0 : peso * (Math.sin(t * 0.45) * 0.75 + (ponteiro - 0.5) * 1.4);
    S.cam.rx = 0;
    S.cam.py = S.VH * (S.phone ? 0.13 : 0.17);
    for (const n in NEUTRA) if (n !== 'rx' || !peso) S.cam[n] = k[4][n] + (k[5][n] - k[4][n]) * e;
  });
  raiz.dataset.palco = 'de-pe';
}

/* Falhou ao ligar: volta a ser texto corrido. O erro aparece no console para quem investigar. */
ligar().catch((e) => {
  raiz.classList.remove('vivo');
  console.warn('[site] sem desenho:', e);
});

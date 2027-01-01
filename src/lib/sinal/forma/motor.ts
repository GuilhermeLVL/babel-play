import { corDeVerdade } from '../../../core/sinal/desenhosNaHora';
import { OPCOES_DO_JEITO } from '../../../core/sinal/jeitoDoTema';
import { CENAS_DO_APP, type FonteDeCenas, type Pedido } from '../cenas';
import { aoMudarOTema, coresDoCenario } from '../coresDoTema';
import { desenho } from '../desenhos';
import { assinarGosto, gosto, jeitoAgora } from '../gosto';
import { type Alvo, alvoDe, medidaDoAlvo } from './alvo';
import { cenaPintada, temCena } from './cenas';
import { criarFolego, PARADA } from './folego';
import { type Escrita, type Nuvem, pintarEscrita } from './nuvem';
import { criarPincel, type Rgb } from './pincel';
import { nuvemEmSegundoPlano } from './segundoPlano';
import { type Corpo, formaDoTema, memoriaDe, type Parte } from './sombra';
import { type Ato, detalheDoTema, doTema, DURA, INTEIRA, numeroDoAto, numeroDoRepouso } from './temas';

/** Sem ninguém mexendo e sem som, a cena para (e para de gastar). */
const REPOUSA_MS = 90_000;
/** O instante do quadro parado: um em que toda forma está bem aberta. */
export const INSTANTE = 14;
const GESTO_S = 1.15;
const CHEGADA_S = 2.6;
/** O mais longo dos efeitos de um toque (`toques/`), em segundos. */
const TOQUE_S = 3.1;
/** O rastro da mão: quantos pontos, de quanto em quanto e por quanto tempo valem. */
const RASTRO = 20;
const RASTRO_MS = 42;
const RASTRO_S = 2.6;
/** A calma entre um ato e o próximo, em segundos: [a menor, quanto a mais pode levar]. */
/** Quantos desenhos já pontilhados ficam à mão (2 MB cada um). */
const GRAVURAS = 8;
/* `_2`: a primeira guardava por três dias a parada de quem só engasgou ao abrir. Esses aparelhos recomeçam. */
const CHAVE_DO_FOLEGO = 'frasy.cena_folego_2';
const TENTA_DE_NOVO_MS = 6 * 3600_000;
/** Ao abrir, a página compila, baixa e monta tudo: nada disso diz do aparelho. */
const ABERTURA_MS = 3000;
/** Parou nesta visita: uma nova chance, uma vez só, com a página já assentada. */
const NOVA_CHANCE_MS = 60_000;
/** Até uns 165 quadros por segundo. Em tela de 240 Hz ou mais, a metade deles já é lisa e custa a metade. */
const MENOR_QUADRO_MS = 6;
const ENTRE_ATOS = [2.6, 2.6] as const;
const GESTO = { errou: 5, balancou: 6 } as const;
const hex = (c: string): Rgb => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as unknown as Rgb;
export const claroOuNao = (c: string): boolean => {
  const [r, g, b] = hex(c);
  return r * 0.3 + g * 0.59 + b * 0.11 > 0.5;
};
/** A palavra é desenhada com a letra do tema, e a mais nova fica pronta antes de ser pontilhada. */
async function letraDoTema(texto: string): Promise<[familia: string, peso: string]> {
  const s = getComputedStyle(document.documentElement);
  const familia = s.getPropertyValue('--font-display-val').trim() || 'Geist, sans-serif';
  const peso = s.getPropertyValue('--s-peso').trim() || '600';
  await Promise.race([
    document.fonts?.load(`${peso} 80px ${familia}`, texto).catch(() => undefined),
    new Promise((r) => setTimeout(r, 1200)),
  ]);
  return [familia, peso];
}

const SEM_CORPO: Corpo = { forma: 'return vec4(0.);', toque: '' };
interface EmCena {
  chave: string;
  alvo: Alvo;
  parte: Parte;
  nuvem: Nuvem | null;
}

/**
 * O MOTOR DOS TEMAS EM FORMA (openspec `temas-em-forma`): um canvas só, atrás do app, e os mesmos grãos do começo ao fim. A tela pede
 * uma cena (`cenas.ts`), `alvo.ts` a traduz para o tema, e a placa de vídeo leva cada grão da forma de agora até a próxima. Sem cena,
 * com a aba escondida ou depois de um minuto e meio sem ninguém, nada é desenhado. `null` = sem WebGL 2.
 */
export function criarMotorEmForma(
  cv: HTMLCanvasElement,
  o: {
    parado: boolean;
    leve: boolean;
    /** Quem diz o que mostrar. Sem isto, as telas do app. */
    cenas?: FonteDeCenas;
    /** O palco é só este pedaço (a janela flutuante, o painel dentro do app), e não a tela inteira. */
    caixa?: HTMLElement;
  },
) {
  const cenas = o.cenas ?? CENAS_DO_APP;
  /* A janela em que o canvas MORA: na flutuante, os quadros, o ponteiro e o tamanho são os dela, e ela segue viva com a aba do app escondida. */
  const doc = cv.ownerDocument;
  const win = doc.defaultView ?? window;
  const area = () =>
    o.caixa?.getBoundingClientRect() ?? { left: 0, top: 0, width: win.innerWidth, height: win.innerHeight };
  const pequeno = !!o.caixa || win.matchMedia('(max-width: 760px)').matches;
  const graos = o.leve ? 36_000 : pequeno ? 60_000 : 130_000;
  const pincel = criarPincel(cv, graos);
  /* Começa um degrau acima de onde este aparelho parou da outra vez: se foi só um dia ruim, ele volta. Quem nem no menor andou só tenta de novo
     depois de umas horas, e placa de vídeo que é só o processador (`pincel.semPlaca`) nem tenta: ele é da legenda. */
  const guardado = () => {
    try {
      const [d, em] = (localStorage.getItem(CHAVE_DO_FOLEGO) ?? '').split('@').map(Number);
      return d === PARADA && Date.now() - (em || 0) < TENTA_DE_NOVO_MS ? PARADA : (d || 0) - 1;
    } catch {
      return 0;
    }
  };
  /** Por que a cena está parada, para os Ajustes explicarem. */
  const dizerPorQue = (d: number) => {
    if (o.caixa) return;
    const { dataset } = document.documentElement;
    if (pincel?.semPlaca) dataset.palcoParado = 'sem-placa';
    else if (d === PARADA) dataset.palcoParado = 'lento';
    else delete dataset.palcoParado;
  };
  let novaChance = 0;
  const folego = criarFolego(pincel?.semPlaca ? PARADA : guardado(), (d) => {
    parados = 0;
    dizerPorQue(d);
    if (d === PARADA && !novaChance)
      novaChance = window.setTimeout(() => {
        /* ouvindo, o processador é da legenda */
        if (!pedido?.nivel && folego.tentarDeNovo()) acordar();
      }, NOVA_CHANCE_MS);
    try {
      localStorage.setItem(CHAVE_DO_FOLEGO, `${d}@${Date.now()}`);
    } catch {
      /* sem onde guardar, descobre de novo */
    }
  });
  /** A cena não se mexe: a pessoa desligou as animações, ou o aparelho não dá conta delas. */
  const parado = () => o.parado || folego.agora.parada;
  const gravuras = new Map<string, Nuvem>();
  if (!pincel) return null;
  dizerPorQue(folego.agora.parada ? PARADA : 0);
  /* As tarefas longas da página (`longtask`, só no Chromium): o quadro que atrasou por elas não conta contra a cena. */
  const abriuEm = performance.now();
  let presaAte = abriuEm + ABERTURA_MS;
  let olheiro: PerformanceObserver | undefined;
  try {
    olheiro = new PerformanceObserver((l) => {
      for (const t of l.getEntries()) presaAte = Math.max(presaAte, t.startTime + t.duration + 100);
    });
    olheiro.observe({ type: 'longtask' });
  } catch {
    /* sem isto, vale só o tempo de abertura */
  }
  const raiz = document.documentElement;
  const QUADRO_MS = o.leve ? 1000 / 30 - 3 : MENOR_QUADRO_MS;

  let pedido: Pedido | null = null;
  let de: EmCena | null = null;
  let para: EmCena | null = null;
  /** O que a tela quer agora e ainda não está a caminho. */
  let quer: { chave: string; vez: number } | null = null;
  let vez = 0;
  let e = 1;
  let duracao = 1.6;
  let forca = 0;
  let voz = 0;
  let gesto = 0;
  let qual = 0;
  let t = INSTANTE;
  let desvio = { x: 0, y: 0, escala: 0, mw: 0, mh: 0 };
  let ultima: { x: number; y: number; escala: number; mw: number; mh: number } | null = null;
  let cores: [Rgb, Rgb, Rgb] = [
    [1, 1, 1],
    [1, 0.4, 0.2],
    [0.6, 0.6, 1],
  ];
  let alvoDasCores = cores;
  let claro = false;
  /** `x`, `y`: onde o ponteiro está; `sx`, `sy`: onde a forma o sente, um instante atrás. */
  let ponteiro = { x: -999, y: -999, z: 0, forca: 0, sx: 0, sy: 0 };
  const corre = [0, 0] as [number, number];
  const rastro = new Float32Array(RASTRO * 3);
  let rastroEm = 0;
  let apertado = false;
  let aperta = 0;
  let giro = 0;
  let embalo = 0;
  let brincouEm = -9999;
  let toque = { x: 0, y: 0, v: 0 };
  let nasce = parado() ? 1 : 0;
  let ato: { qual: Ato; v: number; lado: 1 | -1; forca: number } | null = null;
  let ateOAto = 3.4;
  let vezDoAto = 0;
  const inclina = [0, 0] as [number, number];
  /** O quanto a pessoa está mexendo: apressa a forma, e passa. */
  let agito = 0;
  let quadro = 0;
  let antes = 0;
  let quadroDeAntes = 0;
  let mexeuEm = performance.now();
  let vivo = true;
  let parados = 0;
  /** O lugar pedido ainda não tem tamanho (a tela está chegando): pergunta de novo a cada quadro. */
  let semTamanho = false;
  const proporcao = (r: DOMRect) => Math.round((r.width / Math.max(1, r.height)) * 5) / 5;

  const pintarCores = () => {
    const c = coresDoCenario(pedido?.lugar.closest('.leitor') ? pedido.lugar : raiz);
    const alvo = para?.alvo;
    const propria = alvo?.tipo === 'gravura' ? corDeVerdade(alvo.nome) : undefined;
    alvoDasCores = [hex(c.traco), hex(propria ?? c.destaque), hex(c.raro)];
    claro = claroOuNao(c.fundo);
    if (!ultima || parado()) cores = alvoDasCores;
    acordar();
  };

  const guardarNuvem = (nome: string, nuvem: Nuvem) => {
    const [velha] = gravuras.size >= GRAVURAS && !gravuras.has(nome) ? gravuras.keys() : [];
    if (velha) gravuras.delete(velha);
    gravuras.set(nome, nuvem);
  };
  const montar = async (alvo: Alvo, r: number): Promise<Nuvem | null> => {
    const n = graos;
    if (alvo.tipo === 'forma') {
      if (!temCena(alvo.tema)) return null;
      const nome = `cena:${alvo.tema}:${claro ? 'c' : 'e'}`;
      const nuvem =
        gravuras.get(nome) ??
        (await nuvemEmSegundoPlano({ tipo: 'cena', ...(await cenaPintada(alvo.tema, claro)), n }));
      guardarNuvem(nome, nuvem);
      return nuvem;
    }
    if (alvo.tipo === 'gravura') {
      const pronta = gravuras.get(alvo.nome);
      if (pronta) return pronta;
      const c = await desenho(alvo.nome);
      const x = c.getContext('2d', { willReadFrequently: true });
      if (!x) return null;
      const d = x.getImageData(0, 0, c.width, c.height).data;
      const nuvem = await nuvemEmSegundoPlano({ tipo: 'gravura', d, lado: c.width, n });
      guardarNuvem(alvo.nome, nuvem);
      return nuvem;
    }
    const escrever = async (e: Escrita) => {
      const tinta = pintarEscrita(e, ...(await letraDoTema(e.linhas.join(' '))));
      return tinta && { e, tinta };
    };
    if (alvo.tipo === 'escrita') {
      const m = await escrever({ linhas: alvo.linhas, destaque: alvo.destaque, borrao: alvo.borrao });
      return m && nuvemEmSegundoPlano({ tipo: 'escrita', ...m, n });
    }
    const { cena } = alvo;
    const miolo =
      cena.tipo === 'medida' ? await escrever({ linhas: [cena.texto], destaque: [false], borrao: 0 }) : null;
    return nuvemEmSegundoPlano({ tipo: 'grafico', cena, r, miolo, n });
  };

  /** Lê o que a tela pede e, se for outra coisa, põe a caminho. */
  const conferir = () => {
    pedido = cenas.pedida();
    acordar();
    if (!pedido) return void (quer = null);
    const caixa = pedido.lugar.getBoundingClientRect();
    semTamanho = caixa.width < 8 || caixa.height < 8;
    if (semTamanho) return;
    const tema = raiz.dataset.theme ?? 'sinal';
    const alvo = alvoDe(pedido.cena, tema);
    const r = alvo.tipo === 'grafico' ? proporcao(caixa) : 1;
    const letra =
      alvo.tipo === 'escrita' || (alvo.tipo === 'grafico' && alvo.cena.tipo === 'medida')
        ? tema + (raiz.dataset.fonte ?? '')
        : '';
    /* a cena pintada tem uma versão para o papel e outra para o escuro */
    const luzDaCena = alvo.tipo === 'forma' && temCena(alvo.tema) && claro ? 'claro' : '';
    const chave = JSON.stringify([{ ...alvo, lado: 0 }, r, letra + luzDaCena]);
    /* a mesma forma, em outro lugar (a conversa mudou de lado): ela anda até lá, sem se desfazer */
    if (chave === (quer?.chave ?? para?.chave)) {
      if (para && !quer) para.alvo = alvo;
      return;
    }
    const eu = { chave, vez: ++vez };
    quer = eu;
    const ms = pedido.ms ?? 1300;
    void Promise.all([montar(alvo, r), alvo.tipo === 'forma' ? formaDoTema(alvo.tema) : null])
      .then(([nuvem, corpo]) => {
        if (!vivo || eu !== quer) return;
        proximo = { chave, alvo, nuvem, corpo, ms };
        acordar();
      })
      .catch(() => eu === quer && (quer = null)); /* a folha não abriu: fica o que estava */
  };
  let proximo: {
    chave: string;
    alvo: Alvo;
    nuvem: Nuvem | null;
    corpo: Corpo | null;
    ms: number;
    /** Sem viagem: a placa não aceitou o programa do par. */
    direto?: boolean;
  } | null = null;

  /** Começa a viagem para o que ficou pronto. Só uma por vez: a de antes corre para acabar. */
  const partir = () => {
    if (!proximo) return;
    const { chave, alvo, nuvem, corpo, ms } = proximo;
    const livre = memoriaDe(para?.parte) === 0 ? 1 : 0;
    const parte: Parte =
      nuvem && alvo.tipo === 'forma'
        ? { chave: `${alvo.tema}@${livre}`, corpo: corpo ?? SEM_CORPO, nuvem: livre }
        : nuvem
          ? { chave: livre ? '1' : '0', corpo: null }
          : {
              chave: alvo.tipo === 'forma' ? alvo.tema : 'sinal',
              corpo: corpo ?? SEM_CORPO,
            };
    const sai = para && forca > 0.02 && !parado() && !proximo.direto ? para : null;
    const como = pincel.preparar(sai?.parte ?? parte, parte);
    if (como === 'espera') return;
    /* a viagem não coube nesta placa: aparece direto no lugar */
    if (como === 'falhou' && sai) return void (proximo.direto = true);
    proximo = quer = null;
    if (nuvem) pincel.guardar(livre, nuvem.pontos);
    const nova: EmCena = { chave, alvo, nuvem, parte };
    de = sai ?? nova;
    para = nova;
    e = de === nova ? 1 : 0;
    /* a viagem já é o acontecimento: o ato que estava em curso acaba depressa, e o próximo espera ela pousar */
    ateOAto = Math.max(ateOAto, 1.8);
    duracao = Math.max(0.55, Math.min(2, (ms / 1000) * 1.3));
    if (!pincel.usar(de.parte, para.parte)) para = de = null;
    cv.dataset.cena = alvo.tipo === 'gravura' ? alvo.nome : alvo.tipo === 'forma' ? `forma:${alvo.tema}` : alvo.tipo;
    pintarCores();
  };

  const desenhar = (dt: number) => {
    if (proximo && (e === 1 || parado())) partir();
    if (!para || !de) return;
    const r = pedido?.lugar.getBoundingClientRect();
    const naTela = !!r && r.width >= 8 && r.height >= 8 && r.bottom > 0 && r.top < win.innerHeight;
    if (r && naTela) {
      const { left, top } = area();
      const lugar = { left: r.left - left, top: r.top - top, width: r.width, height: r.height };
      const m = medidaDoAlvo(para.alvo, lugar, para.nuvem, pedido?.sutil);
      const chave = [pedido?.lugar === lugarDeAntes, para.chave, para.alvo.lado].join();
      /* trocou o lugar ou o que está nele: parte de onde estava. A página rolou: vai junto, sem atraso */
      if (ultima && chave !== medidaDe && !parado() && forca > 0.02)
        desvio = {
          x: ultima.x - m.x,
          y: ultima.y - m.y,
          /* a mesma forma noutra tela muda de tamanho andando; quando é outra, cada uma fica com o seu (`saida`) */
          escala: para === medida ? ultima.escala - m.escala : 0,
          mw: ultima.mw - m.mw,
          mh: ultima.mh - m.mh,
        };
      if (chave !== medidaDe && para !== medida) {
        saida = ultima && e < 1 ? ultima.escala / Math.max(1, m.escala) : 1;
        medida = para;
      }
      medidaDe = [true, para.chave, para.alvo.lado].join();
      lugarDeAntes = pedido?.lugar ?? null;
      const k = parado() ? 0 : Math.exp(-dt * 5.2);
      for (const c of ['x', 'y', 'escala', 'mw', 'mh'] as const) desvio[c] *= k;
      ultima = {
        x: m.x + desvio.x,
        y: m.y + desvio.y,
        escala: m.escala + desvio.escala,
        mw: m.mw + desvio.mw,
        mh: m.mh + desvio.mh,
      };
    }
    if (!ultima) return;
    const querSutil = pedido?.sutil ? 1 : 0;
    sutil = parado() || forca < 0.03 ? querSutil : sutil + (querSutil - sutil) * Math.min(1, dt * 3.4);
    luz = luz && !parado() ? luz + (ultima.escala - luz) * Math.min(1, dt * 3) : ultima.escala;
    const ha = naTela ? 1 : 0;
    forca = parado() ? ha : forca + Math.max(-dt / 0.35, Math.min(dt / 0.5, ha - forca));
    if (e < 1) {
      e = parado() ? 1 : Math.min(1, e + dt / (proximo || quer ? duracao * 0.45 : duracao));
    }
    /* pousou: passa para o programa de uma forma só, que custa a metade, assim que ele estiver pronto */
    if (de !== para && e > 0.5 && pincel.preparar(para.parte, para.parte) === 'pronto' && e === 1) {
      de = para;
      pincel.usar(para.parte, para.parte);
    }
    if (gesto > 0) gesto = gesto + dt / GESTO_S >= 1 ? 0 : gesto + dt / GESTO_S;
    const nivel = pedido?.nivel?.() ?? 0;
    voz += (nivel - voz) * Math.min(1, dt * (nivel > voz ? 14 : 4));
    const kc = parado() ? 1 : Math.min(1, dt * 3.4);
    cores = cores.map((c, i) => c.map((v, j) => v + (alvoDasCores[i][j] - v) * kc)) as unknown as typeof cores;
    nasce = Math.min(1, nasce + dt / CHEGADA_S);
    if (toque.v > 0) toque.v = toque.v + dt >= TOQUE_S ? 0 : toque.v + dt;
    sentir(dt);
    atuar(dt, nivel);
    const a = area();
    const querX = ponteiro.z > 0 ? (ponteiro.x / a.width) * 2 - 1 : Math.sin(t * 0.23) * 0.5;
    const querY = ponteiro.z > 0 ? (ponteiro.y / a.height) * 2 - 1 : Math.cos(t * 0.19) * 0.4;
    inclina[0] += (querX - inclina[0]) * Math.min(1, dt * 2.2);
    inclina[1] += (querY - inclina[1]) * Math.min(1, dt * 2.2);
    ponteiro.forca += ((parado() ? 0 : ponteiro.z) - ponteiro.forca) * Math.min(1, dt * 5);
    const { transformacao } = jeitoAgora();
    const aumento = corte(para)[2];
    pincel.pintar({
      w: Math.max(1, a.width),
      h: Math.max(1, a.height),
      dpr: Math.min(o.leve ? 1.25 : folego.agora.dpr, win.devicePixelRatio || 1),
      t,
      e,
      voz,
      claro,
      gesto,
      qual,
      forca,
      viagem: Math.max(0, OPCOES_DO_JEITO.transformacao.indexOf(transformacao)),
      repouso: numeroDoRepouso(raiz.dataset.theme),
      cores,
      ...ultima,
      saida: e < 1 ? saida : 1,
      luz,
      mao: [ponteiro.sx, ponteiro.sy, ponteiro.forca],
      corre,
      rastro,
      aperta,
      giro,
      toque: [toque.x, toque.y, toque.v],
      ato: ato ? [numeroDoAto(ato.qual), ato.v, ato.lado, ato.forca] : [0, 0, 1, 0],
      /* gráfico fica de frente: as marcas em volta dele são da página */
      inclina: parado() || para.alvo.tipo === 'grafico' ? [0, 0] : inclina,
      nasce,
      grao: gosto().tamanho,
      vivas: [viva('0'), viva('1')],
      /* o detalhe aumentado espalha os grãos: leva mais deles, e mais acesos */
      quantos: Math.round(graos * folego.agora.graos * Math.min(1, (1 - 0.72 * sutil) * aumento ** 1.7)),
      sobra: Math.min(2.6, 1 / folego.agora.graos) * aumento,
      sutil,
      cortes: [corte(de), corte(para)],
    });
  };
  /** O que a mão está fazendo, amaciado: a forma a segue com um pouco de peso, e o giro continua depois que ela solta. */
  const sentir = (dt: number) => {
    const p = ponteiro;
    const k = p.forca < 0.03 ? 1 : Math.min(1, dt * 7);
    const [ax, ay] = [p.sx, p.sy];
    p.sx += (p.x - p.sx) * k;
    p.sy += (p.y - p.sy) * k;
    const kv = Math.min(1, dt * 6);
    const vel = (v: number) => Math.max(-1.4, Math.min(1.4, v / Math.max(dt, 0.004) / 900));
    corre[0] += ((k < 1 ? vel(p.sx - ax) : 0) - corre[0]) * kv;
    corre[1] += ((k < 1 ? -vel(p.sy - ay) : 0) - corre[1]) * kv;
    aperta += ((apertado ? 1 : 0) - aperta) * Math.min(1, dt * 9);
    if (!apertado) giro += embalo * dt;
    embalo *= Math.exp(-dt * 1.3);
    for (let i = 2; i < rastro.length; i += 3) rastro[i] = Math.max(0, rastro[i] - dt / RASTRO_S);
    const agora = performance.now();
    if (p.z > 0 && agora - rastroEm > RASTRO_MS && Math.hypot(p.x - rastro[0], p.y - rastro[1]) > 3) {
      rastroEm = agora;
      rastro.copyWithin(3, 0, rastro.length - 3);
      rastro.set([p.x, p.y, 1]);
    }
  };
  /** Escolhe, conduz e encerra os atos. A forma e o desenho fazem de tudo; a palavra só o que não atrapalha a leitura. */
  const atuar = (dt: number, nivel: number) => {
    if (parado() || !para) return;
    if (ato) {
      ato.v += dt / DURA[ato.qual];
      if (ato.v >= 1) ato = null;
      return;
    }
    if (e < 1 || nasce < 1 || gesto > 0 || para.alvo.tipo === 'grafico') return;
    ateOAto -= dt;
    if (ateOAto > 0) return;
    /* quem está brincando com a forma não é interrompido por ela */
    if (performance.now() - brincouEm < 2200) return;
    ateOAto = ENTRE_ATOS[0] + Math.random() * ENTRE_ATOS[1];
    const { atos } = doTema(raiz.dataset.theme);
    const lendo = para.alvo.tipo === 'escrita';
    /* com alguém falando, quem mexe na forma é a voz */
    const discreto = lendo || nivel > 0.03 || !!pedido?.nivel;
    const qual = discreto ? 'brilho' : atos[vezDoAto++ % atos.length];
    ato = { qual, v: 0, lado: Math.random() < 0.5 ? 1 : -1, forca: para.alvo.tipo === 'forma' ? 1 : 0.62 };
  };
  let medidaDe = '';
  let medida: EmCena | null = null;
  let saida = 1;
  let luz = 0;
  let sutil = 0;
  /** O detalhe à vista de uma cena: chega e sai junto com o modo sutil. */
  const corte = ({ alvo }: EmCena): readonly [number, number, number, number] => {
    if (alvo.tipo !== 'forma' || !sutil) return INTEIRA;
    const [x, y, z, oval] = detalheDoTema(alvo.tema);
    return [x * sutil, y * sutil, 1 + (z - 1) * sutil, oval];
  };
  let lugarDeAntes: HTMLElement | null = null;
  /** Gráfico não respira nem solta grão: as marcas em volta dele são da página. */
  const viva = (chave: '0' | '1') =>
    [de, para].some((c) => c?.parte.chave === chave && c.alvo.tipo === 'grafico') ? 0 : 1;

  /* Cada janela conta o tempo desde que ELA abriu: o relógio da flutuante é trazido para o do app, com que tudo aqui é comparado. */
  const adianto = (win.performance?.timeOrigin ?? performance.timeOrigin) - performance.timeOrigin;
  const passo = (doRelogio: number) => {
    const agora = doRelogio + adianto;
    quadro = 0;
    if (!vivo || doc.hidden) return;
    /* a viagem custa o dobro e não diz do aparelho; travando nela, diz */
    if (!parado() && (e === 1 || agora - quadroDeAntes > 60))
      folego.contar(agora - quadroDeAntes, quadroDeAntes < presaAte);
    quadroDeAntes = agora;
    if (agora - antes >= QUADRO_MS) {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      agito *= Math.exp(-dt * 1.6);
      if (!parado()) t += dt * Math.max(0.35, gosto().fluidez) * (1 + agito);
      /* o lugar pode ganhar tamanho depois de pedido, e o gráfico muda de forma com a janela */
      if (pedido && (semTamanho || !para || para.alvo.tipo === 'grafico') && !proximo) conferir();
      desenhar(dt);
    }
    if (parado()) {
      if (++parados < (o.parado ? 24 : 6) || proximo) acordar();
      return;
    }
    if (!pedido && forca <= 0) return void pincel.limpar();
    if (agora - mexeuEm > REPOUSA_MS && !pedido?.nivel && e === 1) return;
    acordar();
  };
  function acordar() {
    if (vivo) quadro ||= win.requestAnimationFrame(passo);
  }

  const aoMexer = (ev: Event) => {
    mexeuEm = performance.now();
    /* cena parada não responde à mão: redesenhar a cada movimento dela seria o custo sem a graça */
    if (parado() && ('pointerType' in ev || ev.type === 'keydown')) return;
    parados = 0;
    /* sem `instanceof`: o evento da janela flutuante é da classe de lá */
    if ('pointerType' in ev && !parado()) sentirPonteiro(ev as PointerEvent);
    acordar();
  };
  const sentirPonteiro = (ev: PointerEvent) => {
    const { type } = ev;
    const { left, top } = area();
    const x = ev.clientX - left;
    const y = ev.clientY - top;
    const naCena = !!(ev.target as Element | null)?.closest?.('[data-cena-sinal]');
    const mouse = ev.pointerType === 'mouse';
    if (type === 'pointerdown') {
      apertado = naCena;
      /* no leitor quem toca está lendo */
      if (!(ev.target as Element | null)?.closest?.('.leitor')) toque = { x, y, v: 0.001 };
    } else if (type === 'pointerup' || (mouse && !ev.buttons)) apertado = false;
    if (ponteiro.x > -900 && ultima && mouse) {
      agito = Math.min(0.9, agito + Math.hypot(x - ponteiro.x, y - ponteiro.y) / 4200);
    }
    if (apertado && ultima && ponteiro.x > -900) {
      /* arrastar gira a forma em volta do centro dela, como uma roda */
      const { x: cx, y: cy } = ultima;
      const passou = Math.atan2(cy - y, x - cx) - Math.atan2(cy - ponteiro.y, ponteiro.x - cx);
      const volta = passou > Math.PI ? passou - 2 * Math.PI : passou < -Math.PI ? passou + 2 * Math.PI : passou;
      if (Math.hypot(x - cx, y - cy) > 24) {
        giro += volta;
        embalo = Math.max(-7, Math.min(7, embalo * 0.6 + volta * 24));
      }
    }
    if (naCena) brincouEm = performance.now();
    /* o dedo só existe enquanto toca */
    ponteiro = { ...ponteiro, x, y, z: mouse ? 1 : type === 'pointerup' || !naCena ? 0 : 1 };
  };
  const aoSair = () => void (ponteiro.z = 0);
  const aoVoltar = () => {
    if (doc.hidden) return;
    mexeuEm = antes = performance.now();
    acordar();
  };
  const SINAIS = ['pointermove', 'pointerdown', 'pointerup', 'keydown', 'wheel', 'touchmove', 'scroll'] as const;
  for (const s of SINAIS) win.addEventListener(s, aoMexer, { capture: true, passive: true });
  doc.addEventListener('pointerleave', aoSair);
  doc.addEventListener('visibilitychange', aoVoltar);
  win.addEventListener('resize', aoMexer);
  const tentar = () => {
    parados = 0;
    mexeuEm = performance.now();
    /* antes, porque é o fundo do tema que diz qual versão da cena pintada; depois, porque a cor pode ser a do desenho pedido */
    pintarCores();
    conferir();
    pintarCores();
  };
  const largar = [
    cenas.assinar(tentar),
    aoMudarOTema(tentar),
    assinarGosto(tentar),
    cenas.assinarReacoes((r) => {
      if (parado() || !para) return;
      qual = r === 'lembrou' ? OPCOES_DO_JEITO.resposta.indexOf(jeitoAgora().resposta) + 1 : GESTO[r];
      gesto = 0.001;
      acordar();
    }),
  ];
  antes = performance.now();
  tentar();

  return {
    encerrar() {
      vivo = false;
      win.cancelAnimationFrame(quadro);
      clearTimeout(novaChance);
      olheiro?.disconnect();
      if (!o.caixa) delete document.documentElement.dataset.palcoParado;
      for (const s of SINAIS) win.removeEventListener(s, aoMexer, { capture: true });
      doc.removeEventListener('pointerleave', aoSair);
      doc.removeEventListener('visibilitychange', aoVoltar);
      win.removeEventListener('resize', aoMexer);
      for (const l of largar) l();
      pincel.encerrar();
    },
  };
}

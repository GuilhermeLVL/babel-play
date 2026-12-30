import { acaso, GIRO, lim, liso, mist, TAU } from '../contas';
import type { CenaViva, Folha } from '../tipos';

/**
 * SINAL: o lugar é a própria onda de som, um mar de fios de bolinhas que vem do horizonte até a pessoa. É a casa: papel, tinta e uma
 * cor só, e a cor quer dizer sempre a mesma coisa: aqui passou um sinal. Ele nasce do ponto aceso no horizonte, corre por um fio e
 * acende os vizinhos. Das cristas soltam-se grãos, e às vezes eles quase escrevem um cumprimento antes de se desfazer.
 *
 * O mar anda, devagar: a vaga comprida, duas ondas que se cruzam, e a calmaria com o reflexo inteiro.
 */
/** Quanto vale agora cada estado do mar (0 a 1): um minuto cada, com a passagem macia. */
const hora = (f: Folha, k: number) => {
  const d = Math.abs((((f.t / 60 + 0.22 - k) % 3) + 3) % 3 - 0.5);
  return liso((0.64 - Math.min(d, 3 - d)) / 0.28);
};
const CRUZADO = 1;
const CALMARIA = 2;

const FIOS = 38;
/** O que o mar é neste quadro: conta-se uma vez, e cada bolinha só consulta. */
const estado = (f: Folha) => {
  const ocupado = liso(f.ocupado);
  /* livre, o mar enche o lugar; com alguém em pé nele, deita e vira chão */
  const alto = mist((f.chao - f.topo) * 0.6, 58 * f.u, ocupado);
  const pe = f.chao + mist(6, 34, ocupado) * f.u;
  const cruza = hora(f, CRUZADO);
  return {
    pe,
    alto,
    ocupado,
    cruza,
    forca: 1 - 0.55 * hora(f, CALMARIA),
    /** O ponto de onde o sinal parte, meio posto atrás do último fio. */
    fonte: f.lugar.x + f.w * 0.19 - f.olhar * 3 * f.u,
    hz: pe - alto,
  };
};
type Mar = ReturnType<typeof estado>;
/** A altura de repouso de um fio: `q` de 0 (o mais longe) a 1 (o mais perto). */
const base = (m: Mar, q: number) => m.pe - m.alto * (1 - q ** 1.55);

/** `Math.hypot` custa dez vezes isto, e aqui são dez mil contas por quadro. */
const raiz = (a: number, b: number) => Math.sqrt(a * a + b * b);
/** O quanto a água sobe em (x, q): a vaga, mais dois centros de onda que se somam e se anulam. */
const onda = (f: Folha, m: Mar, x: number, q: number) => {
  const { u, t } = f;
  const d = (x - f.lugar.x) / (f.w / 2);
  const longe = 1 + (1 - q) * 1.5;
  const X = (x - f.lugar.x) / u;
  const Z = (1 - q) * 520;
  const vaga = Math.sin(X * 0.0082 * longe + q * 3.4 + t * 0.5) * 0.62 + Math.sin(X * 0.0163 - q * 4.6 - t * 0.38) * 0.38;
  const r1 = raiz((x - m.fonte) / u, Z - 520) * 0.034;
  const r2 = raiz(X * longe + 520, Z - 160) * 0.03;
  const cruzada = (Math.sin(r1 - t * 1.15) + Math.sin(r2 - t * 1.02)) * 0.5;
  const som = f.eco(Math.abs(d) * 0.95 + (1 - q) * 0.25);
  let y = (vaga * mist(1, 0.42, m.cruza) + cruzada * mist(0.3, 0.85, m.cruza)) * 27 * m.forca;
  if (som > 0.004)
    y += (Math.sin(X * 0.027 - t * 5.2 + q * 3) * 0.6 + Math.sin(X * 0.051 + t * 4 + q * 6) * 0.4) * som * 84 * Math.exp(-d * d * 1.7);
  /* a tela mudou: um abalo curto parte do meio */
  if (f.troca > 0.004) y += Math.sin(Math.abs(X) * 0.03 - (1 - f.troca) * 9) * Math.sin(f.troca * Math.PI) * 15 * Math.exp(-d * d * 3);
  /* em volta de quem está de pé nele, o mar se acalma */
  if (m.ocupado) y *= 1 - m.ocupado * (0.35 + 0.5 * Math.exp(-((d / 0.3) ** 2)));
  return y * (0.3 + q * 0.85) * u;
};

/* ── O sinal: a cada treze segundos um pulso parte da fonte e corre para os dois lados ── */
const CICLO = 13;
const pulso = (f: Folha) => {
  const t = f.t + 8.2;
  const n = Math.floor(t / CICLO);
  return { t: t - n * CICLO, fio: Math.round(FIOS * (0.38 + acaso(n + 3) * 0.4)) };
};
type Pulso = ReturnType<typeof pulso>;
/** O quanto ele acende um ponto, a `d` unidades da fonte, `k` fios ao lado do dele: os vizinhos acendem um pouco depois. */
const acende = (p: Pulso, d: number, k: number) => {
  const frente = (p.t - 0.5 - Math.abs(k) * 0.11) * 235;
  const falta = frente - d;
  if (falta < -30 || falta > 330) return 0;
  const perfil = falta < 0 ? 1 + falta / 30 : (1 - falta / 330) ** 2;
  return perfil * Math.exp(-((k / 3.1) ** 2)) * lim(1.35 - frente / 1250);
};

function mar(f: Folha, m: Mar) {
  const { u, w } = f;
  const p = pulso(f);
  const calmaria = hora(f, CALMARIA);
  /* de perto para longe: a crista da frente esconde o que está atrás dela, e é isso que dá corpo à água */
  for (let k = FIOS; k >= 0; k--) {
    const q = k / (FIOS - 1);
    const passo = mist(4.7, 7, q) * u;
    const y0 = base(m, q);
    const x0 = ((k * 0.37) % 1) * passo; /* nunca antes da beira: fora da folha, `escondido` custa caro */
    const anda = f.olhar * q * q * 16 * u;
    const bruma = 0.2 + 0.8 * Math.min(1, q * 1.5);
    /* a onda é lisa: conta-se de três em três bolinhas, e as do meio ficam na reta */
    let de = 0;
    let ate = onda(f, m, x0 - anda, q);
    for (let x = x0, i = 0; x < w; x += passo, i++) {
      if (i % 3 === 0) {
        de = ate;
        ate = onda(f, m, x + 3 * passo - anda, q);
      }
      const o = de + ((ate - de) * (i % 3)) / 3;
      const ladeira = (ate - de) / (3 * passo);
      const d = Math.abs(x - m.fonte) / u;
      const s = acende(p, d, (k - p.fio) * 0.8);
      const y = y0 - o - s * 9 * q * u;
      if (f.escondido(x, y)) continue;
      f.cobre(x, y, passo * 0.5);
      /* a face virada para a fonte pega a luz; a crista também */
      const alto = o / ((0.3 + q * 0.85) * 27 * u);
      const luz = lim(0.42 + alto * 0.42 + ladeira * Math.sign(x - m.fonte) * -1.1);
      /* o reflexo: uma coluna que se abre ao chegar perto, quebrada pela onda */
      const coluna = (1 - m.ocupado) * Math.exp(-(((x - m.fonte) / ((13 + q * 66) * u)) ** 2));
      const brilho = coluna * lim(0.35 + calmaria * 0.3 + Math.sin(k * 2.4 + x * 0.11 + f.t * 1.1) * 0.5 + alto * 0.4);
      const quente = Math.max(s, brilho);
      const cor = quente > 0.24 ? 1 : 0;
      const som = f.eco((Math.abs(x - f.lugar.x) / (w / 2)) * 0.95 + (1 - q) * 0.25);
      f.p(
        x,
        y,
        mist(0.72, 1.6, q) * (0.8 + luz * 0.38 + quente * 0.5 + som * 0.3) * u,
        cor,
        cor ? bruma * 0.35 + quente * 0.75 : bruma * (0.16 + luz * luz * 0.86),
      );
      if (s > 0.9 && i % 2) f.luz(x, y, 20 * q * u + 6 * u, 1, 0.22);
    }
  }
}

/** A fonte: uma bola de grãos com um lado aceso, posta até a metade no horizonte. */
function fonte(f: Folha, m: Mar) {
  const fica = 1 - liso(f.ocupado * 1.6);
  if (fica < 0.02) return;
  const { u } = f;
  const p = pulso(f);
  const chama = Math.exp(-(((p.t - 0.5) / 0.55) ** 2)) + f.som;
  const R = (31 + chama * 1.6 + Math.sin(f.t * 0.7) * 0.6) * u;
  const y = m.hz - 7 * u;
  f.luz(m.fonte, y, 120 * u, 1, fica * ((f.claro ? 0.13 : 0.2) + chama * 0.1));
  for (let i = 0; i < 330; i++) {
    const q = Math.sqrt((i + 0.5) / 330);
    const a = i * GIRO + f.t * 0.05;
    const [cx, cy] = [Math.cos(a) * q, Math.sin(a) * q];
    const [X, Y] = [m.fonte + cx * R, y + cy * R];
    if (f.escondido(X, Y)) continue;
    const fundo = Math.sqrt(1 - q * q);
    const luz = lim(0.3 + fundo * 0.45 - cy * 0.35 - cx * 0.25 + chama * 0.2);
    f.p(X, Y, (1 + luz * 0.7) * u, 1, fica * (0.3 + 0.7 * luz));
  }
  /* os anéis que ela solta no ar quando manda um sinal */
  for (let k = 0; k < 3; k++) {
    const v = (p.t - 0.4 - k * 0.45) / 3.4;
    if (v <= 0 || v >= 1) continue;
    const r = R * (1.2 + v * 3.4);
    const n = Math.round((r * TAU) / (8 * u));
    for (let i = 0; i < n; i++) {
      const [X, Y] = [m.fonte + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r];
      if (!f.escondido(X, Y)) f.p(X, Y, 1.05 * u, 1, fica * (1 - v) ** 1.5 * 0.6);
    }
  }
}

/* ── Os cumprimentos: letras de traço, em altura de x (0 em cima, 1 no pé) ── */
type Traco = readonly [ax: number, ay: number, bx: number, by: number, de?: number, ate?: number];
const O: Traco = [0.35, 0.5, 0.35, 0.5, 0, TAU];
const LETRAS: Record<string, readonly [largura: number, ...tracos: Traco[]]> = {
  o: [0.96, O],
  a: [0.98, O, [0.7, 0, 0.7, 1]],
  á: [0.98, O, [0.7, 0, 0.7, 1], [0.32, -0.24, 0.56, -0.5]],
  l: [0.36, [0.06, -0.62, 0.06, 1]],
  i: [0.36, [0.06, 0, 0.06, 1], [0.06, -0.36, 0.06, -0.28]],
  h: [0.88, [0, -0.62, 0, 1], [0.3, 0.38, 0.3, 0.38, Math.PI, TAU], [0.6, 0.38, 0.6, 1]],
  e: [0.94, [0.02, 0.5, 0.68, 0.5], [0.35, 0.5, 0.35, 0.5, 0.75, TAU]],
  c: [0.86, [0.35, 0.5, 0.35, 0.5, 0.75, TAU - 0.75]],
};
const CUMPRIMENTOS = ['olá', 'hello', 'hola', 'ciao'];
const ESCREVE = 34;
function escreve(f: Folha, m: Mar) {
  const T = f.t + 6;
  const t = (T % ESCREVE) - 20;
  const fica = 1 - liso(f.ocupado * 2);
  if (t < 0 || t > 12 || fica < 0.02) return;
  const { u } = f;
  const palavra = [...CUMPRIMENTOS[Math.floor(T / ESCREVE) % CUMPRIMENTOS.length]];
  const l = 47 * u;
  const largura = palavra.reduce((n, c) => n + LETRAS[c][0], 0) * l;
  let x0 = f.lugar.x - f.w * 0.15 - largura / 2;
  const topo = m.hz - l - 20 * u;
  let g = 0;
  for (const c of palavra) {
    const [largo, ...tracos] = LETRAS[c];
    for (const [a, b, cc, d, de, ate] of tracos) {
      const arco = de !== undefined && ate !== undefined;
      const n = Math.max(4, Math.round((arco ? 0.43 * (ate - de) : Math.hypot(cc - a, d - b)) * 19));
      for (let i = 0; i <= n; i++)
        for (let k = 0; k < 3; k++) {
          g++;
          const s = acaso(g);
          const v = i / n;
          const ang = arco ? mist(de, ate, v) : 0;
          const X = x0 + (arco ? a + Math.cos(ang) * cc : mist(a, cc, v)) * l + (acaso(g + 500) - 0.5) * 5.5 * u;
          const Y = topo + (arco ? b + Math.sin(ang) * d : mist(b, d, v)) * l + (acaso(g + 900) - 0.5) * 5.5 * u;
          /* cada grão sobe da crista embaixo dele; alguns nunca chegam, e o vento leva todos */
          const sobe = liso((t - s * 2.2 - (X - x0) * 0.004) / 2.8) * (s > 0.9 ? 0.8 : 1);
          const vai = liso((t - 7 - acaso(g + 77) * 2.2) / 2.8);
          if (sobe <= 0 || vai >= 1) continue;
          const mx = X + (acaso(g + 33) - 0.5) * 90 * u;
          const treme = (1 - sobe) * 16 + 0.7;
          f.p(
            mist(mx, X, sobe) + (Math.sin(f.t * 1.1 + g) * treme + vai * (60 + s * 90)) * u,
            mist(m.hz + 8 * u, Y, sobe) + (Math.cos(f.t * 0.9 + g * 2) * treme - vai * vai * 40 * s + vai * 18) * u,
            (0.95 + s * 0.6) * u,
            0,
            Math.min(1, sobe * 3) * (1 - vai) * 0.85 * fica,
          );
        }
    }
    x0 += largo * l;
  }
}

/** Os grãos que as cristas soltam: só sobe quem nasceu no alto de uma onda. */
function graos(f: Folha, m: Mar) {
  const { u, w } = f;
  const n = Math.round((w / u) * 1.1);
  for (let i = 0; i < n; i++) {
    const s = acaso(i + 11);
    const q = 0.12 + acaso(i + 70) * 0.88;
    const v = (f.t * (0.07 + s * 0.05) + acaso(i + 5)) % 1;
    const x = acaso(i + 200) * w;
    const o = onda(f, m, x, q);
    const crista = liso((o / ((0.3 + q * 0.85) * 27 * u)) * 1.6 - 0.15);
    if (crista < 0.05) continue;
    const som = f.eco((Math.abs(x - f.lugar.x) / (w / 2)) * 0.95);
    const sobe = v * (20 + s * 74 + som * 90) * (0.45 + q * 0.55);
    f.p(
      x + (v * 26 + Math.sin(v * 7 + i) * 6) * u,
      base(m, q) - o - (3 + sobe) * u,
      (0.8 + q * 0.75) * (1.1 - v * 0.4) * u,
      i % 11 ? 0 : 1,
      crista * Math.sin(Math.min(1, v * 5) * 1.571) * (1 - v) ** 0.7 * (0.5 + q * 0.5),
    );
  }
  /* os que passam rente à lente, fora de foco, só nas beiras */
  for (let i = 0; i < 9; i++) {
    const v = (f.t * (0.008 + acaso(i) * 0.008) + acaso(i + 40)) % 1;
    const beira = acaso(i + 9) * 0.1;
    const x = (i % 2 ? 1 - beira : beira) * w + (v * 40 - f.olhar * 24) * u;
    const y = f.chao + mist(52, -46, v) * u;
    const r = (17 + acaso(i + 3) * 22) * u;
    f.luz(x, y, r, i % 5 ? 0 : 1, 0.13 * Math.sin(v * Math.PI));
  }
}

const cena: CenaViva = {
  chao() {
    /* no Sinal o silêncio é silêncio: quando a tela tem outra protagonista, não sobra nada atrás dela */
  },
  lugar(f) {
    const m = estado(f);
    mar(f, m);
    fonte(f, m);
    graos(f, m);
    escreve(f, m);
  },
  objetos: {
    emDia: { gravura: 'palavra:749', tamanho: 0.96 } /* o sino: soou, está em dia */,
    vazio: { gravura: 'objeto:microfone' },
    ouvir: { gravura: 'objeto:fone' },
    ler: { gravura: 'objeto:livro', tamanho: 0.92 },
    jogar: { gravura: 'objeto:controle', tamanho: 0.88 },
  },
  materia: (f, a, b) => {
    const m = estado(f);
    const x = f.lugar.x + (a - 0.5) * f.w * 0.42;
    return [x, base(m, b) - onda(f, m, x, b)];
  },
  tempos: [1.6, 0.8],
  /* cada bolinha sobe quase na vertical, do ponto do mar que fica embaixo dela: quem anda é a onda, não a água */
  viaja(f, g, mx, my, e, s) {
    const perto = mist(mx, g.x, 0.82);
    g.x = mist(perto, g.x, liso(e * 1.6)) + Math.sin(e * 6 + s * TAU) * (1 - e) * 5 * f.u;
    g.y = mist(my, g.y, e * e * (3 - 2 * e));
  },
  mexe(f, g, x, y, s, l) {
    /* a onda se levanta e vira o objeto: uma frente passa da esquerda para a direita, e atrás dela a água fica de pé */
    if (f.ocupado < 0.999) {
      const passou = f.ocupado * 1.75 - (x + 0.5) * 0.7;
      const ergue = liso(passou);
      const crista = Math.exp(-(((passou - 0.45) / 0.3) ** 2)) * (1 - f.ocupado);
      const agua = f.chao + (26 + Math.sin(x * 14 + f.t * 2) * 7) * f.u;
      g.y = mist(agua + y * 26 * f.u, g.y, ergue) - crista * l * 0.16;
      g.r *= 1 + crista * 0.4;
    }
    /* de pé, continua sendo som: uma onda fina passa por ele, e o sinal que corre no mar passa também */
    g.y += Math.sin(x * 7 - f.t * 1.6) * l * 0.006;
    g.x += Math.sin(y * 9 + f.t * 1.1) * l * 0.0025;
    const p = pulso(f);
    const daFonte = Math.abs(g.x - f.lugar.x - f.w * 0.19) / f.u;
    const aceso = acende(p, daFonte, (0.5 - y) * 5);
    if (aceso > 0.3 + s * 0.4) g.cor = 1;
    g.a = Math.min(1, g.a * (g.cor === 1 ? 0.88 + 0.12 * Math.sin(f.t * 1.4 + s * TAU) : 1) + aceso * 0.25);
    g.r *= 1 + aceso * 0.25;
  },
};
export default cena;

import { buscarCena, cenaPintada, temCena } from './cenas';
import { claroOuNao, INSTANTE } from './motor';
import { criarPincel, type Rgb } from './pincel';
import { nuvemEmSegundoPlano } from './segundoPlano';
import { formaDoTema, type Parte } from './sombra';
import { INTEIRA } from './temas';

/**
 * A FORMA DE UM TEMA, PARADA, para o cartão dele na tela Estilo. Um contexto de vídeo só para todos os cartões (o navegador aceita
 * poucos), um retrato por quadro, e ele se vai quando a fila acaba.
 */
const W = 320;
const H = 200;
const SEM_RASTRO = new Float32Array(60);
const GRAOS = 30_000;
const fila: { destino: HTMLCanvasElement; vale: () => boolean; pintar: () => Promise<void> }[] = [];
let andando = false;
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as unknown as Rgb;

/** O próximo a pintar: o que está na tela passa na frente, e o cartão que já saiu (o tema da conta chegou e ele nasceu de novo) nem é lido. */
function proximo() {
  for (let i = fila.length - 1; i >= 0; i--) if (!fila[i].vale()) fila.splice(i, 1);
  const i = fila.findIndex(({ destino }) => {
    const r = destino.getBoundingClientRect();
    return r.bottom > 0 && r.top < innerHeight;
  });
  return fila.splice(Math.max(0, i), 1)[0];
}

async function andar() {
  andando = true;
  const cv = document.createElement('canvas');
  const pincel = criarPincel(cv, GRAOS);
  for (let f = proximo(); f; f = proximo()) {
    vez = { cv, pincel };
    await f.pintar().catch(() => undefined);
    await new Promise((r) => requestAnimationFrame(r));
  }
  pincel?.encerrar();
  andando = false;
}
let vez: { cv: HTMLCanvasElement; pincel: ReturnType<typeof criarPincel> } | null = null;

export function retratoDaForma(
  destino: HTMLCanvasElement,
  tema: string,
  c: { fundo: string; traco: string; destaque: string; raro: string },
): () => void {
  let vale = true;
  buscarCena(tema, claroOuNao(c.fundo));
  const pintar = async () => {
    const [corpo, nuvem] = await Promise.all([
      formaDoTema(tema),
      temCena(tema)
        ? cenaPintada(tema, claroOuNao(c.fundo)).then((d) => nuvemEmSegundoPlano({ tipo: 'cena', ...d, n: GRAOS }))
        : null,
    ]);
    const p = vez?.pincel;
    /* na memória, e não na placa: com trinta e poucos cartões de uma vez, na primeira visita um ou outro ficava em branco no Chrome */
    const x = destino.getContext('2d', { willReadFrequently: true });
    if (!vale || !vez || !p || !x) return;
    const parte: Parte = nuvem ? { chave: tema, corpo, nuvem: 0 } : { chave: tema, corpo };
    if (nuvem) p.guardar(0, nuvem.pontos);
    let como = p.preparar(parte, parte);
    while (como === 'espera') {
      await new Promise((r) => setTimeout(r, 16));
      como = p.preparar(parte, parte);
    }
    if (!vale || !p.usar(parte, parte)) return;
    p.pintar({
      w: W,
      h: H,
      dpr: 1,
      t: INSTANTE,
      e: 1,
      voz: 0,
      claro: claroOuNao(c.fundo),
      gesto: 0,
      qual: 0,
      forca: 1,
      viagem: 0,
      repouso: 0,
      cores: [rgb(c.traco), rgb(c.destaque), rgb(c.raro)],
      x: W / 2,
      y: H / 2,
      escala: 92,
      saida: 1,
      /* a cena pintada tem muito mais lugar para os mesmos grãos */
      luz: nuvem ? 230 : 92,
      mw: W / 2,
      mh: H / 2,
      mao: [0, 0, 0],
      corre: [0, 0],
      rastro: SEM_RASTRO,
      aperta: 0,
      giro: 0,
      toque: [0, 0, 0],
      ato: [0, 0, 1, 0],
      inclina: [0, 0],
      nasce: 1,
      sutil: 0,
      cortes: [INTEIRA, INTEIRA],
      sobra: 1,
      grao: 1,
      vivas: [1, 1],
      quantos: GRAOS,
    });
    destino.width = W;
    destino.height = H;
    x.drawImage(vez.cv, 0, 0);
  };
  fila.push({ destino, vale: () => vale, pintar });
  if (!andando) void andar();
  return () => {
    vale = false;
  };
}

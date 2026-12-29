import type { DesenhoNaHora } from '../../core/sinal/desenhosNaHora';

/**
 * PINTA UM NÚMERO OU UM MÊS no canvas, com as duas tintas das gravuras (preto = a tinta do texto; laranja = o destaque), para o
 * palco e as miniaturas tratarem o resultado como qualquer desenho. A mancha das cores é uma gravura só (`public/sinal/mancha.webp`).
 */
const TINTA = '#181818';
const DESTAQUE = '#ff5a1f';
/** Mais nítido que os arquivos (196), e ainda abaixo do que o palco trata como gravura grande (300). */
const LADO = 280;
const letra = (px: number) => `800 ${px}px Geist, "Inter Fallback", system-ui, sans-serif`;

/** Quantas bolinhas em cada fileira: até 10, de cinco em cinco ou em duas fileiras parecidas; até 20, de dez em dez. */
export function fileirasDeBolinhas(n: number): number[] {
  if (n < 1 || n > 20) return [];
  if (n <= 5) return [n];
  return n <= 10 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [10, n - 10];
}

/** Escreve `partes` (texto e tinta) centradas, no maior tamanho que cabe. */
function escrever(x: CanvasRenderingContext2D, partes: [string, string][], meio: number, w: number, h: number) {
  const texto = partes.map((p) => p[0]).join('');
  x.font = letra(100);
  const m = x.measureText(texto);
  const alto = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const px = 100 * Math.min(w / m.width, h / (alto || 72));
  x.font = letra(px);
  let ax = (LADO - x.measureText(texto).width) / 2;
  const base = meio + ((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) * (px / 100);
  for (const [t, cor] of partes) {
    x.fillStyle = cor;
    x.fillText(t, ax, base);
    ax += x.measureText(t).width;
  }
}
const bola = (x: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
};

function numero(x: CanvasRenderingContext2D, escrito: string) {
  const fileiras = /^\d+$/.test(escrito) ? fileirasDeBolinhas(Number(escrito)) : [];
  if (!fileiras.length) {
    /* sem bolinhas para contar, o destaque marca a casa maior, ou o sinal ("50%") */
    const sinal = /\D+$/.exec(escrito)?.[0] ?? '';
    const corpo = sinal ? escrito.slice(0, -sinal.length) : escrito;
    const partes: [string, string][] = sinal
      ? [
          [corpo, TINTA],
          [sinal, DESTAQUE],
        ]
      : corpo.length > 1
        ? [
            [corpo[0], DESTAQUE],
            [corpo.slice(1), TINTA],
          ]
        : [[corpo, TINTA]];
    return escrever(x, partes, LADO / 2, LADO * 0.94, LADO * 0.62);
  }
  const largo = Math.max(...fileiras);
  const passo = Math.min(46, (LADO * 0.94) / largo);
  const r = passo * 0.36;
  const alto = fileiras.length * passo;
  escrever(x, [[escrito, TINTA]], (LADO - alto) / 2 - 11, LADO * 0.86, LADO - alto - 42);
  x.fillStyle = DESTAQUE;
  fileiras.forEach((n, f) => {
    /* de 11 a 20 a segunda fileira começa embaixo da primeira: é contar a partir do dez */
    const de = fileiras[0] === 10 && largo === 10 ? (LADO - 10 * passo) / 2 : (LADO - n * passo) / 2;
    for (let i = 0; i < n; i++) {
      bola(x, de + (i + 0.5) * passo, LADO - alto - 4 + (f + 0.5) * passo, r);
      x.fill();
    }
  });
}

/** O calendário de parede: o número do mês e, embaixo, os doze, com ele marcado. */
function mes(x: CanvasRenderingContext2D, n: number) {
  const k = LADO / 784;
  x.save();
  x.scale(k, k);
  x.fillStyle = TINTA;
  x.beginPath();
  x.roundRect(70, 90, 644, 654, 54);
  x.fill();
  x.globalCompositeOperation = 'destination-out';
  x.beginPath();
  x.roundRect(100, 232, 584, 482, 34);
  x.fill();
  for (const a of [236, 548]) {
    x.beginPath();
    x.roundRect(a - 34, 24, 68, 172, 34);
    x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  for (const a of [236, 548]) {
    x.beginPath();
    x.roundRect(a - 20, 38, 40, 144, 20);
    x.fill();
  }
  for (let i = 0; i < 12; i++) {
    const cx = 147 + (i % 6) * 98;
    const cy = 566 + Math.floor(i / 6) * 88;
    bola(x, cx, cy, i === n - 1 ? 33 : 27.5);
    if (i === n - 1) {
      x.fillStyle = DESTAQUE;
      x.fill();
    } else {
      x.strokeStyle = TINTA;
      x.lineWidth = 11;
      x.stroke();
    }
  }
  x.restore();
  escrever(x, [[String(n), TINTA]], 388 * k, 420 * k, 224 * k);
}

/** `null` para o que não é número nem mês. */
export async function pintarNaHora(nome: DesenhoNaHora): Promise<HTMLCanvasElement | null> {
  const [tipo, ...resto] = nome.split(':');
  if (tipo === 'cor') return null;
  /* a letra do app pode ainda estar chegando: sem esperar, o número ficaria guardado na letra de reserva */
  await Promise.race([
    document.fonts?.load(letra(100), '0123456789').catch(() => undefined),
    new Promise((r) => setTimeout(r, 1500)),
  ]);
  const c = document.createElement('canvas');
  c.width = c.height = LADO;
  const x = c.getContext('2d', { willReadFrequently: true });
  if (!x) return c;
  if (tipo === 'numero') numero(x, resto.join(':'));
  else mes(x, Number(resto[0]));
  return c;
}

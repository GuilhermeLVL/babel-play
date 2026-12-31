import React, { useEffect, useRef } from 'react';

import { aoMudarOTema, coresDoTema } from '../../lib/sinal/coresDoTema';
import { deslizar } from '../../lib/sinal/palco/deslizar';

/** Pontos por pixel de largura: denso o bastante para virar som, leve para um canvas parado. */
const DENSIDADE = 4.2;

/**
 * A GRAVAÇÃO DESENHADA (openspec `visual-sinal`): uma faixa de pontos do começo ao fim, mais alta onde se fala mais depressa e
 * rente à linha nas pausas. Sai dos tempos das falas, não de um áudio inventado. O que já tocou leva a cor de destaque.
 * Enfeite clicável: quem usa teclado ou leitor de tela tem "Fala anterior" e "Próxima fala" ao lado (por isso `aria-hidden`).
 */
export default function FaixaDoSom({
  falas,
  atual,
  aoIr,
}: {
  falas: readonly { startTime: number; original: string }[];
  /** A fala em que o player está; -1 = ainda no começo. */
  atual: number;
  aoIr: (indice: number) => void;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  /** Até onde o destaque está pintado: a próxima fala desliza daqui, em vez de pular. */
  const pintado = useRef<number | null>(null);
  const blocos = React.useMemo(() => montarBlocos(falas), [falas]);
  const ate = atual < 0 ? 0 : (blocos[atual]?.fim ?? 0);
  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const pintar = () => desenhar(c, blocos, pintado.current ?? ate);
    const parar = deslizar(pintado.current ?? ate, ate, (v) => {
      pintado.current = v;
      pintar();
    });
    const largar = aoMudarOTema(pintar);
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(pintar);
    ro?.observe(c);
    return () => {
      parar();
      largar();
      ro?.disconnect();
    };
  }, [blocos, ate]);
  return (
    <canvas
      ref={cv}
      className="s-faixa-do-som"
      aria-hidden="true"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - r.left) / Math.max(1, r.width);
        const i = blocos.findIndex((b) => x < b.proximo);
        aoIr(i < 0 ? blocos.length - 1 : i);
      }}
    />
  );
}

interface Bloco {
  /** Tudo em fração da faixa: onde a fala começa, onde acaba e onde a próxima começa. */
  ini: number;
  fim: number;
  proximo: number;
  altura: number;
}
/** Letras por segundo de uma fala corrida: o que passa disso no intervalo é pausa. */
const RITMO = 14;
function montarBlocos(falas: readonly { startTime: number; original: string }[]): Bloco[] {
  if (!falas.length) return [];
  const dura = (i: number) => Math.max(0.6, falas[i].original.length / RITMO);
  const comTempo = falas.at(-1)!.startTime > falas[0].startTime;
  let soma = 0;
  const inicios = falas.map((f, i) => {
    if (comTempo) return f.startTime;
    const t = soma;
    soma += dura(i);
    return t;
  });
  const total = Math.max(0.1, inicios.at(-1)! + dura(falas.length - 1));
  return falas.map((f, i) => {
    const vaga = Math.max(0.1, (inicios[i + 1] ?? total) - inicios[i]);
    const tempo = Math.min(vaga, dura(i));
    return {
      ini: inicios[i] / total,
      fim: (inicios[i] + tempo) / total,
      proximo: (inicios[i] + vaga) / total,
      altura: Math.min(1, 0.35 + f.original.length / tempo / (RITMO * 2.6)),
    };
  });
}

/** Um número entre 0 e 1 que é sempre o mesmo para o mesmo ponto: redesenhar não faz a faixa tremer. */
const acaso = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

function desenhar(c: HTMLCanvasElement, blocos: Bloco[], ate: number) {
  const w = c.clientWidth;
  const h = c.clientHeight;
  const x = c.getContext('2d');
  if (!w || !h || !x) return;
  const k = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  x.setTransform(k, 0, 0, k, 0, 0);
  const { traco, destaque } = coresDoTema(c);
  const n = Math.round(w * DENSIDADE);
  let b = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n;
    while (b < blocos.length - 1 && u >= blocos[b].proximo) b++;
    const bl = blocos[b];
    const dentro = !!bl && u >= bl.ini && u <= bl.fim;
    /* sílabas: a altura ondula dentro da fala e cai nas pontas */
    const p = dentro ? (u - bl.ini) / Math.max(1e-6, bl.fim - bl.ini) : 0;
    const silaba = 0.55 + 0.45 * Math.sin(u * w * 0.21 + b * 1.7) * Math.sin(u * w * 0.053 + b);
    const alto = dentro ? bl.altura * silaba * Math.min(1, Math.sin(p * Math.PI) * 2.4) : 0;
    const q = (acaso(i) + acaso(i + 0.5) - 1) * (0.05 + 0.95 * alto);
    x.globalAlpha = 0.35 + 0.6 * acaso(i + 9);
    x.fillStyle = u < ate ? destaque : traco;
    x.fillRect(u * w, h / 2 + (q * h) / 2, 1.2, 1.2);
  }
}

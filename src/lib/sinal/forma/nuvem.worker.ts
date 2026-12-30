import { fazerNuvem, type PedidoDeNuvem } from './nuvem';

/** A conta dos pontos fora da linha da tela: são cem mil sorteios por desenho, bem na hora em que a transição começa. */
self.onmessage = ({ data }: MessageEvent<{ id: number; pedido: PedidoDeNuvem }>) => {
  const nuvem = fazerNuvem(data.pedido);
  self.postMessage({ id: data.id, nuvem }, { transfer: [nuvem.pontos.buffer as ArrayBuffer] });
};

import { fazerNuvem, type Nuvem, type PedidoDeNuvem } from './nuvem';

/**
 * QUEM FAZ A CONTA DAS NUVENS. Vai para um worker, para a tela não engasgar no começo de cada transição (eram 50 ms parados num
 * computador rápido). Sem worker, ou se ele cair, a conta sai aqui mesmo: a cena nunca deixa de aparecer.
 */
let operario: Worker | null | undefined;
let ultimo = 0;
const esperando = new Map<number, { pedido: PedidoDeNuvem; ok: (n: Nuvem) => void; erro: (e: unknown) => void }>();

function aqui({ pedido, ok, erro }: { pedido: PedidoDeNuvem; ok: (n: Nuvem) => void; erro: (e: unknown) => void }) {
  try {
    ok(fazerNuvem(pedido));
  } catch (e) {
    erro(e);
  }
}
function contratar(): Worker | null {
  if (operario !== undefined) return operario;
  try {
    const w = new Worker(new URL('./nuvem.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<{ id: number; nuvem: Nuvem }>) => {
      esperando.get(data.id)?.ok(data.nuvem);
      esperando.delete(data.id);
    };
    w.onerror = () => {
      operario = null;
      w.terminate();
      for (const p of esperando.values()) aqui(p);
      esperando.clear();
    };
    operario = w;
  } catch {
    operario = null;
  }
  return operario;
}

export function nuvemEmSegundoPlano(pedido: PedidoDeNuvem): Promise<Nuvem> {
  return new Promise((ok, erro) => {
    const w = contratar();
    const item = { pedido, ok, erro };
    if (!w) return aqui(item);
    const id = ++ultimo;
    esperando.set(id, item);
    w.postMessage({ id, pedido });
  });
}
